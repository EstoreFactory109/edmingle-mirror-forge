import { describe, test, expect, afterEach, vi } from 'vitest';
import crypto from 'crypto';
import axios from 'axios';
import { env } from '@/config/configurations';
import {
    buildMetaEvents, checkMetaCapiAccess, clientIpFrom, DEMO_CONTENT_NAME, sha256,
} from '@/services/Tracking/metaCapi.service';

const hash = (v: string) => crypto.createHash('sha256').update(v).digest('hex');

describe('buildMetaEvents', () => {
    const base = {
        eventId: 'sub_ABC', phone: '91 98765-43210', externalId: 'cust_1', value: 99,
        funnelSlug: 'p101-demo', clientIp: '203.0.113.7', userAgent: 'UA', fbp: 'fb.1.1.2', fbc: 'fb.1.3.X',
        eventTime: new Date('2026-11-04T10:00:00Z'),
    };

    test('the ₹99 goes out as Purchase and its neutral twin, under one event id', () => {
        const events = buildMetaEvents({ kind: 'demo_paid', ...base });
        expect(events.map((e) => e.event_name)).toEqual(['Purchase', 'p101_step2']);
        expect(new Set(events.map((e) => e.event_id))).toEqual(new Set(['sub_ABC']));
    });

    test('sign-up is Lead + p101_signup, first month is p101_step3 only', () => {
        expect(buildMetaEvents({ kind: 'signup', ...base }).map((e) => e.event_name)).toEqual(['Lead', 'p101_signup']);
        expect(buildMetaEvents({ kind: 'first_month_paid', ...base }).map((e) => e.event_name)).toEqual(['p101_step3']);
    });

    test('the phone and external id are SHA-256 hashed, never sent raw', () => {
        const [event] = buildMetaEvents({ kind: 'demo_paid', ...base }) as any[];
        expect(event.user_data.ph).toEqual([hash('919876543210')]);
        expect(event.user_data.external_id).toEqual([hash('cust_1')]);
        expect(JSON.stringify(event)).not.toContain('9876543210');
    });

    test('the source URL is the funnel path with no query string', () => {
        const [event] = buildMetaEvents({ kind: 'signup', ...base }) as any[];
        expect(event.event_source_url).toMatch(/\/f\/p101-demo$/);
        expect(event.event_source_url).not.toContain('?');
    });

    test('carries value, currency, time and the browser ids', () => {
        const [event] = buildMetaEvents({ kind: 'demo_paid', ...base }) as any[];
        expect(event).toMatchObject({
            action_source: 'website',
            event_time: Math.floor(base.eventTime.getTime() / 1000),
            custom_data: { value: 99, currency: 'INR' },
            user_data: { client_ip_address: '203.0.113.7', client_user_agent: 'UA', fbp: 'fb.1.1.2', fbc: 'fb.1.3.X' },
        });
    });

    test('missing matching data is left out rather than sent empty', () => {
        const [event] = buildMetaEvents({ kind: 'signup', eventId: 'lead_1' }) as any[];
        expect(event.user_data).toEqual({});
    });
});

describe('clientIpFrom', () => {
    test('the first X-Forwarded-For hop is the visitor', () => {
        expect(clientIpFrom({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }, '10.0.0.1')).toBe('203.0.113.7');
    });
    test('falls back to X-Real-IP, then the socket address, unwrapping IPv4-mapped IPv6', () => {
        expect(clientIpFrom({ 'x-real-ip': '198.51.100.2' }, '10.0.0.1')).toBe('198.51.100.2');
        expect(clientIpFrom({}, '::ffff:192.0.2.9')).toBe('192.0.2.9');
        expect(clientIpFrom({}, null)).toBeNull();
    });
});

test('sha256 normalises case and whitespace', () => {
    expect(sha256(' CUST_1 ')).toBe(hash('cust_1'));
});

describe('content_name on the ₹99', () => {
    test('demo_paid carries the same content_name the browser pixel sends', () => {
        for (const event of buildMetaEvents({ kind: 'demo_paid', eventId: 'sub_X', value: 99 }) as any[]) {
            expect(event.custom_data.content_name).toBe(DEMO_CONTENT_NAME);
        }
        expect(DEMO_CONTENT_NAME).toBe('Prenatal Onwards 99 Demo');
    });

    test('other conversions do not', () => {
        const [lead] = buildMetaEvents({ kind: 'signup', eventId: 'lead_1' }) as any[];
        expect(lead.custom_data.content_name).toBeUndefined();
    });
});

describe('checkMetaCapiAccess', () => {
    const original = { token: env.metaCapiAccessToken, code: env.metaCapiTestEventCode };

    afterEach(() => {
        (env as any).metaCapiAccessToken = original.token;
        (env as any).metaCapiTestEventCode = original.code;
        vi.restoreAllMocks();
    });

    test('no token: reports not_configured without calling Meta', async () => {
        (env as any).metaCapiAccessToken = undefined;
        const get = vi.spyOn(axios, 'get');
        expect(await checkMetaCapiAccess()).toBe('not_configured');
        expect(get).not.toHaveBeenCalled();
    });

    test('a token that can read the pixel is ok', async () => {
        (env as any).metaCapiAccessToken = 'tok';
        vi.spyOn(axios, 'get').mockResolvedValue({ status: 200, data: { id: '1257723954101468', name: 'P101' } } as any);
        expect(await checkMetaCapiAccess()).toBe('ok');
    });

    test('a token that cannot READ the pixel is no_access (a send-only CAPI token looks like this too)', async () => {
        (env as any).metaCapiAccessToken = 'tok';
        vi.spyOn(axios, 'get').mockResolvedValue({
            status: 400, data: { error: { message: '(#100) Missing Permission', code: 100 } },
        } as any);
        expect(await checkMetaCapiAccess()).toBe('no_access');
    });

    test('a network error is unreachable, never thrown', async () => {
        (env as any).metaCapiAccessToken = 'tok';
        vi.spyOn(axios, 'get').mockRejectedValue(new Error('ETIMEDOUT'));
        expect(await checkMetaCapiAccess()).toBe('unreachable');
    });
});
