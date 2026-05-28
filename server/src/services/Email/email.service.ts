/**
 * Optional transactional email service. Uses Resend's HTTPS API via Node's
 * built-in fetch, so no new dependency is required. Activates only when
 * RESEND_API_KEY is set. Returns { success: false } silently otherwise — the
 * existing flow (WhatsApp-only notifications) is unaffected.
 *
 * To enable in production:
 *   1. Sign up at resend.com (free tier covers small volume).
 *   2. Verify the sender domain (e.g. app.pregnancy101.in).
 *   3. Set env vars on the VM:
 *        RESEND_API_KEY=...
 *        RESEND_FROM_EMAIL=no-reply@app.pregnancy101.in
 *   4. Restart the container.
 *
 * Swapping to another provider (SendGrid, AWS SES, Mailgun) is a one-function
 * change here; the rest of the codebase only sees sendEmail().
 */

import logger from "@/utils/logger";

export interface SendEmailResult {
    success: boolean;
    error?: string;
    transport: 'resend' | 'noop';
}

export async function sendEmail(to: string, subject: string, body: string): Promise<SendEmailResult> {
    const apiKey = process.env.RESEND_API_KEY;
    const fromAddress = process.env.RESEND_FROM_EMAIL || 'no-reply@app.pregnancy101.in';

    if (!apiKey) {
        return { success: false, transport: 'noop', error: 'RESEND_API_KEY not configured' };
    }
    if (!to || typeof to !== 'string' || !to.includes('@')) {
        return { success: false, transport: 'resend', error: 'Invalid recipient address' };
    }

    try {
        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                from: fromAddress,
                to: [to],
                subject,
                text: body
            })
        });

        if (response.ok) {
            return { success: true, transport: 'resend' };
        }
        const errorBody = await response.text().catch(() => '<unreadable>');
        logger.warn(`Resend send failed: HTTP ${response.status} — ${errorBody}`);
        return { success: false, transport: 'resend', error: `HTTP ${response.status}` };
    } catch (err: any) {
        logger.error(`sendEmail threw: ${err?.message ?? err}`);
        return { success: false, transport: 'resend', error: err?.message ?? String(err) };
    }
}
