/**
 * How many monthly debits a mandate should be authorised for.
 *
 * Razorpay subscriptions have no end date — `total_count` is the only lever,
 * and it is set per SUBSCRIPTION rather than per plan, so two customers on the
 * same ₹1000 plan can be billed for different lengths.
 *
 * Until now every mandate was authorised for a flat 120 cycles: ten years, for
 * a product whose own content arc ends at week 40. The funnel's bands run
 * phase_strength[1-28] -> phase_stamina[29-32] -> phase_pelvis[33-36] ->
 * phase_labour[37-40], so the course finishes at the due date while the payer
 * stayed on the hook for a decade. Sizing the mandate to her pregnancy is both
 * more honest and less alarming at the UPI approval screen, where the customer
 * is shown what she is agreeing to.
 *
 * When the count runs out Razorpay closes the subscription itself and fires
 * `subscription.completed`, which the repository already treats as "the mandate
 * ran its course", not "the customer left".
 *
 * Kept pure so the arithmetic — which decides how much money a real person is
 * committed to — can be tested without a database, a clock, or Razorpay.
 */

export interface MandateDurationInput {
    /** Her expected delivery date. Null for buyers we have no due date for. */
    dueDate: Date | null | undefined;
    /** When the FIRST monthly debit lands. Cycles are counted from here. */
    startAt: Date;
    /**
     * Months added past the due date before the mandate closes.
     *
     * A due date is an estimate and babies arrive within about two weeks either
     * side of it. Ending exactly on the estimate means a late baby hits a dead
     * subscription at the worst possible moment — and Razorpay cannot extend a
     * mandate, so recovering means a fresh authorisation. A month of slack
     * costs one cycle and avoids that entirely.
     */
    bufferMonths: number;
    /** Floor. Razorpay rejects total_count < 1. */
    minCycles: number;
    /** Used when there is no due date at all — the old flat behaviour. */
    fallbackCycles: number;
    /** Ceiling, mirroring the funnel schema's own max. */
    maxCycles?: number;
}

/** Whole months from `from` to `to`, fractional part discarded. */
function wholeMonthsBetween(from: Date, to: Date): number {
    let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
    // Not yet past the day-of-month, so that final month has not elapsed.
    if (to.getDate() < from.getDate()) months -= 1;
    return months;
}

export interface MandateDuration {
    totalCount: number;
    /** Why this number, for the audit log and for the diagnostic. */
    reason: 'due_date' | 'no_due_date' | 'floored_at_minimum' | 'weekly_fixed';
}

/**
 * Weekly mandates ("₹99 every week until cancelled") are a fixed length, not
 * sized to the pregnancy: Razorpay needs SOME count, and the product decision
 * is one long cap for everybody. The monthly path above is untouched.
 */
export function weeklyMandateDuration(cycles: number, maxCycles = 1200): MandateDuration {
    return { totalCount: clamp(Math.floor(cycles) || 1, 1, maxCycles), reason: 'weekly_fixed' };
}

export function mandateDurationFor(input: MandateDurationInput): MandateDuration {
    const { dueDate, startAt, bufferMonths, minCycles, fallbackCycles, maxCycles = 1200 } = input;

    if (!dueDate || Number.isNaN(new Date(dueDate).getTime())) {
        // A buyer who never went through the quiz has no due date. Leaving the
        // old flat count is safer than inventing one: it cannot cut anybody off
        // early, which is the failure that would cost a customer content she
        // paid for.
        return { totalCount: clamp(fallbackCycles, minCycles, maxCycles), reason: 'no_due_date' };
    }

    const end = new Date(dueDate);
    end.setMonth(end.getMonth() + bufferMonths);

    // +1 because the debit on start_at is itself a cycle: a mandate ending in
    // the same month it starts still owes one payment.
    const cycles = wholeMonthsBetween(startAt, end) + 1;

    if (cycles < minCycles) {
        // Her due date is already here or past. Razorpay will not accept a
        // count below 1, so this is the floor rather than a judgement that
        // one more month is the right thing to sell her — see the note in
        // configurations.ts about revisiting whether these buyers should be
        // offered the monthly plan at all.
        return { totalCount: minCycles, reason: 'floored_at_minimum' };
    }

    return { totalCount: clamp(cycles, minCycles, maxCycles), reason: 'due_date' };
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export default mandateDurationFor;
