/**
 * Local-only test of the inbound-payload parser. Does NOT call OpenAI or Meta.
 * Run: pnpm tsx server/src/scripts/test-webhook-parse.ts
 */
import {
    extractInboundTextMessages,
    extractInboundNonTextSenders
} from '@/services/Whatsapp/whatsappWebhook.service';

const samplePayload = {
    object: 'whatsapp_business_account',
    entry: [{
        id: 'WABA_ID',
        changes: [{
            field: 'messages',
            value: {
                messaging_product: 'whatsapp',
                metadata: { display_phone_number: '15551847762', phone_number_id: '1097904803404628' },
                contacts: [{ profile: { name: 'Test User' }, wa_id: '917047718419' }],
                messages: [
                    { from: '917047718419', id: 'wamid.TEXT1', timestamp: '1700000000', text: { body: 'When is my next class?' }, type: 'text' },
                    { from: '917047718419', id: 'wamid.IMG1', timestamp: '1700000001', type: 'image' }
                ]
            }
        }]
    }]
};

console.log('Text messages parsed:');
console.log(JSON.stringify(extractInboundTextMessages(samplePayload), null, 2));
console.log('Non-text senders:');
console.log(JSON.stringify(extractInboundNonTextSenders(samplePayload), null, 2));
