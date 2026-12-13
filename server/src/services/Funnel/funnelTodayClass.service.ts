import RazorpaySubscription from "@/models/Payments/subscription.model";
import Batch from "@/models/Courses/batches.model";
import BatchSchedule from "@/models/Courses/batch_schedules";
import SendReminderService from "@/services/Whatsapp/sendReminder.service";
import SendWebinarReminderService from "@/services/Whatsapp/sendWebinarReminder.service";
import { isAutomationEnabled } from "@/services/AutomationControl/automationControl.service";
import { getISTDateNumber, getISTDayOfWeek, getISTMinutesOfDay } from "@/utils/istDateUtils";
import logger from "@/utils/logger";
import Profile from "@/models/Profile/profile.model";
import { classStartFrom, formatClassTime, withClassLinkContext } from "@/services/Msg91/sendContext";

/**
 * Today's class link for a new funnel buyer whose class time today has already
 * passed, sent right after the welcome.
 *
 * If her class is still ahead today, nothing is sent here — the regular
 * 30/15-minute reminders reach her at the normal time. Nothing is sent on a day
 * her batch has no class.
 *
 * Sent even though her own slot is over: a webinar course uses the same
 * webinar_link in every slot of a weekday, so she can join a later one.
 */

/** Only a purchase this recent counts as "just bought" — not a returning student re-verifying. */
const RECENT_PURCHASE_MS = 24 * 60 * 60 * 1000;

/**
 * The last regular reminder goes this many minutes before class. Once that
 * moment is past it has already been marked done for the whole batch, so she
 * would get nothing today — she counts as "class time passed".
 */
const LAST_REMINDER_MINUTES = 15;

export async function sendTodayClassLink(studentId: string, phone: string, now: Date = new Date()): Promise<void> {
    try {
        if (!(await isAutomationEnabled("class_reminders"))) return;

        // Claim first, so a second verify (or a double tap) can never send twice.
        const sub = await RazorpaySubscription.findOneAndUpdate(
            {
                student_id: studentId,
                funnel_id: { $ne: null },
                batch_id: { $ne: null },
                state: { $in: ["authenticated", "active"] },
                authenticated_at: { $gte: new Date(now.getTime() - RECENT_PURCHASE_MS) },
                today_class_link_sent_at: null
            },
            { $set: { today_class_link_sent_at: now } },
            { sort: { authenticated_at: -1 }, new: true }
        ).lean();
        if (!sub) return;

        if (!(await sendForBatch(String(sub.batch_id), studentId, phone, now))) {
            // Nothing went out — release the claim so the flag only ever means "sent".
            await RazorpaySubscription.updateOne({ _id: sub._id }, { $set: { today_class_link_sent_at: null } });
        }
    } catch (error: any) {
        logger.error(`Funnel today-class link failed for ${studentId}: ${error?.message ?? error}`);
    }
}

/** Whether a link was sent. */
async function sendForBatch(batchId: string, studentId: string, phone: string, now: Date): Promise<boolean> {
    const batch: any = await Batch.findById(batchId)
        .select("title course_id zoom_join_url start_date end_date")
        .populate({ path: "course_id", select: "types title" })
        .lean();
    if (!batch || !isActiveOn(batch, now)) return false;

    const schedule: any = await BatchSchedule.findOne({ batch_id: batchId, day_of_week: getISTDayOfWeek(now) }).lean();
    if (!schedule) {
        logger.info(`Funnel today-class link: "${batch.title}" has no class today — regular reminders start next class day`);
        return false;
    }

    const [h, m] = String(schedule.start_time).split(":").map(Number);
    if (h * 60 + m - getISTMinutesOfDay(now) > LAST_REMINDER_MINUTES) {
        logger.info(`Funnel today-class link: "${batch.title}" class at ${schedule.start_time} is still ahead — regular reminders will send it`);
        return false;
    }

    const isWebinar = batch.course_id?.types === "webinar";
    const link: string | undefined = isWebinar ? schedule.webinar_link : batch.zoom_join_url;
    if (!link) {
        logger.warn(`Funnel today-class link: "${batch.title}" has a class today but no ${isWebinar ? "webinar" : "Zoom"} link`);
        return false;
    }

    logger.info(`Funnel today-class link → ${phone} for "${batch.title}" (${schedule.start_time})`);
    const student: any = await Profile.findById(studentId).select("first_name last_name").lean();
    // classStartAt stays null on purpose: her class has already started, and a
    // late retry is still useful since a webinar link works in a later slot.
    const result = await withClassLinkContext({
        course: batch.course_id?.title || "Course",
        batch: batch.title || null,
        classTime: formatClassTime(classStartFrom(now, h * 60 + m - getISTMinutesOfDay(now))),
        classStartAt: null,
        link,
        recipients: [{ phone, studentId, name: `${student?.first_name || ""} ${student?.last_name || ""}`.trim() }]
    }, () => isWebinar
        ? SendWebinarReminderService.sendBulkReminders([phone], link, schedule.webinar_link_mode ?? "single")
        : SendReminderService.sendBulkReminders([phone], link));
    return result.success;
}

function isActiveOn(batch: { start_date?: Date | string; end_date?: Date | string }, now: Date): boolean {
    if (!batch.start_date || !batch.end_date) return false;
    const today = getISTDateNumber(now);
    return getISTDateNumber(new Date(batch.start_date)) <= today && today <= getISTDateNumber(new Date(batch.end_date));
}
