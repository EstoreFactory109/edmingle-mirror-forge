import { describe, it, expect, beforeEach, vi } from 'vitest';

/**
 * Delivery behaviour of the expiring-link layer inside SendWebinarReminderService,
 * across both delivery modes.
 *
 * The companion suite webinarReminderJoinButton.test.ts covers the un-minted
 * behaviour and must keep passing untouched — together the two files assert that
 * expiring links are purely additive.
 *
 * The mint service is mocked here; webinarLinkService.test.ts covers it, and
 * linkRedirect.integration.test.ts covers the actual click counting.
 */

const linkMock = vi.hoisted(() => ({
    isLinkExpiryConfigured: vi.fn() as any,
    mintForRecipients: vi.fn() as any
}));
const msg91Mock = vi.hoisted(() => ({
    sendMsg91WaTemplate: vi.fn() as any
}));

// `env` is mutated per test to switch delivery mode, so it is a shared object.
const testEnv = vi.hoisted(() => ({
    msg91WaReminderTemplate: 'class_remainder',
    msg91WaWebinarTemplate: 'webinar_remainder',
    msg91WaWebinarButtonBaseUrl: 'https://event.webinarjam.com/k50r1k/register',
    msg91WaWebinarMultiTemplate: 'multiple_webinar_links',
    msg91WaWebinarMultiButtonBaseUrl: 'https://pregnancy-101.netlify.app',
    linkBaseUrl: 'https://app.pregnancy101.in',
    linkDelivery: 'button' as string
}));

vi.mock('@/services/WebinarLink/webinarLink.service', () => linkMock);
vi.mock('@/services/Msg91/sendMsg91Otp.service', () => msg91Mock);
vi.mock('@/utils/logger', () => ({
    default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}));
vi.mock('@/config/configurations', () => ({ env: testEnv }));

import SendWebinarReminderService from '@/services/Whatsapp/sendWebinarReminder.service';

const WEBINAR_LINK = 'https://event.webinarjam.com/k50r1k/register/xwlq7psx';
const PHONES = ['919000000001', '919000000002', '919000000003'];

const linkFor = (token: string) => ({ url: `https://app.pregnancy101.in/r/${token}`, token });

/** Positional args of the Nth MSG91 call: [phone, template, options]. */
const callArgs = (index: number) => msg91Mock.sendMsg91WaTemplate.mock.calls[index] as any[];

beforeEach(() => {
    vi.clearAllMocks();
    msg91Mock.sendMsg91WaTemplate.mockResolvedValue({ success: true, statusCode: 200, message: 'ok', data: null });
    linkMock.isLinkExpiryConfigured.mockReturnValue(true);
    linkMock.mintForRecipients.mockResolvedValue(new Map());
    testEnv.linkDelivery = 'button';
});

describe("button delivery — the existing webinar templates, token in the button", () => {
    it('sends the EXISTING webinar template with the token as the button value', async () => {
        linkMock.mintForRecipients.mockResolvedValue(
            new Map([[PHONES[0], linkFor('a1b2c3')]])
        );

        await SendWebinarReminderService.sendBulkReminders([PHONES[0]], WEBINAR_LINK, 'single');

        const [phone, template, options] = callArgs(0);
        expect(phone).toBe(PHONES[0]);
        expect(template).toBe('webinar_remainder');
        expect(options).toEqual({ buttonValue: 'a1b2c3' });
    });

    it('uses the existing multi template for multiple-mode links', async () => {
        linkMock.mintForRecipients.mockResolvedValue(
            new Map([[PHONES[0], linkFor('ddd444')]])
        );

        await SendWebinarReminderService.sendBulkReminders(
            [PHONES[0]],
            'https://pregnancy-101.netlify.app/class-topics/',
            'multiple'
        );

        const [, template, options] = callArgs(0);
        expect(template).toBe('multiple_webinar_links');
        expect(options).toEqual({ buttonValue: 'ddd444' });
    });

    it('never leaks the original webinar URL into the payload', async () => {
        linkMock.mintForRecipients.mockResolvedValue(
            new Map([[PHONES[0], linkFor('a1b2c3')]])
        );

        await SendWebinarReminderService.sendBulkReminders([PHONES[0]], WEBINAR_LINK, 'single');

        const payload = JSON.stringify(msg91Mock.sendMsg91WaTemplate.mock.calls[0]);
        expect(payload).not.toContain(WEBINAR_LINK);
        expect(payload).not.toContain('xwlq7psx');
    });

    it('gives every recipient their OWN token, so the click limit is per student', async () => {
        linkMock.mintForRecipients.mockResolvedValue(
            new Map([
                [PHONES[0], linkFor('aaa111')],
                [PHONES[1], linkFor('bbb222')],
                [PHONES[2], linkFor('ccc333')]
            ])
        );

        await SendWebinarReminderService.sendBulkReminders(PHONES, WEBINAR_LINK, 'single');

        expect(msg91Mock.sendMsg91WaTemplate).toHaveBeenCalledTimes(3);
        const tokens = msg91Mock.sendMsg91WaTemplate.mock.calls.map((c: any[]) => c[2].buttonValue);
        expect(tokens).toEqual(['aaa111', 'bbb222', 'ccc333']);
        expect(new Set(tokens).size).toBe(3);
    });

    it('sends the original link INLINE — never a dead button — when a recipient has no token', async () => {
        // The templates' approved base is now our /r/ endpoint, so a raw
        // WebinarJam suffix in the button would 404.
        linkMock.mintForRecipients.mockResolvedValue(new Map());

        await SendWebinarReminderService.sendBulkReminders([PHONES[0]], WEBINAR_LINK, 'single');

        const [, template, options] = callArgs(0);
        expect(template).toBe('class_remainder');
        expect(options).toEqual({ bodyValues: [WEBINAR_LINK] });
    });

    it('serves a partially-covered batch with a per-recipient mix, sending to everyone', async () => {
        linkMock.mintForRecipients.mockResolvedValue(
            new Map([[PHONES[1], linkFor('bbb222')]])
        );

        const result = await SendWebinarReminderService.sendBulkReminders(PHONES, WEBINAR_LINK, 'single');

        expect(msg91Mock.sendMsg91WaTemplate).toHaveBeenCalledTimes(3);
        expect(callArgs(0)[1]).toBe('class_remainder');
        expect(callArgs(1)[1]).toBe('webinar_remainder');
        expect(callArgs(1)[2]).toEqual({ buttonValue: 'bbb222' });
        expect(callArgs(2)[1]).toBe('class_remainder');
        expect(result.success).toBe(true);
        expect((result.data as any[]).length).toBe(3);
    });
});

describe("inline delivery — no template edit needed", () => {
    beforeEach(() => {
        testEnv.linkDelivery = 'inline';
    });

    it('sends the expiring link in the body of the existing live-class template', async () => {
        linkMock.mintForRecipients.mockResolvedValue(
            new Map([[PHONES[0], linkFor('a1b2c3')]])
        );

        await SendWebinarReminderService.sendBulkReminders([PHONES[0]], WEBINAR_LINK, 'single');

        const [phone, template, options] = callArgs(0);
        expect(phone).toBe(PHONES[0]);
        expect(template).toBe('class_remainder');
        expect(options).toEqual({ bodyValues: ['https://app.pregnancy101.in/r/a1b2c3'] });
    });

    it('keeps using the untouched webinar button for a recipient without a token', async () => {
        // In inline mode the webinar templates still have their ORIGINAL bases,
        // so the button is still correct for un-shortened recipients.
        linkMock.mintForRecipients.mockResolvedValue(new Map());

        await SendWebinarReminderService.sendBulkReminders([PHONES[0]], WEBINAR_LINK, 'single');

        const [, template, options] = callArgs(0);
        expect(template).toBe('webinar_remainder');
        expect(options).toEqual({ buttonValue: 'xwlq7psx' });
    });
});

describe('fail-open', () => {
    it('behaves exactly as before when switched off and delivery is the default', async () => {
        linkMock.isLinkExpiryConfigured.mockReturnValue(false);
        testEnv.linkDelivery = 'inline'; // the default

        await SendWebinarReminderService.sendBulkReminders([PHONES[0]], WEBINAR_LINK, 'single');

        expect(linkMock.mintForRecipients).not.toHaveBeenCalled();
        const [, template, options] = callArgs(0);
        expect(template).toBe('webinar_remainder');
        expect(options).toEqual({ buttonValue: 'xwlq7psx' });
    });

    it('never sends a raw webinar suffix once LINK_DELIVERY=button, even with minting off', async () => {
        // The dangerous misconfiguration: templates already repointed at /r/, but
        // minting disabled. A WebinarJam suffix in that button is a guaranteed 404,
        // so the original link must go inline instead.
        linkMock.isLinkExpiryConfigured.mockReturnValue(false);
        testEnv.linkDelivery = 'button';

        await SendWebinarReminderService.sendBulkReminders([PHONES[0]], WEBINAR_LINK, 'single');

        const [, template, options] = callArgs(0);
        expect(template).toBe('class_remainder');
        expect(options).toEqual({ bodyValues: [WEBINAR_LINK] });
    });

    it('still sends when minting throws outright', async () => {
        linkMock.mintForRecipients.mockRejectedValue(new Error('mint failed'));

        const result = await SendWebinarReminderService.sendBulkReminders(
            [PHONES[0]],
            WEBINAR_LINK,
            'single'
        );

        expect(result.success).toBe(true);
        expect(msg91Mock.sendMsg91WaTemplate).toHaveBeenCalledTimes(1);
    });
});

describe('the result contract webinarScheduleAutomation depends on', () => {
    it('still returns per-phone { phoneNumber, success } entries when links are minted', async () => {
        linkMock.mintForRecipients.mockResolvedValue(
            new Map([
                [PHONES[0], linkFor('aaa111')],
                [PHONES[1], linkFor('bbb222')]
            ])
        );
        msg91Mock.sendMsg91WaTemplate.mockImplementation(async (phone: string) =>
            phone === PHONES[1]
                ? { success: false, statusCode: 500, message: 'nope', data: null }
                : { success: true, statusCode: 200, message: 'ok', data: null }
        );

        const result = await SendWebinarReminderService.sendBulkReminders(
            [PHONES[0], PHONES[1]],
            WEBINAR_LINK,
            'single'
        );

        expect(result.status).toBe(207);
        const data = result.data as any[];
        expect(data.map((d) => d.phoneNumber)).toEqual([PHONES[0], PHONES[1]]);
        expect(data.map((d) => d.success)).toEqual([true, false]);
    });
});
