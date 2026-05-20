import { Router } from 'express';
import whatsappWebhookController from '@/controller/whatsappWebhook.controller';

const router = Router();

// Meta's webhook handshake (GET) and inbound message delivery (POST).
// These are PUBLIC endpoints (Meta hits them) — no auth middleware.
// Security comes from: (1) verify_token on GET, (2) X-Hub-Signature-256 HMAC on POST.
router.get('/webhook', whatsappWebhookController.verify);
router.post('/webhook', whatsappWebhookController.receive);

export default router;
