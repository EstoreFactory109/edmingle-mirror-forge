import { describe, test, expect, beforeAll } from 'vitest';
import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import crypto from 'crypto';

/**
 * Razorpay webhook signature verification — ISOLATED integration test.
 *
 * The signature is an HMAC over the EXACT bytes Razorpay sent, so this endpoint
 * is uniquely sensitive to body-parser ordering. A regression here is silent:
 * the endpoint keeps returning a plausible status while every payment captured
 * outside the browser -- and, once UPI Autopay ships, every recurring debit --
 * stops being recorded.
 *
 * Two mounts are exercised deliberately:
 *
 *   "raw mount"      mirrors api/server.ts — a route-scoped express.raw() ahead
 *                    of the global express.json(), so req.body is a Buffer.
 *   "json-only"      the pre-existing arrangement, where the only raw bytes
 *                    available are the ones express.json()'s verify callback
 *                    stashes on req.rawBody.
 *
 * Both must verify successfully. That is what makes the parser change safe to
 * land (and safe to revert) without a coordinated deploy.
 */

const WEBHOOK_SECRET = 'test-webhook-secret';
const WEBHOOK_PATH = '/api/payments/razorpay/webhook';

// A payment.captured event with no notes.user_id: enough to exercise signature
// verification and JSON parsing, and it short-circuits before any DB work.
const EVENT_BODY = JSON.stringify({
  event: 'payment.captured',
  payload: { payment: { entity: { id: 'pay_TEST123', order_id: 'order_TEST123', notes: {} } } },
});

const sign = (body: string, secret = WEBHOOK_SECRET) =>
  crypto.createHmac('sha256', secret).update(Buffer.from(body, 'utf8')).digest('hex');

let rawMountApp: Express;
let jsonOnlyApp: Express;

beforeAll(async () => {
  // Read at import time by the config/Razorpay client, so set before importing.
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
  process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_dummy';
  process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'dummy_secret';
  process.env.JSON_WEB_TOKEN_SECRET = process.env.JSON_WEB_TOKEN_SECRET || 'test-jwt-secret';

  const paymentsRoutes = (await import('@/routes/payments/payments.routes')).default;

  // Mirrors the real middleware order in api/server.ts.
  rawMountApp = express();
  rawMountApp.use(cookieParser() as any);
  rawMountApp.use(WEBHOOK_PATH, express.raw({ type: '*/*', limit: '2mb' }));
  rawMountApp.use(express.json({
    limit: '50mb',
    verify: (req: any, _res, buf) => { req.rawBody = buf; },
  }));
  rawMountApp.use('/api/payments', paymentsRoutes);

  // The arrangement before the raw mount existed: json-only, raw bytes reachable
  // only through the verify callback.
  jsonOnlyApp = express();
  jsonOnlyApp.use(cookieParser() as any);
  jsonOnlyApp.use(express.json({
    limit: '50mb',
    verify: (req: any, _res, buf) => { req.rawBody = buf; },
  }));
  jsonOnlyApp.use('/api/payments', paymentsRoutes);
});

describe.each([
  ['raw mount (matches api/server.ts)', () => rawMountApp],
  ['json-only (rawBody fallback)', () => jsonOnlyApp],
])('Razorpay webhook signature — %s', (_label, getApp) => {
  test('accepts a correctly signed payload', async () => {
    const res = await request(getApp())
      .post(WEBHOOK_PATH)
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sign(EVENT_BODY))
      .send(EVENT_BODY);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: true });
  });

  test('rejects a payload signed with the wrong secret', async () => {
    const res = await request(getApp())
      .post(WEBHOOK_PATH)
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sign(EVENT_BODY, 'not-the-secret'))
      .send(EVENT_BODY);

    expect(res.status).toBe(401);
  });

  test('rejects a tampered body under a signature for the original', async () => {
    const tampered = EVENT_BODY.replace('pay_TEST123', 'pay_ATTACKER');
    const res = await request(getApp())
      .post(WEBHOOK_PATH)
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sign(EVENT_BODY))
      .send(tampered);

    expect(res.status).toBe(401);
  });

  test('rejects a request with no signature header', async () => {
    const res = await request(getApp())
      .post(WEBHOOK_PATH)
      .set('Content-Type', 'application/json')
      .send(EVENT_BODY);

    expect(res.status).toBe(400);
  });

  test('rejects a correctly signed body that is not valid JSON', async () => {
    const notJson = '{"event": "payment.captured", ';
    const res = await request(getApp())
      .post(WEBHOOK_PATH)
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sign(notJson))
      .send(notJson);

    expect(res.status).toBe(400);
  });
});

describe('Razorpay webhook — misconfiguration', () => {
  test('rejects every webhook when the webhook secret is unset', async () => {
    // The handler reads env.razorpayWebhookSecret per request, so the field is
    // blanked in place. Re-importing the module graph instead would make
    // mongoose recompile already-registered models.
    const { env } = await import('@/config/configurations');
    const saved = env.razorpayWebhookSecret;
    env.razorpayWebhookSecret = undefined;

    try {
      const res = await request(rawMountApp)
        .post(WEBHOOK_PATH)
        .set('Content-Type', 'application/json')
        .set('x-razorpay-signature', sign(EVENT_BODY))
        .send(EVENT_BODY);

      // Fails closed: an unsigned-but-accepted webhook would let anyone mark any
      // payment captured, so a missing secret must never degrade to "allow".
      expect(res.status).toBe(500);
    } finally {
      env.razorpayWebhookSecret = saved;
    }
  });
});
