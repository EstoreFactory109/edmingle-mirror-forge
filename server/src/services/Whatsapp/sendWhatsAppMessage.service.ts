/**
 * Meta WhatsApp Cloud API send service.
 *
 * Replies to users via the direct Meta Graph API. Auto-refreshes ACCESS_TOKEN
 * in-place inside server/.env when it's within 7 days of expiry, using APP_ID
 * and APP_SECRET. Mirrors the logic in scripts/test-whatsapp-send.ts so the two
 * stay in sync.
 *
 * Required env (server/.env):
 *   ACCESS_TOKEN, PHONE_NUMBER_ID
 *   APP_ID, APP_SECRET (only required for auto-refresh)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import axios from 'axios';
import logger from '@/utils/logger';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENV_PATH = path.resolve(__dirname, '../../../.env');

const API_VERSION = 'v22.0';
const REFRESH_THRESHOLD_DAYS = 7;

interface DebugTokenInfo {
    isValid: boolean;
    expiresAt: number;
}

async function inspectToken(token: string, appId: string, appSecret: string): Promise<DebugTokenInfo> {
    const url = `https://graph.facebook.com/${API_VERSION}/debug_token`;
    const response = await axios.get(url, {
        params: { input_token: token, access_token: `${appId}|${appSecret}` },
        validateStatus: () => true,
        timeout: 15_000
    });
    const d = response.data?.data;
    if (!d) return { isValid: false, expiresAt: 0 };
    return {
        isValid: !!d.is_valid,
        expiresAt: typeof d.expires_at === 'number' ? d.expires_at : 0
    };
}

async function exchangeForLongLivedToken(currentToken: string, appId: string, appSecret: string): Promise<string> {
    const url = `https://graph.facebook.com/${API_VERSION}/oauth/access_token`;
    const response = await axios.get(url, {
        params: {
            grant_type: 'fb_exchange_token',
            client_id: appId,
            client_secret: appSecret,
            fb_exchange_token: currentToken
        },
        validateStatus: () => true,
        timeout: 20_000
    });
    if (response.status >= 200 && response.status < 300 && response.data?.access_token) {
        return response.data.access_token as string;
    }
    throw new Error(`Token exchange failed: HTTP ${response.status} ${JSON.stringify(response.data)}`);
}

function writeAccessTokenToEnv(newToken: string): void {
    const original = fs.readFileSync(ENV_PATH, 'utf-8');
    const lineRegex = /^ACCESS_TOKEN=.*$/m;
    const replacement = `ACCESS_TOKEN=${newToken}`;
    const updated = lineRegex.test(original)
        ? original.replace(lineRegex, replacement)
        : (original.endsWith('\n') ? original + replacement + '\n' : original + '\n' + replacement + '\n');
    fs.writeFileSync(ENV_PATH, updated);
}

async function ensureFreshToken(): Promise<string> {
    const current = process.env.ACCESS_TOKEN;
    const appId = process.env.APP_ID;
    const appSecret = process.env.APP_SECRET;

    if (!current) throw new Error('ACCESS_TOKEN missing from env');
    if (!appId || !appSecret) {
        logger.warn('APP_ID/APP_SECRET missing — skipping WhatsApp token refresh, using current token as-is.');
        return current;
    }

    const info = await inspectToken(current, appId, appSecret);
    if (info.expiresAt === 0 && info.isValid) return current;

    const nowSec = Math.floor(Date.now() / 1000);
    const needsRefresh = !info.isValid || (info.expiresAt - nowSec) <= REFRESH_THRESHOLD_DAYS * 86400;
    if (!needsRefresh) return current;

    logger.info('WhatsApp ACCESS_TOKEN close to expiry — refreshing via fb_exchange_token …');
    const fresh = await exchangeForLongLivedToken(current, appId, appSecret);
    writeAccessTokenToEnv(fresh);
    process.env.ACCESS_TOKEN = fresh;
    logger.info('WhatsApp ACCESS_TOKEN refreshed and written to .env');
    return fresh;
}

export function normalizeRecipientPhone(raw: string): string {
    let p = raw.replace(/[\s\-\(\)+]/g, '');
    if (p.length === 10) p = '91' + p;
    return p;
}

export interface SendTextResult {
    success: boolean;
    messageId?: string;
    error?: string;
    status?: number;
}

export async function sendTextMessage(toPhone: string, body: string): Promise<SendTextResult> {
    try {
        const phoneNumberId = process.env.PHONE_NUMBER_ID;
        if (!phoneNumberId) return { success: false, error: 'PHONE_NUMBER_ID missing from env' };

        const token = await ensureFreshToken();
        const url = `https://graph.facebook.com/${API_VERSION}/${phoneNumberId}/messages`;
        const payload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: normalizeRecipientPhone(toPhone),
            type: 'text',
            text: { body }
        };

        const response = await axios.post(url, payload, {
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            timeout: 15_000,
            validateStatus: () => true
        });

        const data = response.data;
        const ok = response.status >= 200 && response.status < 300 && !data?.error;
        if (ok) {
            return { success: true, messageId: data?.messages?.[0]?.id, status: response.status };
        }
        logger.error(`WhatsApp send failed: HTTP ${response.status} ${JSON.stringify(data?.error || data)}`);
        return { success: false, status: response.status, error: data?.error?.message || `HTTP ${response.status}` };
    } catch (err: any) {
        logger.error(`WhatsApp send threw: ${err?.message ?? err}`);
        return { success: false, error: err?.message ?? String(err) };
    }
}
