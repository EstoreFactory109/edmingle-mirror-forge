import { describe, test, expect } from 'vitest';
import {
    pathFor,
    parseFunnelPath,
    coldEntry,
    canEnterFromHistory,
    historyMode,
    type FunnelScreen,
    type HistoryContext,
} from '../lib/funnelRoutes';

const SCREENS: FunnelScreen[] = ['quiz', 'build', 'language', 'plan', 'checkout', 'paying', 'thanks', 'verify'];
const at = (screen: FunnelScreen, step = 0) => ({ screen, step });

describe('pathFor / parseFunnelPath', () => {
    test('the first question is the bare ad link', () => {
        expect(pathFor('quiz', 0)).toBe('');
        expect(parseFunnelPath('')).toEqual(at('quiz', 0));
        expect(parseFunnelPath(undefined)).toEqual(at('quiz', 0));
    });

    test('later questions are /q/n, one-based', () => {
        expect(pathFor('quiz', 1)).toBe('q/2');
        expect(parseFunnelPath('q/2')).toEqual(at('quiz', 1));
    });

    test('the plan keeps the path the WhatsApp button already links to', () => {
        expect(pathFor('plan')).toBe('plan');
    });

    test('every screen and quiz step round-trips', () => {
        for (const screen of SCREENS) {
            const steps = screen === 'quiz' ? [0, 1, 4, 9] : [0];
            for (const step of steps) {
                expect(parseFunnelPath(pathFor(screen, step))).toEqual(at(screen, step));
            }
        }
    });

    test('tolerates stray slashes', () => {
        expect(parseFunnelPath('/plan/')).toEqual(at('plan'));
    });

    test('junk is not a screen', () => {
        for (const junk of ['q/0', 'q/', 'q/abc', 'build', 'Plan', 'plan/extra', 'thanks/1', 'admin']) {
            expect(parseFunnelPath(junk)).toBeNull();
        }
    });

    test('no health words in any path', () => {
        for (const screen of SCREENS) {
            expect(pathFor(screen, 3)).not.toMatch(/pregnan|prenatal|baby|health/i);
        }
    });
});

describe('coldEntry', () => {
    const noPending = { hasPendingSubscription: false };
    const pending = { hasPendingSubscription: true };

    test('mid-quiz, build, language and unknown paths start the quiz over', () => {
        for (const parsed of [at('quiz', 3), at('build'), at('language'), null]) {
            expect(coldEntry(parsed, noPending)).toEqual(at('quiz', 0));
        }
    });

    test('plan and checkout open the plan', () => {
        expect(coldEntry(at('plan'), noPending)).toEqual(at('plan'));
        expect(coldEntry(at('checkout'), pending)).toEqual(at('plan'));
    });

    test('a payment screen resumes polling only with a mandate in flight', () => {
        for (const screen of ['paying', 'thanks', 'verify'] as const) {
            expect(coldEntry(at(screen), pending)).toEqual(at('paying'));
            expect(coldEntry(at(screen), noPending)).toEqual(at('plan'));
        }
    });

    test('after paying in this tab, every path opens the thank-you screens', () => {
        const paid = { hasPendingSubscription: false, paidThisSession: true };
        for (const screen of ['quiz', 'plan', 'checkout', 'paying', 'thanks'] as const) {
            expect(coldEntry(at(screen), paid)).toEqual(at('thanks'));
        }
        expect(coldEntry(null, paid)).toEqual(at('thanks'));
        expect(coldEntry(at('verify'), paid)).toEqual(at('verify'));
    });

    test('never lands on thanks or verify directly', () => {
        for (const screen of SCREENS) {
            for (const ctx of [pending, noPending]) {
                expect(['thanks', 'verify']).not.toContain(coldEntry(at(screen), ctx).screen);
            }
        }
    });
});

describe('canEnterFromHistory', () => {
    const fresh: HistoryContext = { registered: false, paid: false, payInFlight: false };
    const registered: HistoryContext = { ...fresh, registered: true };
    const paid: HistoryContext = { registered: true, paid: true, payInFlight: false };

    test('back through the quiz before registering', () => {
        expect(canEnterFromHistory('quiz', at('quiz', 1), fresh)).toBe(true);
    });

    test('no quiz once registered, so the contact step is never re-submitted', () => {
        expect(canEnterFromHistory('plan', at('quiz', 4), registered)).toBe(false);
    });

    test('plan <-> checkout while unpaid', () => {
        expect(canEnterFromHistory('checkout', at('plan'), registered)).toBe(true);
        expect(canEnterFromHistory('plan', at('checkout'), registered)).toBe(true);
        expect(canEnterFromHistory('plan', at('language'), registered)).toBe(true);
    });

    test('transient screens are never re-entered', () => {
        for (const ctx of [fresh, registered, paid]) {
            expect(canEnterFromHistory('plan', at('build'), ctx)).toBe(false);
            expect(canEnterFromHistory('thanks', at('paying'), ctx)).toBe(false);
        }
    });

    test('nothing before thanks once paid', () => {
        for (const screen of ['quiz', 'language', 'plan', 'checkout'] as const) {
            expect(canEnterFromHistory('thanks', at(screen), paid)).toBe(false);
        }
        expect(canEnterFromHistory('verify', at('thanks'), paid)).toBe(true);
        expect(canEnterFromHistory('thanks', at('verify'), paid)).toBe(true);
    });

    test('no thanks or verify before paying', () => {
        expect(canEnterFromHistory('checkout', at('thanks'), registered)).toBe(false);
        expect(canEnterFromHistory('checkout', at('verify'), registered)).toBe(false);
    });

    test('cannot leave the build animation, registration is in flight behind it', () => {
        expect(canEnterFromHistory('build', at('quiz', 4), fresh)).toBe(false);
    });

    test('cannot leave the paying screen while the UPI approval is pending', () => {
        const inFlight = { ...registered, payInFlight: true };
        expect(canEnterFromHistory('paying', at('checkout'), inFlight)).toBe(false);
        expect(canEnterFromHistory('paying', at('checkout'), registered)).toBe(true);
    });
});

describe('historyMode', () => {
    test('leaving a transient screen replaces its entry', () => {
        expect(historyMode('build')).toBe('replace');
        expect(historyMode('paying')).toBe('replace');
    });

    test('ordinary steps push', () => {
        for (const from of ['quiz', 'language', 'plan', 'checkout', 'thanks', 'verify', null] as const) {
            expect(historyMode(from)).toBe('push');
        }
    });
});
