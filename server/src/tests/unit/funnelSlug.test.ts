import { describe, test, expect } from 'vitest';
import { slugify, slugCandidates, mintShareToken, sourceFingerprint } from '@/services/Funnel/funnelSlug';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;   // must match funnel.model.ts

const take = (gen: Generator<string>, n: number) => {
    const out: string[] = [];
    for (const v of gen) {
        out.push(v);
        if (out.length === n) break;
    }
    return out;
};

describe('slugify', () => {
    test.each([
        ['Pregnancy 101 — Third Trimester', 'pregnancy-101-third-trimester'],
        ['  Leading and trailing  ', 'leading-and-trailing'],
        ['Prénatal Yoga', 'prenatal-yoga'],
        ['Multiple   spaces', 'multiple-spaces'],
        ['Symbols !@#$%^&*() here', 'symbols-here'],
        ['UPPER CASE', 'upper-case'],
        ['already-a-slug', 'already-a-slug'],
    ])('%j -> %j', (input, expected) => {
        expect(slugify(input)).toBe(expected);
    });

    test('folds diacritics rather than dropping the letters', () => {
        // The bug this guards: stripping combining marks without NFKD first
        // yields "prnatal" — a slug that no longer contains the word.
        expect(slugify('Prénatal')).toBe('prenatal');
        expect(slugify('Café Crème')).toBe('cafe-creme');
    });

    test('input that reduces to nothing still yields a usable slug', () => {
        for (const empty of ['', '   ', '!!!', '???', '中文课程']) {
            const s = slugify(empty);
            expect(s).toBe('funnel');
            expect(s).toMatch(SLUG_RE);
        }
    });

    test('reserved words are suffixed so a slug never shadows a route', () => {
        expect(slugify('admin')).toBe('admin-funnel');
        expect(slugify('Checkout')).toBe('checkout-funnel');
        expect(slugify('p101')).toBe('p101-funnel');
    });

    test('too-short input is padded to satisfy the model minLength of 3', () => {
        expect(slugify('a')).toBe('a-funnel');
        expect(slugify('Om')).toBe('om-funnel');
        expect(slugify('a').length).toBeGreaterThanOrEqual(3);
    });

    test('long titles are truncated without leaving a trailing hyphen', () => {
        // A naive slice lands mid-separator and produces "...word-", which the
        // model's match regex rejects — so the funnel would fail to save.
        const title = 'word '.repeat(40);
        const s = slugify(title);
        expect(s.length).toBeLessThanOrEqual(60);
        expect(s.endsWith('-')).toBe(false);
        expect(s).toMatch(SLUG_RE);
    });

    test('every output satisfies the model regex', () => {
        const inputs = [
            'Pregnancy 101', 'a', '', '!!!', 'Prénatal — Yoga & Meditation',
            'x'.repeat(200), '123', 'trailing---hyphens---', 'admin',
        ];
        for (const i of inputs) expect(slugify(i)).toMatch(SLUG_RE);
    });
});

describe('slugCandidates', () => {
    test('offers the plain slug first, then numbered variants', () => {
        expect(take(slugCandidates('Pregnancy 101'), 4)).toEqual([
            'pregnancy-101', 'pregnancy-101-2', 'pregnancy-101-3', 'pregnancy-101-4',
        ]);
    });

    test('never repeats a candidate within the numbered range', () => {
        const got = take(slugCandidates('Pregnancy 101'), 20);
        expect(new Set(got).size).toBe(got.length);
    });

    test('falls back to random suffixes once the numbered range is exhausted', () => {
        const got = take(slugCandidates('Pregnancy 101', 3), 8);
        // base + -2 + -3, then randoms
        expect(got.slice(0, 3)).toEqual(['pregnancy-101', 'pregnancy-101-2', 'pregnancy-101-3']);
        const randoms = got.slice(3);
        expect(randoms.length).toBe(5);
        expect(new Set(randoms).size).toBe(randoms.length);
    });

    test('candidates stay within maxLength and match the model regex even at the limit', () => {
        // The suffix must displace characters rather than extend past 60, or the
        // retry path mints slugs the model then refuses to store.
        for (const c of take(slugCandidates('x'.repeat(200), 3), 8)) {
            expect(c.length).toBeLessThanOrEqual(60);
            expect(c).toMatch(SLUG_RE);
        }
    });
});

describe('mintShareToken', () => {
    test('is URL-safe and non-trivially random', () => {
        const tokens = new Set(Array.from({ length: 500 }, () => mintShareToken()));
        expect(tokens.size).toBe(500);
        for (const t of tokens) expect(t).toMatch(/^[A-Za-z0-9_-]+$/);
    });
});

describe('sourceFingerprint', () => {
    test('is stable for equal input and differs for changed input', () => {
        const a = { price: 89900, batches: ['06:30'] };
        expect(sourceFingerprint(a)).toBe(sourceFingerprint({ price: 89900, batches: ['06:30'] }));
        expect(sourceFingerprint(a)).not.toBe(sourceFingerprint({ price: 99900, batches: ['06:30'] }));
    });

    test('handles null/undefined without throwing', () => {
        expect(sourceFingerprint(null)).toEqual(expect.any(String));
        expect(sourceFingerprint(undefined)).toBe(sourceFingerprint(null));
    });
});
