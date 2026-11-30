import { describe, it, expect } from 'vitest';
import {
    SEED_FAQ,
    SEED_OFFER_COPY,
    SEED_WEEKLY_PRICE_FAQ,
    isSameAmountWeekly,
    weeklyOfferCopy
} from '@/services/Funnel/funnelSeed';

/**
 * "₹99 today, ₹99 every week" must never read as a one-off trial. Only the
 * price lines change for that shape; every other line, and every other
 * funnel, keeps the standard wording.
 */

describe('isSameAmountWeekly', () => {
    it('is true only for a weekly plan whose first charge equals the weekly charge', () => {
        expect(isSameAmountWeekly('weekly', 9900, 9900)).toBe(true);
        expect(isSameAmountWeekly('weekly', 9900, 19900)).toBe(false);
        expect(isSameAmountWeekly('monthly', 9900, 9900)).toBe(false);
        expect(isSameAmountWeekly(undefined, 9900, 9900)).toBe(false);
        expect(isSameAmountWeekly('weekly', 0, 0)).toBe(false);
    });
});

describe('weekly price wording', () => {
    const copy = weeklyOfferCopy();

    it('says ₹ is charged every week in the headline text', () => {
        expect(copy.cta_primary).toBe('Start for {{first_amount}} a week');
        expect(copy.cta_sticky_title).toBe('{{first_amount}} a week');
        expect(copy.disclosure).toContain('every week');
        expect(copy.disclosure).toContain('until you cancel');
        expect(copy.order_rows[1].label).toBe('Then {{recurring_amount}} every week');
    });

    it('no longer calls the weekly price a "first week" price', () => {
        const priceLines = [copy.offer_label, copy.cta_primary, copy.cta_sticky_title, copy.order_rows[0].label];
        for (const line of priceLines) expect(line).not.toMatch(/first week/i);
    });

    it('leaves everything that is not price wording exactly as the seed has it', () => {
        expect(copy.includes).toEqual(SEED_OFFER_COPY.includes);
        expect(copy.consent_text).toBe(SEED_OFFER_COPY.consent_text);
        expect(copy.partner_bonus_text).toBe(SEED_OFFER_COPY.partner_bonus_text);
        expect(copy.order_rows[2]).toEqual(SEED_OFFER_COPY.order_rows[2]);
        expect(copy.mandate_facts.slice(1)).toEqual(SEED_OFFER_COPY.mandate_facts.slice(1));
        // The printed-guide mention is untouched.
        expect(copy.order_rows[1].sub).toContain('printed guide');
    });

    it('the standard (monthly) seed is not changed', () => {
        expect(SEED_OFFER_COPY.cta_primary).toBe('Start my week for {{first_amount}}');
        expect(SEED_OFFER_COPY.cta_sticky_title).toBe('{{first_amount}} for your first week');
    });

    it('has a FAQ that answers "is it only a trial?" and is not in the standard FAQ', () => {
        expect(SEED_WEEKLY_PRICE_FAQ.answer).toMatch(/^No\./);
        expect(SEED_WEEKLY_PRICE_FAQ.answer).toContain('every week');
        expect(SEED_FAQ.some((q) => q.id === SEED_WEEKLY_PRICE_FAQ.id)).toBe(false);
    });
});
