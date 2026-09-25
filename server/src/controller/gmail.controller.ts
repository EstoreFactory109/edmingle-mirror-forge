import { Request, Response } from "express";
import { OAuth2Client } from "google-auth-library";
import asyncHandler from "@/utils/asynchandler";
import asyncError from "@/utils/asyncError";
import asyncResponse from "@/utils/asyncResponse";
import logger from "@/utils/logger";
import { env } from "@/config/configurations";
import GmailConnection from "@/models/Gmail/gmailConnection.model";
import GmailLead from "@/models/Gmail/gmailLead.model";
import {
    GMAIL_SCOPES,
    exchangeCodeForTokens,
    getAccessToken,
    getProfileEmail,
    startWatch,
    stopWatch
} from "@/services/Gmail/gmailClient";
import { processMailbox } from "@/services/Gmail/gmailLeadProcessor";

const verifier = new OAuth2Client();

class GmailController {
    /**
     * POST /api/gmail/push  — Google Pub/Sub push endpoint. PUBLIC by network,
     * authenticated by signature.
     *
     * This route causes WhatsApp messages to be sent to real phone numbers, so
     * an unauthenticated caller would have a messaging oracle. Two checks, both
     * required:
     *
     *   - the request carries a Google-signed OIDC token (verified against
     *     Google's keys, not merely decoded), and
     *   - its audience and service-account email match what we configured.
     *
     * A decoded-but-unverified token proves nothing; anyone can mint one.
     *
     * Always ACKs with 2xx once the push itself is valid. A non-2xx makes
     * Pub/Sub redeliver, and since the real work is idempotent and logged, a
     * redelivery storm helps nobody — a genuine processing failure is recorded
     * on the lead row and surfaced by the diagnostic instead.
     */
    push = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        if (!env.gmailPushServiceAccount || !env.gmailPushAudience) {
            logger.error("Gmail push received but GMAIL_PUSH_SERVICE_ACCOUNT / GMAIL_PUSH_AUDIENCE are not set — refusing.");
            return res.status(503).json(new asyncError(503, "Gmail push not configured", []));
        }

        const header = req.header("authorization") || "";
        const token = header.startsWith("Bearer ") ? header.slice(7) : null;
        if (!token) {
            logger.warn("Gmail push rejected: no bearer token");
            return res.status(401).json(new asyncError(401, "Unauthorized", []));
        }

        try {
            const ticket = await verifier.verifyIdToken({ idToken: token, audience: env.gmailPushAudience });
            const payload = ticket.getPayload();
            const email = payload?.email?.toLowerCase();
            if (!payload?.email_verified || email !== String(env.gmailPushServiceAccount).toLowerCase()) {
                logger.warn(`Gmail push rejected: unexpected principal ${email ?? "none"}`);
                return res.status(403).json(new asyncError(403, "Forbidden", []));
            }
        } catch (error: any) {
            logger.warn(`Gmail push rejected: token verification failed (${error?.message ?? error})`);
            return res.status(401).json(new asyncError(401, "Unauthorized", []));
        }

        // { message: { data: base64({ emailAddress, historyId }) } }
        let emailAddress: string | null = null;
        try {
            const raw = req.body?.message?.data;
            if (raw) {
                const decoded = JSON.parse(Buffer.from(String(raw), "base64").toString("utf8"));
                emailAddress = decoded?.emailAddress ?? null;
            }
        } catch (error: any) {
            logger.error(`Gmail push carried an unreadable payload: ${error?.message ?? error}`);
        }

        if (!emailAddress) {
            // Valid push, nothing actionable. ACK so it is not redelivered.
            return res.status(204).send() as unknown as Response;
        }

        try {
            const result = await processMailbox(emailAddress);
            if (result.processed > 0) {
                logger.info(`Gmail push ${emailAddress}: ${result.processed} message(s), ${result.sent} sent, ${result.skipped} skipped`);
            }
        } catch (error: any) {
            // Deliberately still a 2xx — see the note above.
            logger.error(`Gmail push processing failed for ${emailAddress}: ${error?.message ?? error}`);
        }

        return res.status(204).send() as unknown as Response;
    });

    /** GET /api/gmail/oauth/start — admin. Returns the consent URL to visit. */
    oauthStart = asyncHandler(async (_req: Request, res: Response): Promise<Response> => {
        if (!env.gmailOauthClientId || !env.gmailOauthClientSecret) {
            return res.status(503).json(new asyncError(503, "Gmail OAuth is not configured", []));
        }

        const url = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
            client_id: String(env.gmailOauthClientId),
            redirect_uri: String(env.gmailOauthRedirectUri),
            response_type: "code",
            scope: GMAIL_SCOPES.join(" "),
            // offline + consent together: without them Google returns a refresh
            // token only on the FIRST ever authorisation, so a re-connect
            // silently yields none and the integration dies at the next
            // access-token expiry.
            access_type: "offline",
            prompt: "consent",
            include_granted_scopes: "true"
        }).toString();

        return res.status(200).json(new asyncResponse(200, "Visit this URL to connect the mailbox", { url }));
    });

    /** GET /api/gmail/oauth/callback — Google redirects the admin's browser here. */
    oauthCallback = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const code = String(req.query.code ?? "");
        if (!code) return res.status(400).json(new asyncError(400, "Missing authorization code", []));

        const tokens = await exchangeCodeForTokens(code);
        if (!tokens.refresh_token) {
            return res.status(400).json(new asyncError(
                400,
                "Google returned no refresh token. Remove this app at myaccount.google.com/permissions and connect again.",
                []
            ));
        }

        const email = await getProfileEmail(tokens.access_token);
        if (!email) return res.status(502).json(new asyncError(502, "Could not read the mailbox address", []));

        /**
         * Store the credential BEFORE starting the watch.
         *
         * A refresh token is only handed out once per consent, so losing it
         * because a later step failed would mean re-doing consent — and the
         * step most likely to fail is the watch, which depends on Google Cloud
         * configuration living entirely outside this app.
         */
        await GmailConnection.findOneAndUpdate(
            { email },
            {
                $set: {
                    refresh_token: tokens.refresh_token,
                    is_active: true,
                    needs_reconnect: false,
                    last_error: null
                }
            },
            { upsert: true, new: true }
        );

        let watch: { historyId: string; expiration: Date };
        try {
            watch = await startWatch(tokens.access_token);
        } catch (error: any) {
            /**
             * Almost always one of two Cloud-side mistakes, and Google's raw
             * error names neither. Both produce a mailbox that is connected and
             * permanently silent, so the message says what to check rather than
             * leaving a 500 in the logs.
             */
            const detail = error?.response?.data?.error?.message || error?.message || String(error);
            const hint =
                `Check (1) GMAIL_PUBSUB_TOPIC matches the topic exactly — Pub/Sub names are ` +
                `CASE-SENSITIVE — and (2) gmail-api-push@system.gserviceaccount.com has the ` +
                `Pub/Sub Publisher role on that topic.`;

            await GmailConnection.updateOne({ email }, { $set: { last_error: `watch failed: ${detail}` } });
            logger.error(`Gmail connected ${email} but the watch FAILED: ${detail}`);

            return res.status(502).json(new asyncError(
                502,
                `Mailbox authorised, but Gmail refused to start watching it: ${detail}. ${hint} ` +
                `Your credentials are saved — fix the topic and no re-consent is needed.`,
                []
            ));
        }

        /**
         * Keep an EXISTING history cursor; only set one on a first connect.
         *
         * Overwriting it here would silently discard every message that arrived
         * while the connection was down. That is not a rare edge case: an OAuth
         * app in "Testing" is issued refresh tokens that die after 7 days, so a
         * reconnect happens weekly, and each one would drop the leads that came
         * in between the token expiring and someone noticing.
         *
         * A first connect still anchors at "now" rather than replaying the
         * whole inbox — which would WhatsApp everyone who ever filled the form.
         * If the preserved cursor is too old for Gmail to serve, the processor
         * detects that and re-anchors with a logged warning.
         */
        const existing: any = await GmailConnection.findOne({ email }).select('last_history_id').lean();
        await GmailConnection.updateOne({ email }, {
            $set: {
                ...(existing?.last_history_id ? {} : { last_history_id: watch.historyId }),
                watch_expires_at: watch.expiration,
                last_watch_renewed_at: new Date()
            }
        });

        logger.info(`Gmail connected: ${email}, watching until ${watch.expiration.toISOString()}`);
        return res.status(200).json(new asyncResponse(200, "Mailbox connected", {
            email,
            watch_expires_at: watch.expiration,
            // Trigger senders are set separately and start EMPTY, so connecting
            // a mailbox cannot by itself start messaging people.
            next_step: "Set trigger_senders via PUT /api/gmail/connection/:email"
        }));
    });

    /** GET /api/gmail/status — admin. What is connected and is it healthy. */
    status = asyncHandler(async (_req: Request, res: Response): Promise<Response> => {
        const connections = await GmailConnection.find({})
            .select("email trigger_senders is_active needs_reconnect watch_expires_at last_watch_renewed_at last_push_at last_history_id last_error")
            .lean();

        const recent = await GmailLead.find({})
            .select("gmail_message_id from_address lead_name lead_phone funnel_slug funnel_reason status skip_reason createdAt")
            .sort({ createdAt: -1 }).limit(20).lean();

        return res.status(200).json(new asyncResponse(200, "ok", {
            template_configured: Boolean(env.msg91WaInboundLeadTemplate),
            default_funnel: env.gmailLeadDefaultFunnelSlug,
            connections: connections.map((c: any) => ({
                ...c,
                // The single most useful number here: a lapsed watch means
                // leads have silently stopped arriving.
                watch_expires_in_hours: c.watch_expires_at
                    ? Math.round((new Date(c.watch_expires_at).getTime() - Date.now()) / 3600000)
                    : null
            })),
            recent_leads: recent
        }));
    });

    /** PUT /api/gmail/connection/:email — admin. Sets which senders trigger a send. */
    updateConnection = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const email = String(req.params.email ?? "").toLowerCase();
        const body = req.body ?? {};

        const patch: Record<string, unknown> = {};
        if (Array.isArray(body.trigger_senders)) {
            patch.trigger_senders = body.trigger_senders.map((s: unknown) => String(s).toLowerCase().trim()).filter(Boolean);
        }
        if (typeof body.is_active === "boolean") patch.is_active = body.is_active;

        if (Object.keys(patch).length === 0) {
            return res.status(400).json(new asyncError(400, "Nothing to update", []));
        }

        const updated = await GmailConnection.findOneAndUpdate({ email }, { $set: patch }, { new: true })
            .select("email trigger_senders is_active").lean();
        if (!updated) return res.status(404).json(new asyncError(404, "Mailbox not connected", []));

        logger.info(`Gmail connection ${email} updated: ${JSON.stringify(patch)}`);
        return res.status(200).json(new asyncResponse(200, "Updated", updated));
    });

    /** DELETE /api/gmail/connection/:email — admin. Stops the watch and deactivates. */
    disconnect = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const email = String(req.params.email ?? "").toLowerCase();
        const connection: any = await GmailConnection.findOne({ email });
        if (!connection) return res.status(404).json(new asyncError(404, "Mailbox not connected", []));

        try {
            await stopWatch(await getAccessToken(connection.refresh_token));
        } catch (error: any) {
            // Deactivating locally still stops us acting on it, which is the
            // part that matters; the watch lapses by itself within 7 days.
            logger.error(`Could not stop the Gmail watch for ${email}: ${error?.message ?? error}`);
        }

        await GmailConnection.updateOne({ email }, { $set: { is_active: false, watch_expires_at: null } });
        return res.status(200).json(new asyncResponse(200, "Disconnected", { email }));
    });
}

export default new GmailController();
