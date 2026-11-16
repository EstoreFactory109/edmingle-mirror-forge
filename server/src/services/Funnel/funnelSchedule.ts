import { env } from "@/config/configurations";

/**
 * Clock-time scheduling in IST for the funnel sequences.
 *
 * The Fix Pack times messages to the clock ("next day, 7 PM", "Friday 6 PM"),
 * not to hours elapsed. IST has no daylight saving, so a fixed +05:30 offset is
 * exact and needs no timezone library.
 */

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Minutes past midnight for "HH:MM", or null. */
export function parseClock(hhmm: string | undefined | null): number | null {
    const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || "").trim());
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return null;
    return hours * 60 + minutes;
}

/** The IST calendar day `date` falls on, as a day count (stable integer). */
export function istDayIndex(date: Date): number {
    return Math.floor((date.getTime() + IST_OFFSET_MS) / DAY_MS);
}

/** The instant of HH:MM IST on (the IST day of `date`) + `dayOffset` days. */
export function atIstClock(date: Date, dayOffset: number, hhmm: string): Date {
    const minutes = parseClock(hhmm);
    if (minutes === null) throw new Error(`Invalid clock time "${hhmm}"`);
    const dayStartUtc = (istDayIndex(date) + dayOffset) * DAY_MS - IST_OFFSET_MS;
    return new Date(dayStartUtc + minutes * 60 * 1000);
}

/** Midnight IST at the END of the day `date` falls on — "tonight" in the copy. */
export function endOfIstDay(date: Date): Date {
    return new Date((istDayIndex(date) + 1) * DAY_MS - IST_OFFSET_MS);
}

/** 0 = Sunday … 6 = Saturday, in IST. */
export function istWeekday(date: Date): number {
    // Day index 0 (1970-01-01) was a Thursday.
    return ((istDayIndex(date) + 4) % 7 + 7) % 7;
}

/** "Saturday, 7 PM"-free formatting: just "10 AM" / "7:30 PM". */
export function formatClock(hhmm: string): string {
    const minutes = parseClock(hhmm);
    if (minutes === null) return hhmm;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    const suffix = h < 12 ? "AM" : "PM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return m ? `${h12}:${String(m).padStart(2, "0")} ${suffix}` : `${h12} ${suffix}`;
}

/** "11 November" in IST, for the plan-start date in B8. */
export function formatIstDate(date: Date): string {
    return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long" }).format(date);
}

/**
 * Rita's live Q&A on the Saturday that `saturday` falls on, as "HH:MM", or null
 * when no calendar is configured or the day is not a Saturday.
 *
 * The anchor Saturday uses the first configured time; each Saturday after
 * (or before) it steps through the list, so two times alternate weekly.
 */
export function liveQaTimeOn(saturday: Date): string | null {
    const times = env.funnelLiveQaTimes;
    const anchorRaw = env.funnelLiveQaAnchorSaturday;
    if (!anchorRaw || times.length === 0) return null;
    if (istWeekday(saturday) !== 6) return null;

    const anchor = new Date(`${anchorRaw}T12:00:00+05:30`);
    if (Number.isNaN(anchor.getTime()) || istWeekday(anchor) !== 6) return null;

    const weeks = Math.round((istDayIndex(saturday) - istDayIndex(anchor)) / 7);
    const time = times[((weeks % times.length) + times.length) % times.length];
    return parseClock(time) === null ? null : time;
}

/** The first Saturday on or after the IST day of `date` (that same day if it is one). */
export function saturdayOnOrAfter(date: Date): Date {
    const offset = (6 - istWeekday(date) + 7) % 7;
    return atIstClock(date, offset, "12:00");
}
