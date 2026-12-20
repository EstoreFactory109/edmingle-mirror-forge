import 'dotenv/config';
import cron from 'node-cron';
import { Types } from 'mongoose';
import { env } from '@/config/configurations';
import Course from '@/models/Courses/course.model';
import Batch from '@/models/Courses/batches.model';
import BatchSchedule from '@/models/Courses/batch_schedules';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import PartnerYogaSend from '@/models/AutomationControl/partnerYogaSend.model';
import '@/models/Profile/profile.model';
import { sendMsg91WaTemplate } from '@/services/Msg91/sendMsg91Otp.service';
import { mintForRecipients } from '@/services/WebinarLink/webinarLink.service';
import { formatClassTime, withClassLinkContext } from '@/services/Msg91/sendContext';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';
import { isEnrollmentExpired } from '@/utils/enrollmentExpiration';
import { getISTDateNumber, getISTDayOfWeek, getISTMinutesOfDay } from '@/utils/istDateUtils';
import logger from '@/utils/logger';

const SUNDAY = 0;
// How long after the batch time a missed tick (restart, outage) may still send.
const CATCH_UP_MINUTES = 120;

const toMinutes = (hhmm: string): number | null => {
    const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
    if (!match) return null;
    return Number(match[1]) * 60 + Number(match[2]);
};

/**
 * The batch's Sunday slot if it has one; otherwise its usual class time — the
 * most common start time across its weekly slots, earliest on a tie.
 */
export const pickSundaySendMinutes = (schedules: Array<{ day_of_week: number; start_time: string }>): number | null => {
    const sunday = schedules.find((s) => s.day_of_week === SUNDAY);
    if (sunday) return toMinutes(sunday.start_time);

    const counts = new Map<number, number>();
    for (const s of schedules) {
        const minutes = toMinutes(s.start_time);
        if (minutes === null) continue;
        counts.set(minutes, (counts.get(minutes) ?? 0) + 1);
    }
    let best: number | null = null;
    let bestCount = 0;
    for (const [minutes, count] of counts) {
        if (count > bestCount || (count === bestCount && best !== null && minutes < best)) {
            best = minutes;
            bestCount = count;
        }
    }
    return best;
};

/**
 * Sunday Partner Yoga bonus: paid students of courses with
 * `partner_yoga_enabled` get Routine 1 or Routine 2 at their batch's class time,
 * alternating per student (first ever = Routine 1).
 *
 * Runs every 5 minutes on Sundays. Each send is claimed first by inserting a
 * PartnerYogaSend row (unique per student per Sunday), and released if MSG91
 * rejects it so the next tick retries.
 *
 * The session link goes out as a per-student expiring link in the template's
 * URL button. With no link to put there (expiry switched off, minting failed)
 * nothing is sent: the button-only template has nowhere to fall back to an
 * inline link, so the claim is released and a later tick retries.
 */
export class PartnerYogaAutomationService {
    private static instance: PartnerYogaAutomationService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): PartnerYogaAutomationService {
        if (!PartnerYogaAutomationService.instance) {
            PartnerYogaAutomationService.instance = new PartnerYogaAutomationService();
        }
        return PartnerYogaAutomationService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Partner yoga automation service is already running');
            return;
        }
        this.cronTask = cron.schedule('*/5 * * * *', async () => {
            await this.checkAndSend();
        }, { timezone: 'Asia/Kolkata' });
        this.isRunning = true;
        logger.info('Partner yoga automation enabled - Sundays at each batch time, alternating routines');
    }

    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('Partner yoga automation service is not running');
            return;
        }
        this.cronTask?.stop();
        this.cronTask = null;
        this.isRunning = false;
        logger.info('Partner yoga automation service stopped');
    }

    /** Public so it can be triggered manually for testing. */
    public async checkAndSend(now: Date = new Date()): Promise<void> {
        try {
            if (!(await isAutomationEnabled('partner_yoga_bonus'))) return;
            if (getISTDayOfWeek(now) !== SUNDAY) return;

            const templates = {
                1: env.msg91WaPartnerYoga1Template,
                2: env.msg91WaPartnerYoga2Template
            } as const;
            if (!templates[1] || !templates[2]) return;
            const sessionUrls = { 1: env.partnerYogaRoutine1Url, 2: env.partnerYogaRoutine2Url } as const;

            const courses = await Course.find({ partner_yoga_enabled: true }).select('_id').lean();
            if (courses.length === 0) return;

            const todayKey = getISTDateNumber(now);
            const nowMinutes = getISTMinutesOfDay(now);

            const batches = (await Batch.find({ course_id: { $in: courses.map((c) => c._id) } })
                .select('course_id start_date end_date students')
                .populate('students', 'first_name phone')
                .lean() as any[])
                .filter((b) => this.isBatchActiveOn(b, todayKey));
            if (batches.length === 0) return;

            const schedules = await BatchSchedule.find({ batch_id: { $in: batches.map((b) => b._id) } })
                .select('batch_id day_of_week start_time')
                .lean();
            const schedulesByBatch = new Map<string, any[]>();
            for (const s of schedules as any[]) {
                const key = String(s.batch_id);
                if (!schedulesByBatch.has(key)) schedulesByBatch.set(key, []);
                schedulesByBatch.get(key)!.push(s);
            }

            const phonesThisRun = new Set<string>();
            let sentCount = 0;

            for (const batch of batches) {
                const sendAt = pickSundaySendMinutes(schedulesByBatch.get(String(batch._id)) ?? []);
                if (sendAt === null) continue;
                const minutesSince = nowMinutes - sendAt;
                if (minutesSince < 0 || minutesSince >= CATCH_UP_MINUTES) continue;

                const recipients = await this.paidRosterStudents(batch, now);
                if (recipients.length === 0) continue;

                const priorCounts = await this.priorSendCounts(recipients.map((r) => r.studentId), todayKey);

                for (const r of recipients) {
                    if (phonesThisRun.has(r.phone)) continue;
                    if (await PartnerYogaSend.exists({ phone: r.phone, sunday_key: todayKey })) continue;

                    const routine: 1 | 2 = (priorCounts.get(r.studentId) ?? 0) % 2 === 0 ? 1 : 2;

                    let claimId;
                    try {
                        const claim = await PartnerYogaSend.create({
                            student_id: r.studentId,
                            course_id: batch.course_id,
                            batch_id: batch._id,
                            phone: r.phone,
                            sunday_key: todayKey,
                            routine
                        });
                        claimId = claim._id;
                    } catch (error: any) {
                        if (error?.code === 11000) continue; // already sent this Sunday
                        throw error;
                    }
                    phonesThisRun.add(r.phone);

                    const token = (await mintForRecipients([r.phone], sessionUrls[routine])).get(r.phone)?.token;
                    if (!token) {
                        await PartnerYogaSend.deleteOne({ _id: claimId });
                        phonesThisRun.delete(r.phone);
                        logger.error(`Partner yoga: no expiring link for ${r.phone} (is LINK_EXPIRY_ENABLED on?) — not sent, will retry`);
                        continue;
                    }

                    // Sent as a class link, so if WhatsApp does not deliver it, it is
                    // retried and then the support team gets the link to send by hand.
                    const result = await withClassLinkContext({
                        course: `Sunday Partner Yoga - Routine ${routine}`,
                        batch: null,
                        classTime: `${formatClassTime(now)} (watch any time in the next 48 hours)`,
                        classStartAt: null,
                        link: sessionUrls[routine] as string,
                        recipients: [{ phone: r.phone, name: r.name, studentId: r.studentId }]
                    }, () => sendMsg91WaTemplate(r.phone, templates[routine], {
                        bodyValues: [r.name],
                        buttonValue: token
                    }));
                    if (result.success) {
                        sentCount++;
                    } else {
                        await PartnerYogaSend.deleteOne({ _id: claimId });
                        phonesThisRun.delete(r.phone);
                        logger.error(`Partner yoga routine ${routine} FAILED for ${r.phone}: ${result.message} — will retry`);
                    }
                }
            }

            if (sentCount > 0) logger.info(`Partner yoga: ${sentCount} message(s) sent this run`);
        } catch (error: any) {
            logger.error(`Error in partner yoga checkAndSend: ${error.message}`);
        }
    }

    /** Roster students holding a paid, active, non-trial, unexpired enrollment for the batch's course. */
    private async paidRosterStudents(batch: any, now: Date): Promise<Array<{ studentId: string; phone: string; name: string }>> {
        const students = (batch.students ?? []).filter((s: any) => s && s._id && s.phone);
        if (students.length === 0) return [];

        const enrollments = await Enrollment.find({
            course_id: batch.course_id,
            student_id: { $in: students.map((s: any) => s._id) },
            status: 'active',
            payment_status: 'paid',
            is_trial: { $ne: true }
        }).select('student_id expire_date').lean();

        const paid = new Set<string>();
        for (const e of enrollments as any[]) {
            if (!isEnrollmentExpired(e)) paid.add(String(e.student_id));
        }

        const seen = new Set<string>();
        const result: Array<{ studentId: string; phone: string; name: string }> = [];
        for (const s of students) {
            const studentId = String(s._id);
            const phone = String(s.phone).trim();
            if (!paid.has(studentId) || seen.has(studentId) || !phone) continue;
            seen.add(studentId);
            result.push({ studentId, phone, name: String(s.first_name || '').trim() || 'there' });
        }
        return result;
    }

    private async priorSendCounts(studentIds: string[], todayKey: number): Promise<Map<string, number>> {
        const rows = await PartnerYogaSend.aggregate([
            { $match: { student_id: { $in: studentIds.map((id) => new Types.ObjectId(id)) }, sunday_key: { $lt: todayKey } } },
            { $group: { _id: '$student_id', n: { $sum: 1 } } }
        ]);
        return new Map(rows.map((r: any) => [String(r._id), r.n]));
    }

    private isBatchActiveOn(batch: any, todayKey: number): boolean {
        if (!batch.start_date || !batch.end_date) return false;
        return todayKey >= getISTDateNumber(new Date(batch.start_date))
            && todayKey <= getISTDateNumber(new Date(batch.end_date));
    }
}

export default PartnerYogaAutomationService;
