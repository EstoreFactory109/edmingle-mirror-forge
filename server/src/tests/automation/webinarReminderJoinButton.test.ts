import { describe, test, expect, beforeEach, vi } from 'vitest';

/**
 * Guards the split between the two class-reminder templates:
 *
 *   webinar     -> MSG91_WA_WEBINAR_TEMPLATE, link as a "Join Now" button variable
 *   live / Zoom -> MSG91_WA_REMINDER_TEMPLATE, link inline in the message body
 *
 * The live-class path must stay exactly as it was — that is the point of having
 * a separate webinar template.
 */

const msg91Mock = vi.hoisted(() => ({
    sendMsg91WaTemplate: vi.fn(async () => ({ success: true, statusCode: 200, message: 'ok', data: null })),
}));
vi.mock('@/services/Msg91/sendMsg91Otp.service', () => msg91Mock);

vi.mock('@/utils/logger', () => ({
    default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock('@/config/configurations', () => ({
    env: {
        msg91WaReminderTemplate: 'class_remainder',
        msg91WaWebinarTemplate: 'webinar_remainder',
        msg91WaWebinarButtonBaseUrl: 'https://event.webinarjam.com/k50r1k/register',
    },
}));

import SendWebinarReminderService, { webinarButtonSuffix } from '@/services/Whatsapp/sendWebinarReminder.service';
import SendReminderService from '@/services/Whatsapp/sendReminder.service';

const ZOOM_LINK = 'https://us02web.zoom.us/j/89012345678?pwd=SeCrEt';
// The three real schedules, one per day-pair.
const WEBINAR_LINKS = {
    monTue: 'https://event.webinarjam.com/k50r1k/register/6mnk54ag',
    wedThu: 'https://event.webinarjam.com/k50r1k/register/xwlq7psx',
    friSat: 'https://event.webinarjam.com/k50r1k/register/llopkrix',
};

describe('webinarButtonSuffix', () => {
    test('extracts the trailing segment of each real webinar URL', () => {
        expect(webinarButtonSuffix(WEBINAR_LINKS.monTue)).toBe('6mnk54ag');
        expect(webinarButtonSuffix(WEBINAR_LINKS.wedThu)).toBe('xwlq7psx');
        expect(webinarButtonSuffix(WEBINAR_LINKS.friSat)).toBe('llopkrix');
    });

    test('tolerates surrounding whitespace and a trailing slash on the base', () => {
        expect(webinarButtonSuffix(`  ${WEBINAR_LINKS.monTue}  `)).toBe('6mnk54ag');
        expect(webinarButtonSuffix('https://event.webinarjam.com/k50r1k/register//6mnk54ag')).toBe('6mnk54ag');
    });

    test('returns null for links outside the configured base', () => {
        expect(webinarButtonSuffix('https://zoom.us/j/123')).toBeNull();
        expect(webinarButtonSuffix('https://event.webinarjam.com/OTHER/register/6mnk54ag')).toBeNull();
        // Base itself, with nothing after it.
        expect(webinarButtonSuffix('https://event.webinarjam.com/k50r1k/register/')).toBeNull();
        expect(webinarButtonSuffix('')).toBeNull();
    });
});

describe('webinar reminder — "Join Now" button', () => {
    beforeEach(() => {
        msg91Mock.sendMsg91WaTemplate.mockClear();
    });

    test('uses the webinar template with only the trailing segment as the button value', async () => {
        await new SendWebinarReminderService('919876543210', WEBINAR_LINKS.wedThu).sendReminder();

        const [, template, options] = msg91Mock.sendMsg91WaTemplate.mock.calls[0] as any[];
        expect(template).toBe('webinar_remainder');
        expect(options).toEqual({ buttonValue: 'xwlq7psx' });
        expect(options.bodyValues).toBeUndefined();
    });

    test('never puts the full webinar URL in the payload', async () => {
        await new SendWebinarReminderService('919876543210', WEBINAR_LINKS.monTue).sendReminder();

        const payload = JSON.stringify(msg91Mock.sendMsg91WaTemplate.mock.calls[0]);
        expect(payload).not.toContain(WEBINAR_LINKS.monTue);
    });

    test('bulk send reaches every recipient', async () => {
        const result = await SendWebinarReminderService.sendBulkReminders(
            ['919876543210', '918888888888', '917777777777'],
            WEBINAR_LINKS.friSat
        );

        expect(result.success).toBe(true);
        expect(msg91Mock.sendMsg91WaTemplate).toHaveBeenCalledTimes(3);
        for (const call of msg91Mock.sendMsg91WaTemplate.mock.calls as any[]) {
            expect(call[1]).toBe('webinar_remainder');
            expect(call[2]).toEqual({ buttonValue: 'llopkrix' });
        }
    });

    test('an off-base link falls back to the live-class template instead of a broken button', async () => {
        const odd = 'https://some-other-platform.example.com/live/abc';

        const result = await SendWebinarReminderService.sendBulkReminders(['919876543210'], odd);

        expect(result.success).toBe(true);
        const [, template, options] = msg91Mock.sendMsg91WaTemplate.mock.calls[0] as any[];
        expect(template).toBe('class_remainder');
        expect(options).toEqual({ bodyValues: [odd] });
    });
});

describe('live-class reminder — unchanged', () => {
    beforeEach(() => {
        msg91Mock.sendMsg91WaTemplate.mockClear();
    });

    test('still sends the Zoom link inline in the body of the original template', async () => {
        await new SendReminderService('919876543210', ZOOM_LINK).sendReminder();

        const [, template, options] = msg91Mock.sendMsg91WaTemplate.mock.calls[0] as any[];
        expect(template).toBe('class_remainder');
        expect(options).toEqual({ bodyValues: [ZOOM_LINK] });
    });

    test('bulk Zoom send is untouched', async () => {
        await SendReminderService.sendBulkReminders(['919876543210', '918888888888'], ZOOM_LINK);

        expect(msg91Mock.sendMsg91WaTemplate).toHaveBeenCalledTimes(2);
        for (const call of msg91Mock.sendMsg91WaTemplate.mock.calls as any[]) {
            expect(call[1]).toBe('class_remainder');
            expect(call[2]).toEqual({ bodyValues: [ZOOM_LINK] });
        }
    });
});
