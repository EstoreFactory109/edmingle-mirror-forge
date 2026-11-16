import { Request, Response } from 'express';
import asyncHandler from '@/utils/asynchandler';
import {
    verifySignature,
    processInboundWebhook
} from '@/services/Whatsapp/whatsappWebhook.service';
import logger from '@/utils/logger';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';

// Augment Express Request to carry the raw body the JSON middleware preserves
// for signature verification. The augmentation is local to this file.
interface RequestWithRawBody extends Request {
    rawBody?: Buffer;
}

class WhatsAppWebhookController {
    // GET /api/whatsapp/webhook — Meta hits this once during webhook setup with
    //   hub.mode=subscribe, hub.verify_token=<your-token>, hub.challenge=<random>
    // We echo back hub.challenge if our token matches.
    verify = (req: Request, res: Response): Response => {
        const mode = req.query['hub.mode'];
        const token = req.query['hub.verify_token'];
        const challenge = req.query['hub.challenge'];
        const expected = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;

        if (!expected) {
            logger.error('WHATSAPP_WEBHOOK_VERIFY_TOKEN not set — cannot verify webhook.');
            return res.status(500).send('Server misconfigured.');
        }

        if (mode === 'subscribe' && token === expected && typeof challenge === 'string') {
            logger.info('WhatsApp webhook verification successful.');
            return res.status(200).send(challenge);
        }

        logger.warn('WhatsApp webhook verification failed.');
        return res.status(403).send('Forbidden');
    };

    // POST /api/whatsapp/webhook — inbound messages and delivery statuses.
    // Best practice per Meta: ACK with 200 ASAP and process async, otherwise
    // Meta retries and we get duplicates. We respond immediately and process in
    // the background; in-process dedupe in the service handles any retries.
    receive = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const reqWithRaw = req as RequestWithRawBody;
        const signature = req.header('x-hub-signature-256');
        const rawBody = reqWithRaw.rawBody;

        if (!rawBody) {
            logger.error('Webhook raw body missing — express.json verify hook may not be wired.');
            return res.status(500).json({ error: 'Server misconfigured.' });
        }

        if (!verifySignature(rawBody, signature)) {
            logger.warn('WhatsApp webhook signature verification failed.');
            return res.status(401).json({ error: 'Invalid signature.' });
        }

        // ACK immediately; do not await the AI/send pipeline.
        res.status(200).json({ received: true });
        // One bot per number: while the MSG91 assistant or WhatsApp funnel is
        // on, they answer and this older Meta-direct bot stays quiet, so nobody
        // gets two replies.
        Promise.all([isAutomationEnabled('whatsapp_assistant'), isAutomationEnabled('whatsapp_funnel')])
            .then(([assistantOn, funnelOn]) => (assistantOn || funnelOn ? undefined : processInboundWebhook(req.body)))
            .catch((err) => {
                logger.error(`processInboundWebhook failed: ${err?.message ?? err}`);
            });
        return res;
    });
}

export default new WhatsAppWebhookController();
