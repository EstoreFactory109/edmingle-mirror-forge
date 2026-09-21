import RazorpaySubscription from "@/models/Payments/subscription.model";

/**
 * The mandate on which a student already bought the trial week for a course,
 * if there is one.
 *
 * The trial week (the ₹99 first period) is sold ONCE per student per course.
 * Someone who paid it, cancelled the mandate, and later comes back — through a
 * win-back link or on her own — already owns that week; the funnel copy says so
 * outright ("the ₹99 buys the week outright and is not refunded"). Charging it
 * again would be taking money for something already delivered, and in practice
 * she is usually still INSIDE the week she paid for.
 *
 * `authenticated_at` plus a non-zero upfront is the signal. Authentication of a
 * mandate carrying an addon is Razorpay confirming it collected that addon, and
 * neither field is ever cleared — so this survives the cancellation, which
 * `state` does not.
 *
 * Deliberately NOT cross-checked against the Payment ledger: a missing ledger
 * row (a webhook we never received) would make this return null and charge her
 * a second time, the one outcome worth engineering against. The subscription
 * row alone fails in the safe direction.
 *
 * Lives here, apart from both callers, because the checkout and the funnel page
 * MUST agree. If the page decided this separately it could show ₹0 due today
 * while checkout charged ₹99, or the reverse — and a price that changes between
 * the page and the payment sheet is the worst version of this bug.
 *
 * Earliest-first, so `start_at` is the ORIGINAL first-debit date rather than one
 * from a later attempt.
 */
export async function findPaidTrialWeek(studentId: any, courseId: any) {
    if (!studentId || !courseId) return null;
    return RazorpaySubscription.findOne({
        student_id: studentId,
        course_id: courseId,
        authenticated_at: { $ne: null },
        upfront_amount_paise: { $gt: 0 }
    })
        .select('start_at authenticated_at')
        .sort({ authenticated_at: 1 })
        .lean();
}

/** Convenience for callers that only need the yes/no. */
export async function hasPaidTrialWeek(studentId: any, courseId: any): Promise<boolean> {
    return Boolean(await findPaidTrialWeek(studentId, courseId));
}

/**
 * When the first debit of a REACTIVATED mandate lands.
 *
 * She is not buying another week, so starting a fresh first period would hand
 * her a second one free. The debit instead lands where it was originally
 * scheduled — which, while she is still inside her paid week, means her billing
 * simply resumes on the day the original disclosure already promised.
 *
 * Floored at a minimum lead time because that date may be in the past (she came
 * back after the week lapsed), and because UPI Autopay requires a pre-debit
 * notification before a charge: a start date minutes away is rejected or
 * silently fails to debit.
 *
 * Shared so the date shown on the plan page is the same one the mandate is
 * actually created with.
 */
export function reactivationFirstDebitAt(
    priorFirstDebitAt: Date | null | undefined,
    minLeadDays: number,
    now: Date = new Date()
): Date {
    const floor = now.getTime() + minLeadDays * 24 * 60 * 60 * 1000;
    return new Date(Math.max(priorFirstDebitAt ? new Date(priorFirstDebitAt).getTime() : 0, floor));
}

export default findPaidTrialWeek;
