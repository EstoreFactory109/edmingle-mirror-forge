import { describe, test, expect, vi } from 'vitest';
import {
    extractYoutubeId,
    isYoutubeUrl,
    toEmbedUrl,
    isValidMaterialVideoUrl,
    isYoutubeVideoAvailable,
    auditVideoMaterials,
    type VideoAvailabilityCheck,
} from '@/utils/youtubeUtils';

// The two real videos from the incident:
//   GOOD = the actual curriculum video (works, embeddable)
//   BAD  = the dead link the material wrongly pointed at (404 on YouTube)
const GOOD_ID = 'VUVSvtl-_gk';
const BAD_ID = 'K1QICiHuy9s';

// Build a fake fetch that returns the given status for an oEmbed lookup of a
// specific video id, so availability checks are deterministic (no real network).
const fakeFetch = (statusById: Record<string, number>): typeof fetch =>
    (async (input: any) => {
        const urlStr = String(input);
        const id = Object.keys(statusById).find((k) => urlStr.includes(k));
        return { status: id ? statusById[id] : 404 } as Response;
    }) as unknown as typeof fetch;

describe('extractYoutubeId — handles every URL shape we store', () => {
    test.each([
        ['youtu.be short link', `https://youtu.be/${GOOD_ID}`, GOOD_ID],
        ['youtu.be with ?si tracking param', `https://youtu.be/${GOOD_ID}?si=x0wLwcKwYbs9I2yi`, GOOD_ID],
        ['standard watch link', `https://www.youtube.com/watch?v=${GOOD_ID}`, GOOD_ID],
        ['watch link, v not first param', `https://www.youtube.com/watch?feature=share&v=${GOOD_ID}`, GOOD_ID],
        ['embed link', `https://www.youtube.com/embed/${GOOD_ID}`, GOOD_ID],
        ['shorts link', `https://www.youtube.com/shorts/${GOOD_ID}`, GOOD_ID],
    ])('%s', (_label, url, expected) => {
        expect(extractYoutubeId(url)).toBe(expected);
    });

    test('returns null for non-YouTube / junk input', () => {
        expect(extractYoutubeId('https://example.com/video.mp4')).toBeNull();
        expect(extractYoutubeId('not a url')).toBeNull();
        expect(extractYoutubeId('')).toBeNull();
        expect(extractYoutubeId(null)).toBeNull();
    });
});

describe('toEmbedUrl / isYoutubeUrl', () => {
    test('builds a valid /embed/<id> url', () => {
        expect(toEmbedUrl(`https://youtu.be/${GOOD_ID}?si=abc`)).toBe(
            `https://www.youtube.com/embed/${GOOD_ID}`,
        );
    });
    test('isYoutubeUrl true/false', () => {
        expect(isYoutubeUrl(`https://youtu.be/${GOOD_ID}`)).toBe(true);
        expect(isYoutubeUrl('https://vimeo.com/12345')).toBe(false);
    });
});

describe('isValidMaterialVideoUrl — structural validation (no network)', () => {
    test('accepts a well-formed YouTube link', () => {
        expect(isValidMaterialVideoUrl(`https://youtu.be/${GOOD_ID}`)).toBe(true);
    });
    test('accepts non-YouTube http(s) urls (vimeo / direct mp4)', () => {
        expect(isValidMaterialVideoUrl('https://vimeo.com/12345')).toBe(true);
        expect(isValidMaterialVideoUrl('https://cdn.example.com/clip.mp4')).toBe(true);
    });
    test('rejects non-http and a YouTube host without an extractable id', () => {
        expect(isValidMaterialVideoUrl('ftp://example.com/x')).toBe(false);
        expect(isValidMaterialVideoUrl('youtube.com/watch')).toBe(false); // no http, no id
        expect(isValidMaterialVideoUrl('https://www.youtube.com/feed/subscriptions')).toBe(false);
        expect(isValidMaterialVideoUrl('')).toBe(false);
    });
});

describe('isYoutubeVideoAvailable — maps oEmbed status to availability', () => {
    test('200 => available', async () => {
        await expect(
            isYoutubeVideoAvailable(`https://youtu.be/${GOOD_ID}`, fakeFetch({ [GOOD_ID]: 200 })),
        ).resolves.toBe(true);
    });
    test('404 (deleted) => unavailable', async () => {
        await expect(
            isYoutubeVideoAvailable(`https://youtu.be/${BAD_ID}`, fakeFetch({ [BAD_ID]: 404 })),
        ).resolves.toBe(false);
    });
    test('401 (private / embedding disabled) => unavailable', async () => {
        await expect(
            isYoutubeVideoAvailable(`https://youtu.be/${BAD_ID}`, fakeFetch({ [BAD_ID]: 401 })),
        ).resolves.toBe(false);
    });
    test('429 rate-limit / 5xx => not flagged (inconclusive)', async () => {
        await expect(
            isYoutubeVideoAvailable(`https://youtu.be/${GOOD_ID}`, fakeFetch({ [GOOD_ID]: 429 })),
        ).resolves.toBe(true);
        await expect(
            isYoutubeVideoAvailable(`https://youtu.be/${GOOD_ID}`, fakeFetch({ [GOOD_ID]: 503 })),
        ).resolves.toBe(true);
    });
    test('network error => not flagged (treated as unverifiable)', async () => {
        const throwingFetch = (async () => {
            throw new Error('network down');
        }) as unknown as typeof fetch;
        await expect(
            isYoutubeVideoAvailable(`https://youtu.be/${GOOD_ID}`, throwingFetch),
        ).resolves.toBe(true);
    });
});

describe('auditVideoMaterials — regression for the curriculum dead-video incident', () => {
    // Availability stub: a video is "available" iff its URL contains the GOOD id.
    // (The default oEmbed checker and the browser checker are tested elsewhere /
    // exercised live — here we test the audit's own logic deterministically.)
    const stubAvailability = async (url: string) =>
        url.includes(GOOD_ID) ? { ok: true } : { ok: false, reason: 'youtube video unavailable' };

    test('flags exactly the material whose YouTube video is unavailable', async () => {
        const materials = [
            { _id: 'good1', type: 'video', title: 'Common Pregnancy Discomfort', url: `https://youtu.be/${GOOD_ID}` },
            // This is the exact bug we fixed: a material pointing at a dead video.
            { _id: 'bad1', type: 'video', title: 'Common Pregnancy Discomforts', url: `https://youtu.be/${BAD_ID}` },
            { _id: 'doc1', type: 'document', title: 'A PDF', url: 'https://example.com/a.pdf' }, // ignored: not a video
        ];

        const dead = await auditVideoMaterials(materials, stubAvailability);

        expect(dead).toHaveLength(1);
        expect(dead[0]).toMatchObject({ id: 'bad1', reason: 'youtube video unavailable' });
    });

    test('propagates a specific reason from the checker (e.g. embedding disabled)', async () => {
        const materials = [{ _id: 'x', type: 'video', url: `https://youtu.be/${BAD_ID}` }];
        const dead = await auditVideoMaterials(materials, async () => ({
            ok: false,
            reason: 'embedding disabled by owner (101/150)',
        }));
        expect(dead[0]).toMatchObject({ id: 'x', reason: 'embedding disabled by owner (101/150)' });
    });

    test('flags missing and malformed urls without calling the availability check', async () => {
        const neverCalled = vi.fn();
        const materials = [
            { _id: 'm1', type: 'video', title: 'no url' },
            { _id: 'm2', type: 'video', title: 'bad url', url: 'youtube.com/watch' },
        ];
        const dead = await auditVideoMaterials(materials, neverCalled as unknown as VideoAvailabilityCheck);
        expect(dead.map((d) => d.reason)).toEqual(['missing url', 'malformed url']);
        expect(neverCalled).not.toHaveBeenCalled();
    });

    test('returns empty when all videos are healthy', async () => {
        const materials = [
            { _id: 'a', type: 'video', url: `https://www.youtube.com/watch?v=${GOOD_ID}` },
            { _id: 'b', type: 'video', url: 'https://vimeo.com/12345' }, // non-YouTube: not availability-checked
        ];
        const dead = await auditVideoMaterials(materials, stubAvailability);
        expect(dead).toEqual([]);
    });
});
