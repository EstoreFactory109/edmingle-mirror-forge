import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

/**
 * The built-in "link expired" page must render with HTTP 200.
 *
 * WhatsApp's in-app browser — and some mobile browsers — replace the body of a
 * 4xx response with their own generic error screen. Users then see something
 * that reads as "404" instead of the explanation, which is exactly the confusion
 * this page exists to prevent. Nothing machine-readable consumes this status.
 *
 * LINK_EXPIRED_URL is left unset here so the built-in page is used rather than a
 * redirect to a hosted page.
 */

vi.mock('@/utils/logger', () => ({
    default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}));
vi.mock('@/config/configurations', () => ({
    env: { linkExpiredUrl: undefined, linkBaseUrl: 'https://app.pregnancy101.in' }
}));
// No link will ever be found, so every request takes the refuse path.
vi.mock('@/models/ShortLink/shortLink.model', () => ({
    default: {
        findOne: () => ({ lean: async () => null }),
        findOneAndUpdate: () => ({ lean: async () => null })
    }
}));

import linkRoutes from '@/routes/link/link.routes';

const app = express();
app.use('/r', linkRoutes);

const asBrowser = (r: request.Test) =>
    r.set('User-Agent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Safari/604.1')
     .set('Accept', 'text/html,application/xhtml+xml');

describe('built-in expired page', () => {
    it('responds 200 so every browser renders our message, not its own error', async () => {
        const res = await asBrowser(request(app).get('/r/whatever'));

        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/html/);
    });

    it('explains what happened and what to do next', async () => {
        const res = await asBrowser(request(app).get('/r/whatever'));

        expect(res.text).toContain('This link has expired');
        expect(res.text).toContain('most recent link');
    });

    it('does the same for a non-browser request', async () => {
        const res = await request(app).get('/r/whatever').set('User-Agent', 'curl/8.0');

        expect(res.status).toBe(200);
    });
});
