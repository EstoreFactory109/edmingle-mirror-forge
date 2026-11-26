import { describe, test, expect } from 'vitest';
import {
    ATTRIBUTION_KEY,
    LEGACY_GCLID_KEY,
    captureAttribution,
    gclidFromCookie,
    readStoredAttribution,
    resolveGclid,
    type KeyValueStore,
} from '../lib/landingAttribution';

const memoryStore = (seed: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } => {
    const data = { ...seed };
    return {
        data,
        getItem: (k) => (k in data ? data[k] : null),
        setItem: (k, v) => { data[k] = v; },
    };
};

describe('captureAttribution', () => {
    test('saves click ids and UTMs from the landing URL', () => {
        const store = memoryStore();
        const out = captureAttribution('?gclid=G1&fbclid=F1&utm_source=ig&utm_medium=paid&utm_campaign=p101&other=x', store);

        expect(out).toEqual({ gclid: 'G1', fbclid: 'F1', utm_source: 'ig', utm_medium: 'paid', utm_campaign: 'p101' });
        expect(readStoredAttribution(store)).toEqual(out);
        // The old reader's key stays in step.
        expect(store.data[LEGACY_GCLID_KEY]).toBe('G1');
    });

    test('a later page with no params does not erase the ad click', () => {
        const store = memoryStore();
        captureAttribution('?gclid=G1&utm_source=ig', store);
        captureAttribution('', store);
        captureAttribution('?d=offer123', store);

        expect(readStoredAttribution(store)).toEqual({ gclid: 'G1', utm_source: 'ig' });
    });

    test('a newer non-empty value replaces an older one, field by field', () => {
        const store = memoryStore();
        captureAttribution('?gclid=OLD&utm_source=ig', store);
        captureAttribution('?gclid=NEW&utm_source=', store);

        expect(readStoredAttribution(store)).toEqual({ gclid: 'NEW', utm_source: 'ig' });
    });

    test('iOS click ids (gbraid/wbraid) are kept too', () => {
        const store = memoryStore();
        expect(captureAttribution('?gbraid=GB&wbraid=WB', store)).toEqual({ gbraid: 'GB', wbraid: 'WB' });
    });

    test('visitors captured before this change keep their gclid', () => {
        const store = memoryStore({ [LEGACY_GCLID_KEY]: 'LEGACY' });
        expect(readStoredAttribution(store)).toEqual({ gclid: 'LEGACY' });
    });

    test('no storage, or corrupt storage, never throws', () => {
        expect(captureAttribution('?gclid=G1', null)).toEqual({ gclid: 'G1' });
        expect(readStoredAttribution(memoryStore({ [ATTRIBUTION_KEY]: '{not json' }))).toEqual({});
        const throwing: KeyValueStore = {
            getItem: () => null,
            setItem: () => { throw new Error('QuotaExceeded'); },
        };
        expect(captureAttribution('?gclid=G1', throwing)).toEqual({ gclid: 'G1' });
    });
});

describe('gclid from the shared _gcl_aw cookie', () => {
    test('parses GCL.<ts>.<gclid>', () => {
        expect(gclidFromCookie('a=1; _gcl_aw=GCL.1732600000.CjwKCAiA_abc-123; b=2')).toBe('CjwKCAiA_abc-123');
        expect(gclidFromCookie('_gcl_aw=GCL.1732600000.XYZ')).toBe('XYZ');
    });

    test('anything else is empty', () => {
        expect(gclidFromCookie('')).toBe('');
        expect(gclidFromCookie('_gcl_au=1.1.123.456')).toBe('');
        expect(gclidFromCookie('_gcl_aw=garbage')).toBe('');
    });

    test('a gclid from a landing URL wins over the cookie', () => {
        expect(resolveGclid({ gclid: 'URL' }, '_gcl_aw=GCL.1.COOKIE')).toBe('URL');
        expect(resolveGclid({}, '_gcl_aw=GCL.1.COOKIE')).toBe('COOKIE');
        expect(resolveGclid({}, '')).toBe('');
    });
});
