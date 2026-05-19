/**
 * Manual WhatsApp send test — direct Meta Cloud API (WhatsApp Business API).
 *
 * Uses the following env vars from server/.env:
 *   ACCESS_TOKEN                  — System user / app access token (Bearer).
 *   PHONE_NUMBER_ID               — Business phone-number id (the sender).
 *   WHATSAPP_BUISNESS_ACCOUNT_ID  — WABA id (logged for sanity, not strictly required for /messages).
 *   NUMBER                        — Display number of the sender (logged for sanity).
 *
 * Usage:
 *   pnpm tsx server/src/scripts/test-whatsapp-send.ts --phone 9876543210 --message "hello from test"
 *
 * Flags:
 *   --phone     Required. Recipient. 10-digit (assumes +91), or with country code (91xxxxxxxxxx / +91xxxxxxxxxx).
 *   --message   Required for text mode. Body of the WhatsApp text message.
 *   --type      Optional. "text" (default) or "template".
 *   --template  Required when --type template. Template name (e.g. hello_world).
 *   --lang      Optional. Template language code. Default "en_US".
 *   --var       Optional, repeatable. Body variable values for the template, in order.
 *                 e.g. --var "John" --var "https://example.com/renew"
 *   --api       Optional. Graph API version. Default "v22.0".
 *   --dry-run   Optional. Prints request, does not hit Meta.
 *
 * Notes:
 *   - Plain text messages only deliver if the recipient is inside the 24-hour
 *     customer-service window (i.e. they messaged you within the last 24h).
 *     Outside that window, use --type template with an approved template name.
 */

import 'dotenv/config';
import axios from 'axios';

interface Args {
    phone: string;
    message?: string;
    type: 'text' | 'template';
    template?: string;
    lang: string;
    vars: string[];
    apiVersion: string;
    dryRun: boolean;
}

function parseArgs(argv: string[]): Args {
    const args: Args = {
        phone: '',
        type: 'text',
        lang: 'en_US',
        vars: [],
        apiVersion: 'v22.0',
        dryRun: false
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
            case '-h':
            case '--help':
                printHelp();
                process.exit(0);
        }
    }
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

Examples:
  # Plain text (only works inside 24h customer-service window)
  pnpm tsx server/src/scripts/test-whatsapp-send.ts --phone 9876543210 --message "Hello from test script"

  # Approved template (works any time)
  pnpm tsx server/src/scripts/test-whatsapp-send.ts --phone 9876543210 --type template --template hello_world --lang en_US

  # Template with body variables
  pnpm tsx server/src/scripts/test-whatsapp-send.ts --phone +919876543210 --type template --template renewal_reminder --var "John" --var "https://example.com/renew"

  # See the exact request without sending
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

async function main() {
    const args = parseArgs(process.argv.slice(2));

    const accessToken = process.env.ACCESS_TOKEN;
    const phoneNumberId = process.env.PHONE_NUMBER_ID;
    const wabaId = process.env.WHATSAPP_BUISNESS_ACCOUNT_ID;
    const senderNumber = process.env.NUMBER;

    const missing: string[] = [];
    if (!accessToken) missing.push('ACCESS_TOKEN');
    if (!phoneNumberId) missing.push('PHONE_NUMBER_ID');
    if (!wabaId) missing.push('WHATSAPP_BUISNESS_ACCOUNT_ID');
    if (!senderNumber) missing.push('NUMBER');
    if (missing.length) {
        console.error('Missing env vars in server/.env:', missing.join(', '));
        process.exit(1);
    }

    const toPhone = formatPhone(args.phone);
    const url = `https://graph.facebook.com/${args.apiVersion}/${phoneNumberId}/messages`;
    const payload = buildPayload(args, toPhone);

    console.log('--- WhatsApp Cloud API test send ---');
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
                Authorization: `Bearer ${accessToken}`,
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
