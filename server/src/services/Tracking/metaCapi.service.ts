import axios from "axios";
import crypto from "crypto";
import { env } from "@/config/configurations";
import logger from "@/utils/logger";

const META_CAPI_TIMEOUT_MS = 10000;
const GRAPH_VERSION = "v22.0";

/**
 * The funnel's three conversion moments, as Meta sees them.
 *
 * Each sends a standard event AND a neutral custom twin under the same
 * event_id. If Meta classes the domain as health and restricts `Purchase`,
 * the ads can still optimise on `p101_step2`, whose name means nothing.
 * First month has no standard twin: it happens without the visitor, days
 * later, and is only ever a server event.
 */
export const META_EVENT_NAMES = {
    signup: ["Lead", "p101_signup"],
    demo_paid: ["Purchase", "p101_step2"],
    first_month_paid: ["p101_step3"]
} as const;

export type FunnelConversion = keyof typeof META_EVENT_NAMES;

/** content_name on the ₹99 Purchase, browser and server alike. */
export const DEMO_CONTENT_NAME = "Prenatal Onwards 99 Demo";

export interface FunnelConversionInput {
    kind: FunnelConversion;
    /** Shared with the browser pixel's eventID so Meta keeps one copy. */
    eventId: string;
    /** Dial-code qualified, digits only — how Profile.phone is stored. */
    phone?: string | null;
    /** Razorpay customer id when known, else the profile id. */
    externalId?: string | null;
    /** Rupees, not paise. */
    value?: number;
    currency?: string;
    funnelSlug?: string | null;
    clientIp?: string | null;
    userAgent?: string | null;
    fbp?: string | null;
    fbc?: string | null;
    eventTime?: Date;
}

export const sha256 = (value: string): string =>
    crypto.createHash("sha256").update(value.trim().toLowerCase()).digest("hex");

export const isMetaCapiConfigured = (): boolean => !!env.metaCapiAccessToken;

/**
 * The page the event happened on, with NO query string.
 *
 * Meta strips or restricts health words in the URLs and parameters it
 * receives, and campaign values travel in the query string. The path is the
 * funnel's own (`/f/:slug`), which is what the pack asks for.
 */
const sourceUrl = (slug?: string | null): string =>
    `${env.funnelPublicBaseUrl}/f/${encodeURIComponent(slug || "p101")}`;

/** One conversion → the Graph API event objects (standard + neutral twin). */
export function buildMetaEvents(input: FunnelConversionInput): Record<string, unknown>[] {
    const userData: Record<string, unknown> = {};
    const digits = (input.phone ?? "").replace(/\D/g, "");
    if (digits) userData.ph = [sha256(digits)];
    if (input.externalId) userData.external_id = [sha256(String(input.externalId))];
    if (input.clientIp) userData.client_ip_address = input.clientIp;
    if (input.userAgent) userData.client_user_agent = input.userAgent;
    if (input.fbp) userData.fbp = input.fbp;
    if (input.fbc) userData.fbc = input.fbc;

    const customData: Record<string, unknown> = { currency: input.currency || "INR", value: input.value ?? 0 };
    // Same label the browser pixel sends, so the two copies look identical in
    // Events Manager. Deliberately free of any health wording.
    if (input.kind === "demo_paid") customData.content_name = DEMO_CONTENT_NAME;
    const eventTime = Math.floor((input.eventTime ?? new Date()).getTime() / 1000);

    return META_EVENT_NAMES[input.kind].map((eventName) => ({
        event_name: eventName,
        event_time: eventTime,
        event_id: input.eventId,
        action_source: "website",
        event_source_url: sourceUrl(input.funnelSlug),
        user_data: userData,
        custom_data: customData
    }));
}

/**
 * Sends one conversion to Meta. Never throws: a tracking failure must not
 * take a registration or a payment webhook down with it.
 *
 * @returns true when Meta accepted it, or when CAPI is not configured (there is
 *          nothing to retry); false on a failure worth retrying.
 */
export async function sendMetaConversion(input: FunnelConversionInput): Promise<boolean> {
    if (!isMetaCapiConfigured()) return true;
    try {
        const body: Record<string, unknown> = { data: buildMetaEvents(input) };
        if (env.metaCapiTestEventCode) body.test_event_code = env.metaCapiTestEventCode;

        const response = await axios.post(
            `https://graph.facebook.com/${GRAPH_VERSION}/${env.metaPixelId}/events`,
            body,
            {
                params: { access_token: env.metaCapiAccessToken },
                timeout: META_CAPI_TIMEOUT_MS,
                validateStatus: () => true
            }
        );
        if (response.status >= 200 && response.status < 300) {
            logger.info(`Meta CAPI ${input.kind} sent (event ${input.eventId}, received ${response.data?.events_received ?? "?"})`);
            return true;
        }
        logger.error(`Meta CAPI ${input.kind} rejected (event ${input.eventId}): ${response.status} ${JSON.stringify(response.data?.error ?? response.data).slice(0, 300)}`);
        return false;
    } catch (error: any) {
        logger.error(`Meta CAPI ${input.kind} failed (event ${input.eventId}): ${error?.message ?? error}`);
        return false;
    }
}

export type MetaCapiAccess = "not_configured" | "ok" | "no_access" | "unreachable";

/**
 * Startup self-check: is the token set, and can it read the pixel?
 *
 * A failed read is only a warning: Events Manager's own Conversions API tokens
 * are send-only. The loud error is reserved for a test event code left on in
 * production, which silently sends every event to Test Events. Never throws.
 */
export async function checkMetaCapiAccess(): Promise<MetaCapiAccess> {
    if (!isMetaCapiConfigured()) {
        logger.warn("Meta CAPI: META_CAPI_ACCESS_TOKEN is not set; server-side Lead/Purchase events are OFF");
        return "not_configured";
    }
    if (env.metaCapiTestEventCode && process.env.NODE_ENV === "production") {
        logger.error("Meta CAPI: META_CAPI_TEST_EVENT_CODE is set in production; every event goes to Test Events only and is NOT used for ads");
    }
    try {
        const response = await axios.get(`https://graph.facebook.com/${GRAPH_VERSION}/${env.metaPixelId}`, {
            params: { fields: "id,name", access_token: env.metaCapiAccessToken },
            timeout: META_CAPI_TIMEOUT_MS,
            validateStatus: () => true
        });
        if (response.status >= 200 && response.status < 300 && response.data?.id) {
            logger.info(`Meta CAPI: token can reach pixel ${env.metaPixelId}`);
            return "ok";
        }
        // Not an error on its own: a token generated from the dataset's own
        // Conversions API settings can SEND events but not READ the dataset
        // (verified 26 Nov 2026: GET gives "Missing Permission", POST /events
        // is accepted). Only a rejected send proves the token is wrong, and
        // sendMetaConversion logs those with Meta's reason.
        logger.warn(`Meta CAPI: token cannot read pixel ${env.metaPixelId} (${response.status} ${JSON.stringify(response.data?.error?.message ?? response.data).slice(0, 200)}). Normal for a send-only Conversions API token; watch for "Meta CAPI ... rejected" lines to see real failures.`);
        return "no_access";
    } catch (error: any) {
        logger.error(`Meta CAPI: access check failed: ${error?.message ?? error}`);
        return "unreachable";
    }
}

/**
 * The visitor's IP for Meta's matching, from behind the nginx in front of the
 * app. The first X-Forwarded-For hop is client-supplied and spoofable, which is
 * fine here: it is only a matching hint, never used for any decision. Kept
 * separate from `req.ip` on purpose — turning on `trust proxy` globally would
 * change the keys the OTP rate limiters count against.
 */
export function clientIpFrom(headers: Record<string, unknown>, fallback?: string | null): string | null {
    const forwarded = headers["x-forwarded-for"];
    const first = (Array.isArray(forwarded) ? forwarded[0] : String(forwarded ?? "")).split(",")[0]?.trim();
    const ip = first || headers["x-real-ip"] || fallback || "";
    return String(ip).replace(/^::ffff:/, "") || null;
}
