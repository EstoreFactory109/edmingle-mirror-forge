import { Router, type Request, type Response } from 'express';
import crypto from 'crypto';
import { env } from '@/config/configurations';
import { handleInboundReply } from '@/services/Msg91/whatsappOptOut';
import { routeInboundMessage } from '@/services/WhatsappFunnel/inboundRouter';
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
router.post('/inbound', async (req: Request, res: Response) => {
    if (!tokenMatches(req.query.token)) {
        return res.status(403).json({ status: 403, message: 'Forbidden', error: [] });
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

export default router;
