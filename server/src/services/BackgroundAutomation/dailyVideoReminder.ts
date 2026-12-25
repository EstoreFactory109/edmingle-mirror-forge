import { getISTDateNumber, isDayScheduleActive } from '@/utils/istDateUtils';

/**
 * Pure decision logic for the daily "today's video is live" WhatsApp reminder.
 * Kept free of database and network access so it can be unit-tested.
 *
 * A material counts as "unlocking today" when a student would see it appear
 * today on the course page because of its own schedule:
 *   - day-wise   (automate + schedule_type 'day'): today's IST weekday is one
 *                of its schedule_days (and, if it repeats every N weeks, this is
 *                one of its weeks). It is visible all of today, only today.
 *   - date-wise  (automate + schedule_type 'date' or unset): its schedule_date
 *                falls on today's IST calendar day. Its 48-hour window starts
 *                today, so the reminder goes on the first day only, never twice.
 *
 * Skipped, because the course page does not show them by a shared schedule:
 *   - materials without automation (always visible, nothing to remind about)
 *   - monthly_schedule sections (per-student dates)
 *   - webinar_schedules_for_students sections (never shown; sent by WhatsApp)
 *   - automatic_suggestions sections (student-chosen; has its own reminder)
 *   - anything hidden from students by `display`
 */

export interface ReminderSection {
    display?: string;
    automation?: boolean;
    automation_type?: string;
}

export interface ReminderMaterial {
    title?: string;
    display?: string;
    automate?: boolean;
    schedule_type?: string;
    schedule_date?: Date | string | null;
    schedule_days?: string[] | null;
    schedule_week_interval?: number | null;
    schedule_anchor_date?: Date | string | null;
}

const SKIPPED_SECTION_TYPES = new Set([
    'monthly_schedule',
    'webinar_schedules_for_students',
    'automatic_suggestions'
]);

const visibleToStudents = (display?: string): boolean =>
    display === undefined || display === null || display === 'all' || display === 'student';

export function sectionCanRemind(section: ReminderSection): boolean {
    if (!visibleToStudents(section.display)) return false;
    if (section.automation && section.automation_type && SKIPPED_SECTION_TYPES.has(section.automation_type)) {
        return false;
    }
    return true;
}

export function materialUnlocksToday(material: ReminderMaterial, now: Date = new Date()): boolean {
    if (!visibleToStudents(material.display)) return false;
    if (material.automate !== true) return false;

    if (material.schedule_type === 'day') {
        return isDayScheduleActive(material.schedule_days ?? [], now, {
            weekInterval: material.schedule_week_interval,
            anchorDate: material.schedule_anchor_date
        });
    }

    if (!material.schedule_date) return false;
    const scheduled = new Date(material.schedule_date);
    if (isNaN(scheduled.getTime())) return false;
    return getISTDateNumber(scheduled) === getISTDateNumber(now);
}

/** Titles of the materials in a section that unlock today (empty if the section can't remind). */
export function materialsUnlockingToday(
    section: ReminderSection,
    materials: ReminderMaterial[],
    now: Date = new Date()
): string[] {
    if (!sectionCanRemind(section)) return [];
    return materials
        .filter((material) => materialUnlocksToday(material, now))
        .map((material) => material.title || '(untitled)');
}

/**
 * Text for the template's session variable: today's video title(s), joined
 * with " & " (e.g. Sunday's two partner yoga videos). WhatsApp rejects body
 * variables with newlines, tabs or 4+ consecutive spaces, so those are collapsed.
 */
export function sessionLabel(titles: string[]): string {
    return titles
        .map((title) => String(title || '').replace(/[\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim())
        .filter(Boolean)
        .join(' & ');
}

/**
 * Whether an enrollment's access has ended by `now`. Same rule as
 * isEnrollmentExpired (expired only once the expiry DAY is over, compared by
 * calendar day), but on IST days and for any `now`, so previews are exact.
 */
export function accessEnded(expireDate: Date | string | null | undefined, now: Date = new Date()): boolean {
    if (!expireDate) return false;
    const expires = new Date(expireDate);
    if (isNaN(expires.getTime())) return false;
    return getISTDateNumber(expires) < getISTDateNumber(now);
}

/** Midnight IST at the start of `now`'s IST calendar day, as an absolute instant. */
export function istDayStart(now: Date = new Date()): Date {
    const n = getISTDateNumber(now);
    const year = Math.floor(n / 10000);
    const month = Math.floor((n % 10000) / 100);
    const day = n % 100;
    // IST is UTC+5:30 with no DST: 00:00 IST = 18:30 UTC on the previous day.
    return new Date(Date.UTC(year, month - 1, day, 0, 0, 0) - (5 * 60 + 30) * 60 * 1000);
}
