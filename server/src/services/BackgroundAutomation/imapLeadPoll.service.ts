import 'dotenv/config';
import cron from 'node-cron';
import { env } from '@/config/configurations';
import GmailConnection from '@/models/Gmail/gmailConnection.model';
import logger from '@/utils/logger';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';
import { ImapAuthFailedError, fetchNewMessages, isImapConfigured } from '@/services/Gmail/imapClient';
import { handleInboundMessage, loadFunnelCandidates } from '@/services/Gmail/gmailLeadProcessor';

/**
 * Polls the inbox over IMAP and runs new mail through the lead pipeline.
 *
 * Replaces the Gmail API push path, which could not be made durable: the
 * `gmail.readonly` scope is RESTRICTED, publishing needs a demo video and a
 * paid CASA assessment, and an unpublished app expires its refresh token every
 * 7 days — a manual reconnect every week, with leads silently piling up in
 * between. An App Password has no expiry.
 *
 * Only the transport changed. The sender filter, parser, funnel resolution,
 * per-message idempotency and the lead records are the same code the push path
 * used, so behaviour and diagnostics are unchanged.
 *
 * Inert unless IMAP_USER and IMAP_APP_PASSWORD are set, so this can ship
 * alongside the push path and be switched on deliberately.
 */
export class ImapLeadPollService {
    private static instance: ImapLeadPollService;
    private isRunning = false;
    /** Guards against a slow poll overlapping the next tick. */
    private inFlight = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): ImapLeadPollService {
        if (!ImapLeadPollService.instance) {
            ImapLeadPollService.instance = new ImapLeadPollService();
        }
        return ImapLeadPollService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('IMAP lead poll service is already running');
            return;
        }
        if (!isImapConfigured()) {
            logger.info('IMAP lead poll not started — IMAP_USER / IMAP_APP_PASSWORD are not set');
            return;
        }

        this.cronTask = cron.schedule(env.imapPollCron, async () => {
            await this.pollOnce();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info(`IMAP lead poll enabled - "${env.imapPollCron}" against ${env.imapUser} (${env.imapMailbox})`);
    }

    public stopAutomation(): void {
        if (!this.isRunning) return;
        this.cronTask?.stop();
        this.cronTask = null;
        this.isRunning = false;
        logger.info('IMAP lead poll service stopped');
    }

    /** Public so the diagnostic can run one pass by hand. */
    public async pollOnce(): Promise<{ processed: number; sent: number; skipped: number }> {
        const out = { processed: 0, sent: 0, skipped: 0 };

        if (this.inFlight) {
            // A previous tick is still draining a backlog. Overlapping would
            // double-fetch the same UIDs; the claim would catch it, but the
            // wasted work and duplicate IMAP sessions are avoidable.
            logger.info('IMAP poll skipped — previous pass still running');
            return out;
        }
        if (!(await isAutomationEnabled('gmail_inbound_leads'))) return out;
        if (!isImapConfigured()) return out;

        this.inFlight = true;
        try {
            const mailbox = String(env.imapUser).toLowerCase();

            /**
             * The connection row carries trigger_senders and the cursor. It is
             * created on first poll rather than by an OAuth callback, but with
             * an EMPTY trigger list — so switching transports cannot by itself
             * start messaging people.
             */
            let connection: any = await GmailConnection.findOne({ email: mailbox });
            if (!connection) {
                connection = await GmailConnection.create({
                    email: mailbox,
                    refresh_token: 'imap',   // unused on this transport
                    trigger_senders: [],
                    is_active: true
                });
                logger.info(`IMAP: created connection row for ${mailbox} with an EMPTY trigger list — set trigger_senders before anything will send`);
            }
            if (!connection.is_active) return out;

            let result;
            try {
                result = await fetchNewMessages(
                    { uidValidity: connection.imap_uid_validity ?? null, lastUid: connection.imap_last_uid ?? null },
                    env.imapMaxPerPoll
                );
            } catch (error: any) {
                if (error instanceof ImapAuthFailedError) {
                    // Retrying cannot fix a rejected App Password, so surface it
                    // the same way a dead OAuth token is surfaced.
                    await GmailConnection.updateOne({ _id: connection._id }, {
                        $set: { needs_reconnect: true, last_error: error.message }
                    });
                    logger.error(`IMAP ${mailbox}: AUTH FAILED — ${error.message}`);
                    return out;
                }
                throw error;
            }

            if (result.reset) {
                await GmailConnection.updateOne({ _id: connection._id }, {
                    $set: {
                        imap_uid_validity: result.uidValidity,
                        imap_last_uid: result.lastUid,
                        needs_reconnect: false,
                        last_push_at: new Date()
                    }
                });
                logger.info(`IMAP ${mailbox}: anchored at UID ${result.lastUid}`);
                return out;
            }

            if (result.messages.length > 0) {
                const candidates = await loadFunnelCandidates();
                for (const msg of result.messages) {
                    out.processed++;
                    try {
                        const handled = await handleInboundMessage(connection, {
                            id: msg.id, from: msg.from, subject: msg.subject, text: msg.text, html: msg.html
                        }, candidates);
                        if (handled === 'sent') out.sent++; else out.skipped++;
                    } catch (error: any) {
                        // One bad message must not stall the mailbox; the cursor
                        // still advances past it so the poll cannot wedge.
                        logger.error(`IMAP ${mailbox}: failed handling uid=${msg.uid}: ${error?.message ?? error}`);
                        out.skipped++;
                    }
                }
            }

            // Cursor advances only after the pass, so a crash re-reads rather
            // than skips — the per-message claim stops that re-read re-sending.
            await GmailConnection.updateOne({ _id: connection._id }, {
                $set: {
                    imap_uid_validity: result.uidValidity,
                    imap_last_uid: result.lastUid,
                    needs_reconnect: false,
                    last_error: null,
                    last_push_at: new Date()
                }
            });

            if (out.processed > 0) {
                logger.info(`IMAP ${mailbox}: ${out.processed} message(s), ${out.sent} sent, ${out.skipped} skipped`);
            }
            return out;
        } catch (error: any) {
            logger.error(`IMAP poll failed: ${error?.message ?? error}`);
            return out;
        } finally {
            this.inFlight = false;
        }
    }
}

export default ImapLeadPollService;
