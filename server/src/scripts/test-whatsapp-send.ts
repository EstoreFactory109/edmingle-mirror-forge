/**
 * Manual WhatsApp send test — direct Meta Cloud API (WhatsApp Business API).
 *
 * Auto-refreshes ACCESS_TOKEN when close to expiry (within 7 days) by exchanging it
 * for a new long-lived (~60 day) user token via the Graph fb_exchange_token flow,
 * then writes the new token back into server/.env.
 *
 * Uses the following env vars from server/.env:
 *   ACCESS_TOKEN                  — System user / app access token (Bearer).
 *   PHONE_NUMBER_ID               — Business phone-number id (the sender).
 *   WHATSAPP_BUISNESS_ACCOUNT_ID  — WABA id (logged for sanity, not strictly required for /messages).
 *   NUMBER                        — Display number of the sender (logged for sanity).
 *   APP_ID                        — Meta App ID (required for auto-refresh).
 *   APP_SECRET                    — Meta App Secret (required for auto-refresh).
 *
 * Usage:
 *   pnpm tsx server/src/scripts/test-whatsapp-send.ts --phone 9876543210 --message "hello from test"
 *
 * Flags:
 *   --phone          Required. Recipient. 10-digit (assumes +91), or with country code (91xxxxxxxxxx / +91xxxxxxxxxx).
 *   --message        Required for text mode. Body of the WhatsApp text message.
 *   --type           Optional. "text" (default) or "template".
 *   --template       Required when --type template. Template name (e.g. hello_world).
 *   --lang           Optional. Template language code. Default "en_US".
 *   --var            Optional, repeatable. Body variable values for the template, in order.
 *                      e.g. --var "John" --var "https://example.com/renew"
 *   --api            Optional. Graph API version. Default "v22.0".
 *   --dry-run        Optional. Prints request, does not hit Meta. Skips token refresh too.
 *   --no-refresh     Optional. Skip the auto-refresh check entirely.
 *   --inspect-token  Optional. Print current token expiry info and exit (no send, no refresh).
 *
 * Notes:
 *   - Plain text messages only deliver if the recipient is inside the 24-hour
 *     customer-service window (i.e. they messaged you within the last 24h).
 *     Outside that window, use --type template with an approved template name.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import axios from 'axios';

// Resolve server/.env relative to this script (server/src/scripts/test-whatsapp-send.ts → ../../.env)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENV_PATH = path.resolve(__dirname, '../../.env');
dotenv.config({ path: ENV_PATH, override: true });

const REFRESH_THRESHOLD_DAYS = 7;

interface Args {
    phone: string;
    message?: string;
    type: 'text' | 'template';
    template?: string;
    lang: string;
    vars: string[];
    apiVersion: string;
    dryRun: boolean;
    noRefresh: boolean;
    inspectTokenOnly: boolean;
}

function parseArgs(argv: string[]): Args {
    const args: Args = {
        phone: '',
        type: 'text',
        lang: 'en_US',
        vars: [],
        apiVersion: 'v22.0',
        dryRun: false,
        noRefresh: false,
        inspectTokenOnly: false
    };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        const next = () => argv[++i];
        switch (a) {
            case '--phone': args.phone = next(); break;
            case '--message': args.message = next(); break;
            case '--type': {
                const v = next();
                if (v !== 'text' && v !== 'template') {
                    console.error(`Invalid --type: ${v}. Use "text" or "template".`);
                    process.exit(1);
                }
                args.type = v;
                break;
            }
            case '--template': args.template = next(); break;
            case '--lang': args.lang = next(); break;
            case '--var': args.vars.push(next()); break;
            case '--api': args.apiVersion = next(); break;
            case '--dry-run': args.dryRun = true; break;
            case '--no-refresh': args.noRefresh = true; break;
            case '--inspect-token': args.inspectTokenOnly = true; break;
            case '-h':
            case '--help':
                printHelp();
                process.exit(0);
        }
    }
    if (args.inspectTokenOnly) return args;
    if (!args.phone) {
        printHelp();
        console.error('\nError: --phone is required.');
        process.exit(1);
    }
    if (args.type === 'text' && !args.message) {
        printHelp();
        console.error('\nError: --message is required when --type text (default).');
        process.exit(1);
    }
    if (args.type === 'template' && !args.template) {
        printHelp();
        console.error('\nError: --template is required when --type template.');
        process.exit(1);
    }
    return args;
}

function printHelp(): void {
    console.log(`
Usage:
  pnpm tsx server/src/scripts/test-whatsapp-send.ts --phone <number> --message <text> [--dry-run]
  pnpm tsx server/src/scripts/test-whatsapp-send.ts --phone <number> --type template --template <name> [--lang en_US] [--var v1 --var v2 ...]
  pnpm tsx server/src/scripts/test-whatsapp-send.ts --inspect-token

Examples:
  # Plain text (only works inside 24h customer-service window). Auto-refreshes token if needed.
  pnpm tsx server/src/scripts/test-whatsapp-send.ts --phone 9876543210 --message "Hello from test script"

  # Approved template (works any time)
  pnpm tsx server/src/scripts/test-whatsapp-send.ts --phone 9876543210 --type template --template hello_world --lang en_US

  # Template with body variables
  pnpm tsx server/src/scripts/test-whatsapp-send.ts --phone +919876543210 --type template --template renewal_reminder --var "John" --var "https://example.com/renew"

  # Check current ACCESS_TOKEN expiry without sending or refreshing
  pnpm tsx server/src/scripts/test-whatsapp-send.ts --inspect-token

  # See the exact request without sending (also skips refresh)
  pnpm tsx server/src/scripts/test-whatsapp-send.ts --phone 9876543210 --message "test" --dry-run
`);
}

function formatPhone(raw: string): string {
    let p = raw.replace(/[\s\-\(\)+]/g, '');
    if (p.length === 10) p = '91' + p;
    return p;
}

function buildPayload(args: Args, toPhone: string): Record<string, unknown> {
    if (args.type === 'text') {
        return {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: toPhone,
            type: 'text',
            text: { body: args.message }
        };
    }
    const components = args.vars.length
        ? [
              {
                  type: 'body',
                  parameters: args.vars.map(v => ({ type: 'text', text: v }))
              }
          ]
        : undefined;
    return {
        messaging_product: 'whatsapp',
        to: toPhone,
        type: 'template',
        template: {
            name: args.template,
            language: { code: args.lang },
            ...(components ? { components } : {})
        }
    };
}

interface DebugTokenInfo {
    isValid: boolean;
    expiresAt: number; // unix seconds; 0 means "never expires"
    scopes?: string[];
    rawError?: unknown;
}

async function inspectToken(
    token: string,
    appId: string,
    appSecret: string,
    apiVersion: string
): Promise<DebugTokenInfo> {
    const appAccessToken = `${appId}|${appSecret}`;
    const url = `https://graph.facebook.com/${apiVersion}/debug_token`;
    const response = await axios.get(url, {
        params: { input_token: token, access_token: appAccessToken },
        validateStatus: () => true,
        timeout: 15_000
    });
    const d = response.data?.data;
    if (!d) {
        return { isValid: false, expiresAt: 0, rawError: response.data };
    }
    return {
        isValid: !!d.is_valid,
        expiresAt: typeof d.expires_at === 'number' ? d.expires_at : 0,
        scopes: d.scopes
    };
}

async function exchangeForLongLivedToken(
    currentToken: string,
    appId: string,
    appSecret: string,
    apiVersion: string
): Promise<string> {
    const url = `https://graph.facebook.com/${apiVersion}/oauth/access_token`;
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
    throw new Error(
        `Token exchange failed: HTTP ${response.status} — ${JSON.stringify(response.data)}`
    );
}

// Replaces the ACCESS_TOKEN=... line in place. Uses ^ anchor so WHATSAPP_ACCESS_TOKEN= is NOT matched.
function writeAccessTokenToEnv(envPath: string, newToken: string): void {
    const original = fs.readFileSync(envPath, 'utf-8');
    const lineRegex = /^ACCESS_TOKEN=.*$/m;
    const replacement = `ACCESS_TOKEN=${newToken}`;
    let updated: string;
    if (lineRegex.test(original)) {
        updated = original.replace(lineRegex, replacement);
    } else {
        updated = original.endsWith('\n')
            ? original + replacement + '\n'
            : original + '\n' + replacement + '\n';
    }
    fs.writeFileSync(envPath, updated);
}

function formatExpiry(expiresAt: number): string {
    if (expiresAt === 0) return 'never';
    const nowSec = Math.floor(Date.now() / 1000);
    const remainingSec = expiresAt - nowSec;
    const days = Math.floor(remainingSec / 86400);
    const iso = new Date(expiresAt * 1000).toISOString();
    return `${days} day(s) (at ${iso})`;
}

async function ensureFreshToken(apiVersion: string): Promise<string> {
    const currentToken = process.env.ACCESS_TOKEN!;
    const appId = process.env.APP_ID;
    const appSecret = process.env.APP_SECRET;

    if (!appId || !appSecret) {
        console.warn(
            '⚠ APP_ID / APP_SECRET not set in .env — skipping auto-refresh, using existing ACCESS_TOKEN as-is.'
        );
        return currentToken;
    }

    console.log('Inspecting current ACCESS_TOKEN …');
    const info = await inspectToken(currentToken, appId, appSecret, apiVersion);

    if (info.expiresAt === 0 && info.isValid) {
        console.log('Token never expires (system user / permanent). Using as-is.');
        return currentToken;
    }
    if (!info.isValid && info.rawError) {
        console.log('debug_token response had no data block. Raw:', JSON.stringify(info.rawError));
    }

    console.log(`Token valid: ${info.isValid}. Expires in: ${formatExpiry(info.expiresAt)}.`);

    const nowSec = Math.floor(Date.now() / 1000);
    const remainingSec = info.expiresAt - nowSec;
    const needsRefresh = !info.isValid || remainingSec <= REFRESH_THRESHOLD_DAYS * 86400;
    if (!needsRefresh) {
        console.log('Token still fresh — no refresh needed.');
        return currentToken;
    }

    console.log('Token close to expiry or invalid — exchanging for a new long-lived token …');
    const newToken = await exchangeForLongLivedToken(currentToken, appId, appSecret, apiVersion);
    writeAccessTokenToEnv(ENV_PATH, newToken);
    process.env.ACCESS_TOKEN = newToken;
    console.log(`✓ New ACCESS_TOKEN written to ${ENV_PATH}`);

    const newInfo = await inspectToken(newToken, appId, appSecret, apiVersion);
    console.log(`New token valid: ${newInfo.isValid}. Expires in: ${formatExpiry(newInfo.expiresAt)}.`);
    return newToken;
}

async function main() {
    const args = parseArgs(process.argv.slice(2));

    const accessToken = process.env.ACCESS_TOKEN;
    const phoneNumberId = process.env.PHONE_NUMBER_ID;
    const wabaId = process.env.WHATSAPP_BUISNESS_ACCOUNT_ID;
    const senderNumber = process.env.NUMBER;

    if (args.inspectTokenOnly) {
        if (!accessToken) {
            console.error('Missing ACCESS_TOKEN in', ENV_PATH);
            process.exit(1);
        }
        const appId = process.env.APP_ID;
        const appSecret = process.env.APP_SECRET;
        if (!appId || !appSecret) {
            console.error('Need APP_ID and APP_SECRET in .env to inspect the token.');
            process.exit(1);
        }
        const info = await inspectToken(accessToken, appId, appSecret, args.apiVersion);
        console.log('--- ACCESS_TOKEN inspection ---');
        console.log('Env file:    ', ENV_PATH);
        console.log('Is valid:    ', info.isValid);
        console.log('Expires in:  ', formatExpiry(info.expiresAt));
        if (info.scopes) console.log('Scopes:      ', info.scopes.join(', '));
        if (info.rawError) console.log('Raw:         ', JSON.stringify(info.rawError));
        process.exit(info.isValid ? 0 : 2);
    }

    const missing: string[] = [];
    if (!accessToken) missing.push('ACCESS_TOKEN');
    if (!phoneNumberId) missing.push('PHONE_NUMBER_ID');
    if (!wabaId) missing.push('WHATSAPP_BUISNESS_ACCOUNT_ID');
    if (!senderNumber) missing.push('NUMBER');
    if (missing.length) {
        console.error(`Missing env vars in ${ENV_PATH}:`, missing.join(', '));
        process.exit(1);
    }

    // Auto-refresh token (unless dry-run or explicitly disabled).
    let tokenToUse = accessToken!;
    if (!args.dryRun && !args.noRefresh) {
        try {
            tokenToUse = await ensureFreshToken(args.apiVersion);
        } catch (err: any) {
            console.error('Token refresh failed:', err?.message ?? err);
            console.error('Continuing with the existing ACCESS_TOKEN — the send may fail if it has expired.');
        }
    } else if (args.noRefresh) {
        console.log('(--no-refresh) Skipping token expiry check.');
    }

    const toPhone = formatPhone(args.phone);
    const url = `https://graph.facebook.com/${args.apiVersion}/${phoneNumberId}/messages`;
    const payload = buildPayload(args, toPhone);

    console.log('\n--- WhatsApp Cloud API test send ---');
    console.log('Sender NUMBER:    ', senderNumber);
    console.log('PHONE_NUMBER_ID:  ', phoneNumberId);
    console.log('WABA ID:          ', wabaId);
    console.log('API URL:          ', url);
    console.log('Recipient (raw):  ', args.phone);
    console.log('Recipient (fmt):  ', toPhone);
    console.log('Message type:     ', args.type);
    if (args.type === 'text') {
        console.log('Body:             ', args.message);
    } else {
        console.log('Template:         ', args.template);
        console.log('Language:         ', args.lang);
        console.log('Variables:        ', JSON.stringify(args.vars));
    }
    console.log('Payload:');
    console.log(JSON.stringify(payload, null, 2));

    if (args.dryRun) {
        console.log('\n[dry-run] Not sending. Authorization header would be: Bearer ***redacted***');
        process.exit(0);
    }

    const startedAt = Date.now();
    try {
        const response = await axios.post(url, payload, {
            headers: {
                Authorization: `Bearer ${tokenToUse}`,
                'Content-Type': 'application/json'
            },
            timeout: 15_000,
            validateStatus: () => true
        });
        const elapsedMs = Date.now() - startedAt;

        console.log('\nHTTP status:', response.status, response.statusText);
        console.log('Elapsed:    ', `${elapsedMs}ms`);
        console.log('Response:');
        console.log(JSON.stringify(response.data, null, 2));

        const data = response.data;
        const ok = response.status >= 200 && response.status < 300 && !data?.error;
        if (ok) {
            const msgId = data?.messages?.[0]?.id;
            console.log('\nResult: SUCCESS — Meta accepted the request.');
            if (msgId) console.log('Message ID:', msgId);
            console.log('(Delivery to the handset still depends on the 24h window or template approval.)');
            process.exit(0);
        }

        console.log('\nResult: FAILED — Meta returned an error.');
        if (data?.error) {
            console.log('Error code:    ', data.error.code);
            console.log('Error subcode: ', data.error.error_subcode);
            console.log('Error message: ', data.error.message);
            console.log('Error type:    ', data.error.type);
            if (data.error.error_data?.details) {
                console.log('Details:       ', data.error.error_data.details);
            }
        }
        process.exit(2);
    } catch (error: any) {
        const elapsedMs = Date.now() - startedAt;
        console.error('\nResult: ERROR — request threw.');
        console.error('Elapsed:', `${elapsedMs}ms`);
        if (error.response) {
            console.error('HTTP status:', error.response.status, error.response.statusText);
            console.error('Response body:', JSON.stringify(error.response.data, null, 2));
        } else {
            console.error('Message:', error.message);
        }
        process.exit(2);
    }
}

main();
