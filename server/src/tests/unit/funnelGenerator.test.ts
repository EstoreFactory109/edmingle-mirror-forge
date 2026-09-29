import { describe, test, expect } from 'vitest';
import {
    resolveRecurringPaise,
    to12h,
    durationMinutes,
    deriveBatchOptions,
    deriveWeekOneRows,
    deriveModulesAndBands,
    youtubeEmbedId,
    deriveMandateMaxPaise,
    mandateMaxNeedsAttention,
    buildQuizQuestions,
} from '@/services/Funnel/funnelGenerator.service';
import { SEED_BANDS, SEED_MODULES, SEED_WEEK_ONE_ROWS } from '@/services/Funnel/funnelSeed';

describe('resolveRecurringPaise', () => {
    const monthly = { _id: 'p_month', duration: 1, durationType: 'monthly', amount: 899 };
    const annual = { _id: 'p_year', duration: 12, durationType: 'monthly', amount: 9999 };

    test('a funnel override always wins', () => {
        const r = resolveRecurringPaise({ price: [monthly] }, 49900);
        expect(r).toEqual({ ok: true, paise: 49900, source: 'funnel_override', priceId: null });
    });

    test('an explicit recurring_price_id on the course beats inference', () => {
        const r = resolveRecurringPaise({ price: [monthly, annual], recurring_price_id: 'p_year' });
        expect(r).toMatchObject({ ok: true, paise: 999900, source: 'course_recurring_price_id' });
    });

    test('falls back to a single unambiguous 1-month tier', () => {
        const r = resolveRecurringPaise({ price: [annual, monthly] });
        expect(r).toMatchObject({ ok: true, paise: 89900, source: 'course_monthly_tier', priceId: 'p_month' });
    });

    test('rupees are converted to whole paise', () => {
        const r = resolveRecurringPaise({ price: [{ _id: 'x', duration: 1, durationType: 'monthly', amount: 1000 }] });
        expect(r).toMatchObject({ ok: true, paise: 100000 });
    });

    test('REFUSES when there is no monthly tier rather than deriving one', () => {
        // The failure mode this guards: dividing a 12-month price by 12 and
        // charging a number nobody approved, which would also contradict the
        // price printed on the funnel page itself.
        expect(resolveRecurringPaise({ price: [annual] })).toEqual({ ok: false, code: 'NO_MONTHLY_PRICE' });
        expect(resolveRecurringPaise({ price: [] })).toEqual({ ok: false, code: 'NO_MONTHLY_PRICE' });
        expect(resolveRecurringPaise({})).toEqual({ ok: false, code: 'NO_MONTHLY_PRICE' });
    });

    test('REFUSES when two tiers both claim to be the monthly price', () => {
        const r = resolveRecurringPaise({
            price: [monthly, { _id: 'p2', duration: 1, durationType: 'monthly', amount: 799 }],
        });
        expect(r).toEqual({ ok: false, code: 'AMBIGUOUS_MONTHLY_PRICE' });
    });

    test('never uses price[0] — tier order must not change the charge', () => {
        // Reordering tiers in the admin pricing UI must not alter what a live
        // funnel bills. Same tiers, opposite order, same resolved amount.
        const a = resolveRecurringPaise({ price: [annual, monthly] });
        const b = resolveRecurringPaise({ price: [monthly, annual] });
        expect(a).toEqual(b);
        expect(a).toMatchObject({ paise: 89900 });
    });

    test('ignores a zero-amount or non-monthly tier', () => {
        expect(resolveRecurringPaise({ price: [{ _id: 'z', duration: 1, durationType: 'monthly', amount: 0 }] }))
            .toEqual({ ok: false, code: 'NO_MONTHLY_PRICE' });
        expect(resolveRecurringPaise({ price: [{ _id: 'w', duration: 1, durationType: 'weekly', amount: 300 }] }))
            .toEqual({ ok: false, code: 'NO_MONTHLY_PRICE' });
    });

    test('a stale recurring_price_id falls through to inference instead of failing', () => {
        const r = resolveRecurringPaise({ price: [monthly], recurring_price_id: 'deleted_tier' });
        expect(r).toMatchObject({ ok: true, paise: 89900, source: 'course_monthly_tier' });
    });
});

describe('to12h / durationMinutes', () => {
    test.each([
        ['06:30', '6:30 AM'],
        ['10:00', '10:00 AM'],
        ['18:00', '6:00 PM'],
        ['17:00', '5:00 PM'],
        ['00:15', '12:15 AM'],
        ['12:00', '12:00 PM'],
        ['23:59', '11:59 PM'],
    ])('to12h(%j) -> %j', (input, expected) => {
        expect(to12h(input)).toBe(expected);
    });

    test('reproduces the batch labels the original page hardcoded', () => {
        expect(['06:30', '10:00', '18:00'].map(to12h)).toEqual(['6:30 AM', '10:00 AM', '6:00 PM']);
    });

    test('durationMinutes handles normal, equal and reversed ranges', () => {
        expect(durationMinutes('06:30', '07:15')).toBe(45);
        expect(durationMinutes('10:00', '10:30')).toBe(30);
        expect(durationMinutes('06:30', '06:30')).toBeNull();
        expect(durationMinutes('07:00', '06:00')).toBeNull();
        expect(durationMinutes('bad', '07:00')).toBeNull();
    });
});

describe('deriveBatchOptions', () => {
    const batch = (id: string, times: string[]) => ({
        _id: id,
        schedule: times.map((t, i) => ({ day_of_week: i + 1, start_time: t, end_time: '23:00' })),
    });

    test('collects distinct start times, sorted, keeping the first batch per time', () => {
        const { options, isPlaceholder } = deriveBatchOptions([
            batch('b2', ['18:00']),
            batch('b1', ['06:30', '18:00']),
        ]);
        expect(isPlaceholder).toBe(false);
        expect(options.map((o) => o.start_time)).toEqual(['06:30', '18:00']);
        expect(options.map((o) => o.label)).toEqual(['6:30 AM', '6:00 PM']);
        // 18:00 was first seen on b2, so that is the batch a picker maps to.
        expect(options.find((o) => o.start_time === '18:00')?.batch_id).toBe('b2');
    });

    /**
     * Regression: this used to keep only the first four by clock time. On a real
     * course running 1:30 AM to 11:30 PM that offered three overnight slots and
     * hid every daytime and evening class, so a visitor who wanted 6 PM saw no
     * option at all and had no way to know one existed.
     */
    test('offers every distinct slot, including evenings, not just the earliest few', () => {
        const times = ['01:30', '03:30', '05:30', '07:30', '09:30', '11:30',
            '13:30', '15:30', '17:30', '19:30', '21:30', '23:30'];
        const { options } = deriveBatchOptions(times.map((t, i) => batch(`b${i}`, [t])));

        expect(options).toHaveLength(12);
        expect(options.map((o) => o.start_time)).toEqual(times);
        expect(options.map((o) => o.label)).toContain('7:30 PM');
        // Every option must carry a real batch, or the picker cannot enroll.
        expect(options.every((o) => o.batch_id)).toBe(true);
    });

    test('falls back to seeded placeholder times and flags them', () => {
        for (const input of [[], [{ _id: 'b', schedule: [] }]]) {
            const { options, isPlaceholder } = deriveBatchOptions(input);
            expect(isPlaceholder).toBe(true);
            expect(options.map((o) => o.label)).toEqual(['6:30 AM', '10:00 AM', '6:00 PM']);
            // Placeholders map to no real batch, so nothing can be auto-joined.
            expect(options.every((o) => o.batch_id === null)).toBe(true);
        }
    });

    test('skips malformed times rather than emitting an invalid option', () => {
        const { options } = deriveBatchOptions([
            { _id: 'b', schedule: [{ day_of_week: 1, start_time: '6:30 AM' }, { day_of_week: 2, start_time: '07:00' }] },
        ]);
        expect(options.map((o) => o.start_time)).toEqual(['07:00']);
    });
});

describe('deriveWeekOneRows', () => {
    test('uses the batch with the most schedule rows', () => {
        const rows = deriveWeekOneRows(
            [
                { _id: 'thin', schedule: [{ day_of_week: 1, start_time: '06:30', end_time: '07:15' }] },
                {
                    _id: 'rich',
                    schedule: [
                        { day_of_week: 1, start_time: '06:30', end_time: '07:15' },
                        { day_of_week: 3, start_time: '06:30', end_time: '07:15' },
                    ],
                },
            ],
            [],
            '06:30'
        );
        expect(rows.map((r) => r.day_of_week)).toEqual([1, 3]);
    });

    test('a slot at the funnel batch time follows the pick; another time stays pinned', () => {
        // This is how a fixed weekend Q&A expresses itself as data instead of a
        // special case in the renderer.
        const rows = deriveWeekOneRows(
            [{
                _id: 'b',
                schedule: [
                    { day_of_week: 1, start_time: '06:30', end_time: '07:15' },
                    { day_of_week: 6, start_time: '17:00', end_time: '17:45' },
                ],
            }],
            [],
            '06:30'
        );
        expect(rows[0].fixed_start_time).toBeNull();
        expect(rows[1].fixed_start_time).toBe('17:00');
        expect(rows[0].duration_minutes).toBe(45);
    });

    test('curriculum titles are used in order, and drop the seeded substitution', () => {
        const rows = deriveWeekOneRows(
            [{ _id: 'b', schedule: [{ day_of_week: 1, start_time: '06:30', end_time: '07:15' }] }],
            ['Custom Session A'],
            '06:30'
        );
        expect(rows[0].session_title).toBe('Custom Session A');
        // A course-derived title must not inherit an unrelated restricted swap.
        expect(rows[0].restricted_title).toBe('');
    });

    test('falls back to the seeded seven rows when there is no schedule', () => {
        const rows = deriveWeekOneRows([], [], null);
        expect(rows).toHaveLength(7);
        expect(rows).toEqual(SEED_WEEK_ONE_ROWS);
        expect(rows.find((r) => r.day_of_week === 0)?.mode).toBe('none');
    });
});

describe('deriveModulesAndBands', () => {
    test('falls back to the seeded pool when there is no curriculum', () => {
        const { modules, bands, incomplete } = deriveModulesAndBands([]);
        expect(modules).toEqual(SEED_MODULES);
        expect(bands).toEqual(SEED_BANDS);
        expect(incomplete).toBe(false);
    });

    test('derives modules in order, dedupes by title, and assigns stable ids', () => {
        const { modules } = deriveModulesAndBands([
            { _id: 'm1', title: 'Prenatal Yoga' },
            { _id: 'm2', title: 'prenatal yoga' },
            { _id: 'm3', title: 'Meditation' },
        ]);
        expect(modules.map((m) => m.title)).toEqual(['Prenatal Yoga', 'Meditation']);
        expect(modules.map((m) => m.id)).toEqual(['prenatal-yoga', 'meditation']);
        expect(modules[0].source_material_id).toBe('m1');
    });

    test('every band module_id resolves to a real module', () => {
        const { modules, bands } = deriveModulesAndBands(
            Array.from({ length: 12 }, (_, i) => ({ _id: `m${i}`, title: `Module ${i}` }))
        );
        const ids = new Set(modules.map((m) => m.id));
        for (const band of bands) {
            expect(band.module_ids.length).toBe(3);
            for (const id of band.module_ids) expect(ids.has(id)).toBe(true);
        }
    });

    test('repeat-fills and flags when the curriculum is too small for the bands', () => {
        const { modules, bands, incomplete } = deriveModulesAndBands([
            { _id: 'm1', title: 'Only One' },
        ]);
        expect(modules).toHaveLength(1);
        expect(incomplete).toBe(true);
        // A half-empty module strip on a money page reads as broken, so slots are
        // filled from the pool and the funnel is flagged instead.
        for (const band of bands) expect(band.module_ids).toEqual(['only-one', 'only-one', 'only-one']);
    });

    test('deduped ids never collide even for titles that slugify the same', () => {
        const { modules } = deriveModulesAndBands([
            { _id: 'a', title: 'Yoga: Routine 1' },
            { _id: 'b', title: 'Yoga - Routine 1!' },
        ]);
        expect(modules).toHaveLength(2);
        expect(new Set(modules.map((m) => m.id)).size).toBe(2);
    });
});

describe('youtubeEmbedId', () => {
    test.each([
        ['https://www.youtube.com/watch?v=G23bsrNRxR4', 'G23bsrNRxR4'],
        ['https://youtu.be/G23bsrNRxR4', 'G23bsrNRxR4'],
        ['https://www.youtube.com/embed/G23bsrNRxR4?autoplay=1', 'G23bsrNRxR4'],
        ['https://www.youtube.com/shorts/G23bsrNRxR4', 'G23bsrNRxR4'],
        ['https://www.youtube.com/watch?list=PL123&v=G23bsrNRxR4', 'G23bsrNRxR4'],
    ])('%s -> %s', (url, id) => {
        expect(youtubeEmbedId(url)).toBe(id);
    });

    test('returns empty for anything unrecognised so the video block hides', () => {
        for (const bad of ['', 'https://vimeo.com/12345', 'not a url', 'https://youtube.com/watch?v=short']) {
            expect(youtubeEmbedId(bad)).toBe('');
        }
    });
});

describe('deriveMandateMaxPaise', () => {
    test('never returns a ceiling below the amount we intend to debit', () => {
        // A ceiling under the charge is unfulfillable: the first recurring debit
        // would simply be declined.
        for (const recurring of [9900, 89900, 100000, 250000, 999900]) {
            expect(deriveMandateMaxPaise(recurring, 150000)).toBeGreaterThanOrEqual(recurring);
        }
    });

    test('the configured ceiling governs whenever it covers the charge', () => {
        // It has to: there is no per-subscription max_amount in the Subscriptions
        // API, so this number must match the account-level Razorpay setting that
        // the customer's UPI app will actually show. Inflating it would make the
        // consent copy disagree with the mandate.
        expect(deriveMandateMaxPaise(9900, 150000)).toBe(150000);
        expect(deriveMandateMaxPaise(89900, 150000)).toBe(150000);
        expect(deriveMandateMaxPaise(100000, 150000)).toBe(150000);
        expect(deriveMandateMaxPaise(150000, 150000)).toBe(150000);
    });

    test('only overrides when the configured ceiling is below the charge', () => {
        expect(deriveMandateMaxPaise(250000, 150000)).toBe(300000);
        expect(deriveMandateMaxPaise(300000, 150000)).toBe(300000);
        expect(deriveMandateMaxPaise(999900, 150000)).toBe(1000000);
    });

    test('flags the case where the account cap needs raising', () => {
        expect(mandateMaxNeedsAttention(89900, 150000)).toBe(false);
        expect(mandateMaxNeedsAttention(250000, 150000)).toBe(true);
    });
});

describe('buildQuizQuestions', () => {
    test('keeps the required profile and contact boundaries around custom questions', () => {
        const questions = buildQuizQuestions([
            {
                id: 'goal',
                title: 'What would you like help with?',
                subtitle: 'Choose one focus for your plan.',
                options: [
                    { id: 'sleep', label: 'Better sleep' },
                    { id: 'mobility', label: 'More mobility' },
                ],
            },
        ]);

        expect(questions.map((question) => question.id)).toEqual(['week', 'goal', 'contact']);
        expect(questions[1]).toMatchObject({
            kind: 'choice',
            title: 'What would you like help with?',
            options: [
                { id: 'sleep', label: 'Better sleep' },
                { id: 'mobility', label: 'More mobility' },
            ],
        });
    });

    test('falls back to the standard quiz when no custom questions are provided', () => {
        expect(buildQuizQuestions()).toHaveLength(6);
        expect(buildQuizQuestions(null)).toHaveLength(6);
    });
});
