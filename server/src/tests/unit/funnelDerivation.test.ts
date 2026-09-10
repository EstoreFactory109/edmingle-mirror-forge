import { describe, test, expect } from 'vitest';
import {
    deriveFromWeek,
    seedMedicalConditions,
    splitName,
    buildPlaceholderEmail,
} from '@/repository/Users/funnelRegister.repository';
import { normalizeMobile } from '@/services/Msg91/sendMsg91Otp.service';

describe('deriveFromWeek', () => {
    test.each([
        [4, '1st'], [13, '1st'],
        [14, '2nd'], [27, '2nd'],
        [28, '3rd'], [42, '3rd'],
    ])('week %i is trimester %s', (week, trimester) => {
        expect(deriveFromWeek(week)).toMatchObject({ trimester, pregnancy_stage: 'Pregnant', current_pregnancy_week: week });
    });

    test('trimester is always present, because the schema requires it when pregnant', () => {
        // pregnancy_stage 'Pregnant' makes trimester required, so omitting it
        // would make the Profile.create() throw rather than register the user.
        for (let week = 1; week <= 45; week++) {
            const derived = deriveFromWeek(week) as Record<string, unknown>;
            expect(derived.trimester).toBeTruthy();
        }
    });

    test('due date is today plus the weeks remaining to 40', () => {
        const derived = deriveFromWeek(24) as { due_date: Date };
        const expectedDays = (40 - 24) * 7;
        const actualDays = Math.round((derived.due_date.getTime() - Date.now()) / 864e5);
        expect(actualDays).toBe(expectedDays);
    });

    test('past week 40 the due date is today, not in the past', () => {
        const derived = deriveFromWeek(42) as { due_date: Date };
        const days = Math.round((derived.due_date.getTime() - Date.now()) / 864e5);
        expect(days).toBe(0);
    });

    test('returns nothing for a missing or nonsensical week', () => {
        for (const bad of [undefined, 0, -5, 60, Number.NaN]) {
            expect(deriveFromWeek(bad as number)).toEqual({});
        }
    });

    /**
     * A real due date, typed by the visitor on the quiz's first question, is
     * authoritative: it is a fact, not a guess, unlike a self-reported week.
     */
    describe('with a real due date', () => {
        // Built from local Y/M/D directly, NOT via toISOString(): round-tripping
        // a local midnight through UTC can land on the wrong calendar day
        // depending on the runner's timezone, which would silently shift every
        // case below by a day.
        const isoDaysFromNow = (days: number) => {
            const d = new Date();
            d.setDate(d.getDate() + days);
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return `${y}-${m}-${day}`;
        };

        test('week is recomputed from the date, not trusted from the client', () => {
            // 84 days out = 12 weeks remaining = week 28, regardless of a stale
            // or tampered `week` argument.
            const derived = deriveFromWeek(4, isoDaysFromNow(84)) as { current_pregnancy_week: number };
            expect(derived.current_pregnancy_week).toBe(28);
        });

        test('the stored due_date is the date the visitor typed, not an estimate', () => {
            const dueDateStr = isoDaysFromNow(56);
            const derived = deriveFromWeek(undefined, dueDateStr) as { due_date: Date };
            // Local Y/M/D comparison, not toISOString(): the function stores
            // local midnight of the typed date, and formatting that through
            // toISOString() would round-trip it through UTC and could read back
            // a different calendar day depending on the runner's timezone —
            // exactly the bug this due-date feature exists to avoid.
            const d = derived.due_date;
            const readBack = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            expect(readBack).toBe(dueDateStr);
        });

        test('trimester follows the recomputed week', () => {
            expect(deriveFromWeek(undefined, isoDaysFromNow(196))).toMatchObject({ trimester: '1st' }); // ~week 12
            expect(deriveFromWeek(undefined, isoDaysFromNow(56))).toMatchObject({ trimester: '3rd' }); // ~week 32
        });

        test('an unparseable date falls back to the week estimate instead of failing closed', () => {
            const derived = deriveFromWeek(24, 'not-a-date') as { current_pregnancy_week: number };
            expect(derived.current_pregnancy_week).toBe(24);
        });

        test('is clamped to the funnel\'s supported range, same as the client', () => {
            expect(deriveFromWeek(undefined, isoDaysFromNow(500))).toMatchObject({ current_pregnancy_week: 4 });
            expect(deriveFromWeek(undefined, isoDaysFromNow(-500))).toMatchObject({ current_pregnancy_week: 42 });
        });
    });
});

describe('seedMedicalConditions', () => {
    test('records a doctor restriction in words a human can read', () => {
        expect(seedMedicalConditions('Yes, some restrictions').medical_conditions)
            .toContain('Doctor has restricted exercise');
        expect(seedMedicalConditions('some').medical_conditions)
            .toContain('Doctor has restricted exercise');
    });

    test('records uncertainty distinctly from a restriction', () => {
        expect(seedMedicalConditions('Not sure').medical_conditions).toContain('Unsure');
        expect(seedMedicalConditions('unsure').medical_conditions).toContain('Unsure');
    });

    test('writes nothing when there is no restriction', () => {
        expect(seedMedicalConditions('No restrictions')).toEqual({});
        expect(seedMedicalConditions('none')).toEqual({});
        expect(seedMedicalConditions(undefined)).toEqual({});
    });

    test('every seeded value names the quiz as its source', () => {
        // medical_conditions is read clinically, so anything written there must
        // say where it came from rather than looking like a doctor's note.
        for (const answer of ['Yes, some restrictions', 'Not sure']) {
            expect(seedMedicalConditions(answer).medical_conditions).toContain('from intake quiz');
        }
    });
});

describe('splitName', () => {
    test('splits a two-part name', () => {
        expect(splitName('Ananya Sharma')).toEqual({ first_name: 'Ananya', last_name: 'Sharma' });
    });

    test('a single name leaves last_name unset rather than blank', () => {
        // A blank string would fail the schema's minlength; absent is allowed for
        // funnel accounts.
        expect(splitName('Ananya')).toEqual({ first_name: 'Ananya' });
    });

    test('collapses extra whitespace and keeps multi-part surnames', () => {
        expect(splitName('  Ananya   Devi Sharma ')).toEqual({ first_name: 'Ananya', last_name: 'Devi Sharma' });
    });

    test('drops a one-character surname instead of failing validation', () => {
        expect(splitName('Ananya S')).toEqual({ first_name: 'Ananya' });
    });

    test('handles two-letter first names, which the old minlength rejected', () => {
        expect(splitName('Om Shah')).toEqual({ first_name: 'Om', last_name: 'Shah' });
    });
});

describe('buildPlaceholderEmail', () => {
    test('is on a reserved .invalid domain so mail can never reach a real inbox', () => {
        expect(buildPlaceholderEmail('919876543210')).toMatch(/\.invalid$/);
    });

    test('starts with the phone number, so support can find the account', () => {
        expect(buildPlaceholderEmail('919876543210')).toMatch(/^919876543210\./);
    });

    test('is NOT derivable from the phone number', () => {
        // Load-bearing: a predictable address would turn "knows her phone
        // number" into an account takeover via the password-reset endpoint.
        const a = buildPlaceholderEmail('919876543210');
        const b = buildPlaceholderEmail('919876543210');
        expect(a).not.toBe(b);
    });
});

describe('normalizeMobile', () => {
    test('adds the country code to a bare 10-digit number', () => {
        expect(normalizeMobile('9876543210')).toBe('919876543210');
    });

    test('leaves an already-prefixed number alone and strips punctuation', () => {
        expect(normalizeMobile('+91 98765 43210')).toBe('919876543210');
        expect(normalizeMobile('919876543210')).toBe('919876543210');
    });
});
