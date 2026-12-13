import { Router, type Request, type Response } from 'express';
import crypto from 'crypto';
import { env } from '@/config/configurations';
import { handleInboundReply, parseInbound } from '@/services/Msg91/whatsappOptOut';
import Msg91InboundCall from '@/models/AuditLog/msg91InboundCall.model';
import { routeInboundMessage } from '@/services/WhatsappFunnel/inboundRouter';
import { handleDeliveryReports, looksLikeDeliveryReport } from '@/services/Msg91/deliveryReport';
import logger from '@/utils/logger';

const router = Router();

const tokenMatches = (given: unknown): boolean => {
    const expected = env.msg91InboundToken;
    if (!expected || typeof given !== 'string') return false;
    const a = Buffer.from(given);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
};

/**
 * POST /api/msg91/inbound?token=<MSG91_INBOUND_TOKEN>
 *
 * MSG91's inbound-WhatsApp webhook: replies to our messages, which is how a
 * STOP reaches us. Public (MSG91 calls it), so the shared token in the URL is
 * the only gate — MSG91 does not sign its callbacks. Without the token nothing
 * is accepted, so a stranger cannot opt other people out.
 *
 * Always 200 once authenticated: a reply we could not act on is logged, and a
 * 5xx would only make MSG91 redeliver the same message.
 *
 * STOP / START are applied before answering (quick). Any other message goes to
 * the WhatsApp funnel (leads) or the student assistant (students) AFTER the
 * 200, since a model call can take seconds and a slow webhook gets redelivered.
 */
/** Field names of a payload (and of its first item when it is a list) — never the values. */
const shapeOf = (body: unknown): string[] => {
    const first = Array.isArray(body) ? body[0] : body;
    if (!first || typeof first !== 'object') return [];
    return Object.keys(first).slice(0, 60).map((key) => (Array.isArray(body) ? `[0].${key}` : key));
};

router.post('/inbound', async (req: Request, res: Response) => {
    // Every call is noted (names only, kept 7 days), so a webhook that is
    // misconfigured or sending an unexpected shape can be seen in the database.
    const tokenOk = tokenMatches(req.query.token);
    Msg91InboundCall.create({
        token_ok: tokenOk,
        content_type: String(req.headers['content-type'] ?? '').slice(0, 100),
        body_type: Array.isArray(req.body) ? 'array' : typeof req.body,
        keys: shapeOf(req.body),
        parsed: tokenOk && parseInbound(req.body) !== null
    }).catch((error: any) => logger.error(`MSG91 inbound call note failed: ${error?.message ?? error}`));

    if (!tokenOk) {
        return res.status(403).json({ status: 403, message: 'Forbidden', error: [] });
    }
    // MSG91 may be pointed at this one URL for delivery reports too.
    if (looksLikeDeliveryReport(req.body, parseInbound(req.body)?.text)) {
        res.status(200).json({ status: 200, message: 'ok' });
        void handleDeliveryReports(req.body);
        return res;
    }
    let inbound: Awaited<ReturnType<typeof handleInboundReply>> = null;
    try {
        inbound = await handleInboundReply(req.body);
    } catch (error: any) {
        logger.error(`MSG91 inbound handling failed: ${error?.message ?? error}`);
    }
    res.status(200).json({ status: 200, message: 'ok' });
    if (inbound?.action === 'none') {
        void routeInboundMessage(inbound.phone, inbound.text);
    }
    return res;
});

/**
 * POST /api/msg91/report?token=<MSG91_INBOUND_TOKEN>
 *
 * MSG91's "On Report Received" webhook (WhatsApp): the real delivery outcome of
 * each message we sent. Same token gate as /inbound. Answers 200 straight away
 * and applies the reports after, so a slow database never makes MSG91 resend.
 */
router.post('/report', (req: Request, res: Response) => {
    if (!tokenMatches(req.query.token)) {
        return res.status(403).json({ status: 403, message: 'Forbidden', error: [] });
    }
    res.status(200).json({ status: 200, message: 'ok' });
    void handleDeliveryReports(req.body).catch((error: any) =>
        logger.error(`MSG91 delivery report handling failed: ${error?.message ?? error}`)
    );
    return res;
});

export default router;
