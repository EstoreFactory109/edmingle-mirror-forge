import { env } from "@/config/configurations";
import GmailConnection from "@/models/Gmail/gmailConnection.model";
import GmailLead from "@/models/Gmail/gmailLead.model";
import Funnel from "@/models/Funnel/funnel.model";
import Course from "@/models/Courses/course.model";
import logger from "@/utils/logger";
import { sendMsg91WaTemplate } from "@/services/Msg91/sendMsg91Otp.service";
import { isAutomationEnabled } from "@/services/AutomationControl/automationControl.service";
import { GmailReauthRequiredError, getAccessToken, getMessage, listAddedMessageIds, extractAddress } from "@/services/Gmail/gmailClient";
import { isSendable, parseEmailLead } from "@/services/Gmail/emailLead";
import { FunnelCandidate, resolveFunnel } from "@/services/Gmail/funnelResolver";

/**
 * Turns "new mail arrived" into "a WhatsApp went out", or into a recorded
 * reason why it did not.
 *
 * Every inbound message gets a GmailLead row, including the ones we skip. A
 * silent no-op is indistinguishable from a broken integration, and this is a
 * feature whose failure mode is "leads quietly stop being answered".
 */

/** Published funnels, as the resolver wants them. */
export async function loadFunnelCandidates(): Promise<FunnelCandidate[]> {
    const funnels: any[] = await Funnel.find({ status: 'published' }).select('slug course_id').lean();
    if (funnels.length === 0) return [];

    const courses: any[] = await Course.find({ _id: { $in: funnels.map((f) => f.course_id) } })
        .select('title').lean();
    const titleById = new Map(courses.map((c) => [String(c._id), c.title as string]));

    return funnels.map((f) => ({ slug: f.slug, title: titleById.get(String(f.course_id)) || f.slug }));
}

/** The public funnel URL a lead is pointed at. */
export function funnelUrlFor(slug: string): string {
    return `${env.funnelPublicBaseUrl}/f/${encodeURIComponent(slug)}`;
}

export interface ProcessResult {
    processed: number;
    sent: number;
    skipped: number;
}

/**
 * Handles one message id.
 *
 * Claims it FIRST, with a unique-indexed insert. That insert is the lock: two
 * concurrent pushes carrying the same id race here, one wins, and the loser
 * gets a duplicate-key error and stops. Doing the work first and recording it
 * afterwards would send the same person two or three WhatsApps, which is the
 * single most likely way this feature embarrasses us — Pub/Sub guarantees at
 * least once, not exactly once.
 */
/**
 * One inbound message, however it reached us.
 *
 * Transport-neutral on purpose: the Gmail API and IMAP paths both normalise to
 * this, so the sender filter, parser, funnel resolution and idempotency below
 * are shared rather than duplicated per transport.
 */
export interface InboundMessage {
    /** Stable unique id — Gmail's message id, or the RFC Message-ID over IMAP. */
    id: string;
    from: string | null;
    subject: string | null;
    text: string | null;
    html: string | null;
}

/**
 * Claims a message and acts on it.
 *
 * The claim is a unique-indexed insert and it happens FIRST. That insert is the
 * lock: two concurrent passes carrying the same id race here, one wins, and the
 * loser gets a duplicate-key error and stops. Doing the work first and
 * recording it afterwards would send the same person two or three WhatsApps.
 */
export async function handleInboundMessage(
    connection: any,
    message: InboundMessage,
    candidates: FunnelCandidate[]
): Promise<'sent' | 'skipped'> {
    let claim: any;
    try {
        claim = await GmailLead.create({
            gmail_message_id: message.id,
            connection_email: connection.email,
            status: 'pending'
        });
    } catch (error: any) {
        if (error?.code === 11000) return 'skipped'; // already handled
        throw error;
    }

    const messageId = message.id;
    const finish = async (patch: Record<string, unknown>) => {
        await GmailLead.updateOne({ _id: claim._id }, { $set: patch });
    };

    try {
        const from = message.from;
        const subject = message.subject;

        // The sender comes from the FETCHED message's own headers, never from a
        // notification payload — trusting anything else would make this
        // spoofable into a WhatsApp-sending oracle.
        const allowed = (connection.trigger_senders ?? []) as string[];
        if (!from || !allowed.includes(from)) {
            await finish({ status: 'skipped', from_address: from, subject, skip_reason: 'sender not in trigger list' });
            return 'skipped';
        }

        const lead = parseEmailLead({ text: message.text, html: message.html });
        if (!isSendable(lead)) {
            // Recorded with everything we did find, so a format we cannot read
            // shows up as a fixable row rather than as silence.
            await finish({
                status: 'skipped', from_address: from, subject,
                lead_name: lead.name, lead_phone: lead.phone, lead_email: lead.email,
                parsed_fields: lead.fields,
                skip_reason: !lead.name ? 'no name found in email' : 'no usable phone number found in email'
            });
            logger.warn(`Gmail lead ${messageId}: could not parse a sendable lead (fields: ${Object.keys(lead.fields).join(', ') || 'none'})`);
            return 'skipped';
        }

        const haystack = [subject ?? '', message.text ?? ''].join('\n');
        const choice = await resolveFunnel(haystack, candidates);
        if (!choice) {
            await finish({
                status: 'skipped', from_address: from, subject,
                lead_name: lead.name, lead_phone: lead.phone, lead_email: lead.email,
                parsed_fields: lead.fields, skip_reason: 'no published funnel to link to'
            });
            return 'skipped';
        }

        const template = env.msg91WaInboundLeadTemplate;
        if (!template) {
            await finish({
                status: 'skipped', from_address: from, subject,
                lead_name: lead.name, lead_phone: lead.phone, lead_email: lead.email,
                parsed_fields: lead.fields, funnel_slug: choice.slug, funnel_reason: choice.reason,
                skip_reason: 'MSG91_WA_INBOUND_LEAD_TEMPLATE not configured'
            });
            return 'skipped';
        }

        // Body carries her name; the button carries the funnel slug, which is
        // the only dynamic part an approved URL button allows.
        const result = await sendMsg91WaTemplate(lead.phone as string, template, {
            bodyValues: [lead.name as string],
            buttonValue: choice.slug
        });

        await finish({
            status: result.success ? 'sent' : 'failed',
            from_address: from, subject,
            lead_name: lead.name, lead_phone: lead.phone, lead_email: lead.email,
            parsed_fields: lead.fields,
            funnel_slug: choice.slug, funnel_reason: choice.reason,
            sent_at: result.success ? new Date() : null,
            error: result.success ? null : result.message
        });

        if (result.success) {
            logger.info(`Gmail lead: WhatsApp sent to ${lead.phone} (${lead.name}) -> ${choice.slug} [${choice.reason}]`);
            return 'sent';
        }
        logger.error(`Gmail lead: send FAILED for ${lead.phone}: ${result.message}`);
        return 'skipped';
    } catch (error: any) {
        await finish({ status: 'failed', error: String(error?.message ?? error) });
        logger.error(`Gmail lead ${messageId} failed: ${error?.message ?? error}`);
        return 'skipped';
    }
}

/**
 * Drains everything new on a connection.
 *
 * `last_history_id` only advances after a pass completes, so a crash re-reads
 * the same window rather than skipping it — the per-message claim is what
 * stops that re-read from re-sending.
 */
export async function processConnection(connection: any): Promise<ProcessResult> {
    const out: ProcessResult = { processed: 0, sent: 0, skipped: 0 };

    if (!(await isAutomationEnabled('gmail_inbound_leads'))) {
        logger.info('Gmail inbound lead automation is disabled — skipping.');
        return out;
    }

    let accessToken: string;
    try {
        accessToken = await getAccessToken(connection.refresh_token);
    } catch (error: any) {
        if (error instanceof GmailReauthRequiredError) {
            // Retrying cannot fix this, so record it where someone will see it
            // and stop rather than failing silently on every future push.
            await GmailConnection.updateOne({ _id: connection._id }, {
                $set: { needs_reconnect: true, last_error: error.message }
            });
            logger.error(`Gmail ${connection.email}: RECONNECT REQUIRED — ${error.message}`);
            return out;
        }
        throw error;
    }

    if (!connection.last_history_id) {
        // Nothing to replay from. Anchor on the mailbox's current position so
        // the NEXT message is picked up; back-filling an entire inbox would
        // WhatsApp everyone who ever filled the form.
        const { historyId } = await import("@/services/Gmail/gmailClient").then((m) => m.startWatch(accessToken));
        await GmailConnection.updateOne({ _id: connection._id }, { $set: { last_history_id: historyId } });
        logger.info(`Gmail connection ${connection.email} anchored at history ${historyId}`);
        return out;
    }

    const { ids, historyId, expired } = await listAddedMessageIds(accessToken, String(connection.last_history_id));

    if (expired) {
        // Too old to serve. Re-anchor rather than replaying an unknown amount
        // of history; the gap is logged so it is not invisible.
        const { historyId: fresh } = await import("@/services/Gmail/gmailClient").then((m) => m.startWatch(accessToken));
        await GmailConnection.updateOne(
            { _id: connection._id },
            { $set: { last_history_id: fresh, last_error: 'history expired; re-anchored (some leads may have been missed)' } }
        );
        logger.error(`Gmail connection ${connection.email}: history expired, re-anchored at ${fresh}`);
        return out;
    }

    if (ids.length > 0) {
        const candidates = await loadFunnelCandidates();
        for (const id of ids) {
            out.processed++;
            let fetched;
            try {
                fetched = await getMessage(accessToken, id);
            } catch (error: any) {
                /**
                 * Deliberately NOT recorded as a failed lead row.
                 *
                 * Nothing has been sent, so this message is safe — and correct
                 * — to retry. Writing a row here would claim the id, and the
                 * unique index would then stop it ever being picked up again:
                 * one transient network blip would permanently lose a real
                 * enquiry. The cursor also only advances after the pass, so the
                 * next tick sees this id again.
                 */
                logger.error(`Gmail fetch failed for ${id}, will retry next pass: ${error?.message ?? error}`);
                out.skipped++;
                continue;
            }
            const result = await handleInboundMessage(connection, {
                id,
                from: extractAddress(fetched.headers['from']),
                subject: fetched.headers['subject'] ?? null,
                text: fetched.text,
                html: fetched.html
            }, candidates);
            if (result === 'sent') out.sent++; else out.skipped++;
        }
    }

    await GmailConnection.updateOne(
        { _id: connection._id },
        { $set: { last_history_id: historyId ?? connection.last_history_id, last_push_at: new Date(), last_error: null } }
    );

    return out;
}

/** Entry point for a push notification naming a mailbox. */
export async function processMailbox(emailAddress: string): Promise<ProcessResult> {
    const connection = await GmailConnection.findOne({ email: String(emailAddress).toLowerCase(), is_active: true });
    if (!connection) {
        logger.warn(`Gmail push for an unknown or inactive mailbox: ${emailAddress}`);
        return { processed: 0, sent: 0, skipped: 0 };
    }
    return processConnection(connection);
}

export default processMailbox;
