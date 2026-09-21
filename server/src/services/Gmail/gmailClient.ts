import axios from "axios";
import { env } from "@/config/configurations";
import logger from "@/utils/logger";

/**
 * A thin Gmail REST client.
 *
 * Raw HTTP rather than the `googleapis` package, matching how this codebase
 * already talks to OpenAI and MSG91. We need five calls; the full SDK is tens
 * of megabytes of generated surface for those five, and it would be the
 * largest dependency in the tree.
 *
 * Access tokens are minted per use and never stored — only the refresh token
 * is persisted, on the connection row.
 */

const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";

/** Read-only is all this feature needs; anything more is avoidable blast radius. */
export const GMAIL_SCOPES = ["https://www.googleapis.com/auth/gmail.readonly"];

export interface GmailHeader { name: string; value: string; }

export interface GmailMessage {
    id: string;
    threadId: string;
    headers: Record<string, string>;
    text: string | null;
    html: string | null;
    snippet: string | null;
}

/** Exchanges the one-time OAuth code for tokens. */
export async function exchangeCodeForTokens(code: string): Promise<{ refresh_token?: string; access_token: string }> {
    const { data } = await axios.post(OAUTH_TOKEN_URL, new URLSearchParams({
        code,
        client_id: String(env.gmailOauthClientId),
        client_secret: String(env.gmailOauthClientSecret),
        redirect_uri: String(env.gmailOauthRedirectUri),
        grant_type: "authorization_code"
    }), { headers: { "Content-Type": "application/x-www-form-urlencoded" }, timeout: 15000 });
    return data;
}

/**
 * Thrown when Google rejects the stored refresh token outright.
 *
 * Distinguished from every other failure because it is the one that cannot be
 * retried: no amount of waiting fixes it, a human has to reconnect the mailbox.
 * Treating it like a transient error would mean the integration retries
 * forever while quietly delivering nothing.
 *
 * The common cause is not a bug. An OAuth app whose publishing status is
 * "Testing" is issued refresh tokens that expire after 7 DAYS, so a personal
 * @gmail.com connection will hit this on a weekly cycle until the app is
 * published (or the mailbox moves to a Workspace domain and the app is
 * Internal).
 */
export class GmailReauthRequiredError extends Error {
    constructor(detail: string) {
        super(`Gmail refresh token rejected (${detail}) — the mailbox must be reconnected`);
        this.name = "GmailReauthRequiredError";
    }
}

export async function getAccessToken(refreshToken: string): Promise<string> {
    try {
        const { data } = await axios.post(OAUTH_TOKEN_URL, new URLSearchParams({
            refresh_token: refreshToken,
            client_id: String(env.gmailOauthClientId),
            client_secret: String(env.gmailOauthClientSecret),
            grant_type: "refresh_token"
        }), { headers: { "Content-Type": "application/x-www-form-urlencoded" }, timeout: 15000 });

        if (!data?.access_token) throw new Error("Google returned no access token");
        return data.access_token;
    } catch (error: any) {
        // invalid_grant is Google's answer for expired, revoked, or
        // already-superseded refresh tokens.
        const reason = error?.response?.data?.error;
        if (reason === "invalid_grant") {
            throw new GmailReauthRequiredError(
                error?.response?.data?.error_description || "invalid_grant"
            );
        }
        throw error;
    }
}

/** The address of the connected mailbox, used to key the connection row. */
export async function getProfileEmail(accessToken: string): Promise<string> {
    const { data } = await axios.get(`${GMAIL}/profile`, {
        headers: { Authorization: `Bearer ${accessToken}` }, timeout: 15000
    });
    return String(data?.emailAddress || "").toLowerCase();
}

/**
 * Starts (or renews) the push watch.
 *
 * Calling this again on an already-watching mailbox is the documented way to
 * renew, so the renewal cron simply calls it — there is no separate renew API.
 * Returns the expiry so the cron can tell how urgent the next one is.
 */
export async function startWatch(accessToken: string): Promise<{ historyId: string; expiration: Date }> {
    const { data } = await axios.post(`${GMAIL}/watch`, {
        topicName: env.gmailPubsubTopic,
        // Never the whole mailbox: spam-folder mail must not be able to trigger
        // a WhatsApp to a real phone number. Defaults to INBOX; narrow it with
        // GMAIL_WATCH_LABEL_IDS once you know which label your leads carry.
        labelIds: env.gmailWatchLabelIds,
        labelFilterBehavior: "INCLUDE"
    }, { headers: { Authorization: `Bearer ${accessToken}` }, timeout: 15000 });

    return {
        historyId: String(data.historyId),
        // Gmail returns epoch MILLISECONDS as a string here, unlike most of its
        // other timestamps.
        expiration: new Date(Number(data.expiration))
    };
}

export async function stopWatch(accessToken: string): Promise<void> {
    await axios.post(`${GMAIL}/stop`, {}, {
        headers: { Authorization: `Bearer ${accessToken}` }, timeout: 15000
    });
}

/**
 * Message ids added since `startHistoryId`.
 *
 * Paged, because a burst of mail while we were down produces more than one
 * page and dropping the rest would silently lose leads.
 *
 * A 404 means the history id is too old for Gmail to serve (it keeps only a
 * limited window). That is reported rather than thrown so the caller can
 * resynchronise from the current id instead of retrying forever.
 */
export async function listAddedMessageIds(
    accessToken: string,
    startHistoryId: string
): Promise<{ ids: string[]; historyId: string | null; expired: boolean }> {
    const ids = new Set<string>();
    let pageToken: string | undefined;
    let latest: string | null = null;

    try {
        do {
            const { data } = await axios.get(`${GMAIL}/history`, {
                headers: { Authorization: `Bearer ${accessToken}` },
                params: {
                    startHistoryId,
                    historyTypes: "messageAdded",
                    labelId: "INBOX",
                    ...(pageToken ? { pageToken } : {})
                },
                timeout: 20000
            });

            for (const h of data.history ?? []) {
                for (const added of h.messagesAdded ?? []) {
                    if (added?.message?.id) ids.add(added.message.id);
                }
            }
            if (data.historyId) latest = String(data.historyId);
            pageToken = data.nextPageToken;
        } while (pageToken);
    } catch (error: any) {
        if (error?.response?.status === 404) {
            logger.warn("Gmail history id too old; a resync is needed");
            return { ids: [], historyId: null, expired: true };
        }
        throw error;
    }

    return { ids: [...ids], historyId: latest, expired: false };
}

/** Walks the MIME tree for the first part of each type. */
function collectBodies(part: any, out: { text: string | null; html: string | null }): void {
    if (!part) return;
    const data = part.body?.data;
    if (data) {
        const decoded = Buffer.from(String(data).replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
        if (part.mimeType === "text/plain" && !out.text) out.text = decoded;
        if (part.mimeType === "text/html" && !out.html) out.html = decoded;
    }
    for (const child of part.parts ?? []) collectBodies(child, out);
}

export async function getMessage(accessToken: string, id: string): Promise<GmailMessage> {
    const { data } = await axios.get(`${GMAIL}/messages/${id}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        params: { format: "full" },
        timeout: 20000
    });

    const headers: Record<string, string> = {};
    for (const h of (data.payload?.headers ?? []) as GmailHeader[]) {
        headers[h.name.toLowerCase()] = h.value;
    }

    const bodies = { text: null as string | null, html: null as string | null };
    collectBodies(data.payload, bodies);

    return {
        id: data.id,
        threadId: data.threadId,
        headers,
        text: bodies.text,
        html: bodies.html,
        snippet: data.snippet ?? null
    };
}

/**
 * The bare address out of a From header.
 *
 * `"P101 Leads" <info@pregnancy101.in>` must match a configured sender of
 * `info@pregnancy101.in`. Comparing the raw header would never match, and
 * matching on substring would let `evil@attacker.com <info@pregnancy101.in.co>`
 * through.
 */
export function extractAddress(fromHeader: string | undefined | null): string | null {
    if (!fromHeader) return null;
    const angled = /<([^>]+)>/.exec(fromHeader);
    const candidate = (angled ? angled[1] : fromHeader).trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate) ? candidate : null;
}
