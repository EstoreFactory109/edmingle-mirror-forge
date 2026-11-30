import { env } from "@/config/configurations";
import type { BillingInterval } from "@/services/Payments/billingInterval";
import {
    atIstClock,
    endOfIstDay,
    formatClock,
    formatIstDate,
    liveQaTimeOn,
    saturdayOnOrAfter
} from "./funnelSchedule";

/**
 * The ₹99 demo week's WhatsApps (Fix Pack sequence B). Pure: which message is
 * due when, and what it says. The cron in funnelDemoWeekAutomation sends them.
 *
 *   B1  right after payment            welcome + this Saturday's live time
 *   B4  Friday, 6 PM                   "Rita is live tomorrow at …"
 *   B5  Saturday, 1 hour before live   "Rita goes live in 1 hour"
 *   B7  day 5, 6 PM                    "how is the week going? reply 1/2/3"
 *   B8  day 6, 11 AM                   "your plan starts on … at ₹… a month"
 *
 * Day 1 is the IST day she paid. B2 (the daily class link), B3 (the Q&A video
 * library, funnelBonus) and B6 (partner yoga) are sent by their own
 * automations. Every buyer's 7 days contain one Friday and one Saturday, so B4
 * and B5 fall on those calendar days whatever day she joined — unless that
 * moment was already behind her when she paid.
 */

export type DemoWeekKey = "B1" | "B4" | "B5" | "B7" | "B8";

export interface DemoWeekSlot {
    key: DemoWeekKey;
    dueAt: Date;
    /** After this the message would be wrong ("live tomorrow" on Saturday), so it is dropped. */
    staleAt: Date;
    /** Promotional: blocked by STOP, and dropped once she cancels. */
    promotional: boolean;
    /** Honours the 9 AM–8 PM window. Only the 1-hour-before reminder is exempt. */
    quietHours: boolean;
    /** Saturday's live start, "HH:MM", for the messages that name it. */
    liveTime?: string;
}

const HOUR = 60 * 60 * 1000;

/** Her Saturday live: the first one after she paid, and its "HH:MM". */
function nextLive(authenticatedAt: Date): { at: Date; time: string } | null {
    for (const weeks of [0, 1]) {
        const saturday = atIstClock(saturdayOnOrAfter(authenticatedAt), weeks * 7, "12:00");
        const time = liveQaTimeOn(saturday);
        if (!time) return null;
        const at = atIstClock(saturday, 0, time);
        if (at > authenticatedAt) return { at, time };
    }
    return null;
}

export function demoWeekSchedule(authenticatedAt: Date): DemoWeekSlot[] {
    const slots: DemoWeekSlot[] = [];
    const live = nextLive(authenticatedAt);

    if (live) {
        slots.push({
            key: "B1", dueAt: authenticatedAt, staleAt: new Date(authenticatedAt.getTime() + 24 * HOUR),
            promotional: false, quietHours: true, liveTime: live.time
        });

        const friday = atIstClock(live.at, -1, "18:00");
        if (friday >= authenticatedAt) {
            slots.push({
                key: "B4", dueAt: friday, staleAt: endOfIstDay(friday),
                promotional: false, quietHours: true, liveTime: live.time
            });
        }

        const hourBefore = new Date(live.at.getTime() - HOUR);
        // Paid inside the last hour: "live in 1 hour" would be untrue.
        if (hourBefore >= authenticatedAt) {
            slots.push({
                key: "B5", dueAt: hourBefore, staleAt: live.at,
                promotional: false, quietHours: false, liveTime: live.time
            });
        }
    }

    const day5 = atIstClock(authenticatedAt, 4, "18:00");
    slots.push({ key: "B7", dueAt: day5, staleAt: endOfIstDay(day5), promotional: true, quietHours: true });

    const day6 = atIstClock(authenticatedAt, 5, "11:00");
    slots.push({ key: "B8", dueAt: day6, staleAt: endOfIstDay(day6), promotional: true, quietHours: true });

    return slots;
}

export function templateForDemoWeek(key: DemoWeekKey, interval: BillingInterval = "monthly"): string | undefined {
    switch (key) {
        case "B1": return env.msg91WaFunnelB1Template;
        case "B4": return env.msg91WaFunnelB4Template;
        case "B5": return env.msg91WaFunnelB5Template;
        case "B7": return env.msg91WaFunnelB7Template;
        // B8 quotes the price "a month". A weekly mandate gets the weekly
        // version or nothing — never the monthly wording.
        case "B8": return interval === "weekly" ? env.msg91WaFunnelB8WeeklyTemplate : env.msg91WaFunnelB8Template;
    }
}

const liveClassUrl = () => env.funnelLiveClassUrl || `${env.funnelPublicBaseUrl}/student/extra-class`;

/** Body variables, matching each approved template's {{n}} exactly; null = cannot be sent. */
export function demoWeekBodyValues(
    slot: DemoWeekSlot,
    name: string,
    sub: { start_at?: Date | null; recurring_amount_paise?: number | null }
): string[] | null {
    switch (slot.key) {
        case "B1":
            return slot.liveTime ? [name, formatClock(slot.liveTime), env.funnelBonusVideoUrl] : null;
        case "B4":
        case "B5":
            return slot.liveTime ? [name, formatClock(slot.liveTime), liveClassUrl()] : null;
        case "B7":
            return [name];
        case "B8": {
            if (!sub.start_at || !sub.recurring_amount_paise) return null;
            const price = `₹${(sub.recurring_amount_paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
            return [name, formatIstDate(new Date(sub.start_at)), price];
        }
    }
}

/** States in which she has walked away from the mandate. */
export const LEFT_STATES = new Set(["cancelled", "halted", "expired", "completed"]);

/**
 * The slots to send at `now`: due, not stale, not already sent, and allowed for
 * where she stands (B7/B8 stop on cancellation or STOP, B8 only while the
 * first debit is still ahead).
 */
export function dueDemoWeekSlots(
    sub: {
        authenticated_at: Date;
        demo_week_sent?: string[];
        state?: string;
        cancel_requested_at?: Date | null;
        start_at?: Date | null;
    },
    now: Date,
    ctx: { optedOut: boolean; inQuietHours: boolean }
): DemoWeekSlot[] {
    const sent = new Set(sub.demo_week_sent ?? []);
    const left = LEFT_STATES.has(sub.state ?? "") || !!sub.cancel_requested_at;
    return demoWeekSchedule(new Date(sub.authenticated_at)).filter((slot) => {
        if (sent.has(slot.key)) return false;
        if (now < slot.dueAt || now >= slot.staleAt) return false;
        if (slot.quietHours && ctx.inQuietHours) return false;
        if (slot.promotional && (left || ctx.optedOut)) return false;
        if (slot.key === "B8" && (!sub.start_at || new Date(sub.start_at) <= now)) return false;
        return true;
    });
}
