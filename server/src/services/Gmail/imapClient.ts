import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { env } from "@/config/configurations";
import logger from "@/utils/logger";

/**
 * Reads the inbox over plain IMAP, using a Google App Password.
 *
 * This exists because the Gmail API path cannot be made durable here. Reading
 * Gmail needs the `gmail.readonly` scope, which Google classes as RESTRICTED:
 * publishing such an app requires a demo video, a written justification and a
 * paid third-party CASA security assessment. Left unpublished, the OAuth app
 * sits in "Testing", where Google expires refresh tokens after 7 DAYS — so the
 * mailbox had to be re-authorised by hand every week or leads stopped arriving.
 *
 * IMAP has none of that: no OAuth, no Google Cloud project, no consent screen,
 * no verification, and an App Password that works until it is revoked.
 *
 * The trade is push for polling. Gmail can no longer notify us, so a cron asks.
 * For form enquiries a sub-minute delay is immaterial, and it removes an entire
 * class of failure (Pub/Sub topics, IAM grants, signed-token verification, the
 * 7-day watch) along with the weekly manual step.
 *
 * Deliberately a drop-in for the Gmail client's shape: the same normalised
 * message goes downstream, so the parser, sender filter, funnel resolver,
 * idempotency and diagnostics are untouched.
 */

export interface ImapMessage {
    /** RFC 5322 Message-ID. Globally unique and transport-independent. */
    id: string;
    uid: number;
    from: string | null;
    subject: string | null;
    text: string | null;
    html: string | null;
}

export interface ImapCursor {
    uidValidity: string | null;
    lastUid: number | null;
}

export interface ImapFetchResult {
    messages: ImapMessage[];
    /** Cursor to persist AFTER the messages have been handled. */
    uidValidity: string;
    lastUid: number;
    /** True when the mailbox was recreated and the old cursor is meaningless. */
    reset: boolean;
}

export class ImapNotConfiguredError extends Error {
    constructor() {
        super("IMAP is not configured — set IMAP_USER and IMAP_APP_PASSWORD");
        this.name = "ImapNotConfiguredError";
    }
}

/**
 * Authentication failed in a way retrying cannot fix.
 *
 * Mirrors GmailReauthRequiredError so the processor can treat "the credential
 * is dead" identically regardless of transport: flag it loudly, stop, and wait
 * for a human rather than retrying forever against a password that will never
 * work again.
 */
export class ImapAuthFailedError extends Error {
    constructor(detail: string) {
        super(`IMAP authentication failed (${detail}) — check IMAP_APP_PASSWORD`);
        this.name = "ImapAuthFailedError";
    }
}

export function isImapConfigured(): boolean {
    return Boolean(env.imapUser && env.imapAppPassword);
}

const newClient = () =>
    new ImapFlow({
        host: env.imapHost,
        port: env.imapPort,
        secure: true,
        auth: { user: String(env.imapUser), pass: String(env.imapAppPassword) },
        // imapflow logs every protocol frame at info level otherwise, which
        // buries real output and can echo message metadata into our logs.
        logger: false
    });

/**
 * Everything that arrived since the cursor.
 *
 * UID-based rather than date- or flag-based on purpose:
 *
 *   - Dates are ambiguous across timezones and clock skew, and a message can
 *     arrive with an older internal date than one already processed.
 *   - \Seen would make us destructive: opening the mail in a normal client
 *     would then hide it from us, and ours is not the only reader of this
 *     inbox.
 *
 * UIDs are monotonic per mailbox and purely ours to track. UIDVALIDITY guards
 * the one case where they are not comparable — the mailbox being recreated —
 * in which case we re-anchor rather than replay an entire inbox.
 */
export async function fetchNewMessages(cursor: ImapCursor, maxMessages = 50): Promise<ImapFetchResult> {
    if (!isImapConfigured()) throw new ImapNotConfiguredError();

    const client = newClient();

    try {
        await client.connect();
    } catch (error: any) {
        const msg = String(error?.message ?? error);
        // Gmail answers a bad App Password with AUTHENTICATIONFAILED.
        if (/AUTHENTICATIONFAILED|Invalid credentials|auth/i.test(msg)) {
            throw new ImapAuthFailedError(msg);
        }
        throw error;
    }

    try {
        const lock = await client.getMailboxLock(env.imapMailbox);
        try {
            const box: any = client.mailbox;
            const uidValidity = String(box.uidValidity);
            const uidNext: number = Number(box.uidNext ?? 1);

            const validityChanged = cursor.uidValidity !== null && cursor.uidValidity !== uidValidity;
            const firstRun = cursor.lastUid === null || cursor.uidValidity === null;

            if (firstRun || validityChanged) {
                /**
                 * Anchor at the current end of the mailbox instead of reading
                 * it. Back-filling would WhatsApp every person who ever filled
                 * the form — the single worst thing this feature could do.
                 */
                if (validityChanged) {
                    logger.error(
                        `IMAP mailbox UIDVALIDITY changed (${cursor.uidValidity} -> ${uidValidity}); ` +
                        `re-anchoring at UID ${uidNext - 1}. Messages in the gap are not processed.`
                    );
                }
                return { messages: [], uidValidity, lastUid: Math.max(0, uidNext - 1), reset: true };
            }

            const from = (cursor.lastUid as number) + 1;
            if (from >= uidNext) {
                return { messages: [], uidValidity, lastUid: cursor.lastUid as number, reset: false };
            }

            const messages: ImapMessage[] = [];
            let highest = cursor.lastUid as number;

            // `from:*` is an IMAP range. Note it always returns at least the
            // last message even when `from` is past the end, so every result is
            // filtered on uid below rather than trusted.
            for await (const item of client.fetch({ uid: `${from}:*` }, { uid: true, source: true })) {
                const uid = Number(item.uid);
                if (uid < from) continue;
                if (uid > highest) highest = uid;
                if (messages.length >= maxMessages) {
                    // Leave the rest for the next tick; the cursor only moves
                    // as far as what we actually handled.
                    highest = uid - 1;
                    break;
                }

                try {
                    const parsed = await simpleParser(item.source as Buffer);
                    const messageId = parsed.messageId?.trim();
                    if (!messageId) {
                        logger.warn(`IMAP message uid=${uid} has no Message-ID; skipping (cannot dedupe it)`);
                        continue;
                    }
                    messages.push({
                        id: messageId,
                        uid,
                        from: parsed.from?.value?.[0]?.address?.toLowerCase() ?? null,
                        subject: parsed.subject ?? null,
                        text: parsed.text ?? null,
                        html: typeof parsed.html === "string" ? parsed.html : null
                    });
                } catch (error: any) {
                    // One malformed message must not stall the mailbox forever.
                    logger.error(`IMAP could not parse uid=${uid}: ${error?.message ?? error}`);
                }
            }

            return { messages, uidValidity, lastUid: highest, reset: false };
        } finally {
            lock.release();
        }
    } finally {
        // Always close the socket; Gmail limits simultaneous IMAP connections
        // and leaking them eventually locks us out of our own mailbox.
        try { await client.logout(); } catch { /* already gone */ }
    }
}
