import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
// Registered here because the enrollments populate it; not left to import order.
import "@/models/Courses/course.model";
import Batch from "@/models/Courses/batches.model";
import BatchSchedule from "@/models/Courses/batch_schedules";
import RazorpaySubscription from "@/models/Payments/subscription.model";
import { isEnrollmentExpired } from "@/utils/enrollmentExpiration";

/**
 * What a student may be sent links for, right now.
 *
 * The same sequence the portal's schedule pages use (batch.repository
 * getStudentSchedules): a paid enrollment, not expired, not inactive; a batch
 * of that course she is on the roster of; the batch running today. Every
 * assistant tool that hands out a class, recording or extra-class link goes
 * through this, so WhatsApp can never show more than the portal would.
 */
export interface AccessSchedule {
    day_of_week: number;
    start_time: string;
    end_time: string;
    webinar_link?: string | null;
    trial_webinar_link?: string | null;
}

export interface AccessBatch {
    _id: string;
    title: string;
    courseId: string;
    courseTitle: string;
    /** 'webinar' courses join through the day's webinar link, others through the batch's Zoom link. */
    courseType: string | null;
    zoomJoinUrl: string | null;
    schedules: AccessSchedule[];
    /** Inside the paid ₹99 first week: gets the schedule's trial link where one is set. */
    inPaidTrialWeek: boolean;
}

export interface ActiveAccess {
    courses: { courseId: string; title: string; expireDate: Date | null }[];
    batches: AccessBatch[];
}

export async function getActiveAccess(studentId: string, now: Date = new Date()): Promise<ActiveAccess> {
    const enrollments = await Enrollment.find({ student_id: studentId, payment_status: "paid" })
        .populate("course_id", "title types")
        .lean();
    const active = (enrollments as any[]).filter(
        (e) => e.course_id && !isEnrollmentExpired(e) && e.status !== "inactive"
    );
    if (active.length === 0) return { courses: [], batches: [] };

    const courseById = new Map<string, any>(active.map((e) => [String(e.course_id._id), e.course_id]));
    const courseIds = [...courseById.keys()];

    const batches = await Batch.find({
        course_id: { $in: courseIds },
        students: studentId,
        start_date: { $lte: now },
        end_date: { $gte: now }
    }).select("_id title course_id zoom_join_url").lean();

    const schedules = await BatchSchedule.find({ batch_id: { $in: batches.map((b: any) => b._id) } })
        .select("batch_id day_of_week start_time end_time webinar_link trial_webinar_link")
        .lean();

    // Same rule as the class reminders: an upfront-paid mandate whose first
    // debit is still ahead.
    const trialSubs = await RazorpaySubscription.find({
        student_id: studentId,
        course_id: { $in: courseIds },
        upfront_amount_paise: { $gt: 0 },
        start_at: { $gt: now },
        state: { $in: ["authenticated", "active", "pending", "paused", "cancelled"] }
    }).select("course_id").lean();
    const trialCourses = new Set((trialSubs as any[]).map((s) => String(s.course_id)));

    return {
        courses: active.map((e) => ({
            courseId: String(e.course_id._id),
            title: e.course_id.title,
            expireDate: e.expire_date ? new Date(e.expire_date) : null
        })),
        batches: (batches as any[]).map((b) => {
            const course = courseById.get(String(b.course_id));
            return {
                _id: String(b._id),
                title: b.title,
                courseId: String(b.course_id),
                courseTitle: course?.title ?? "",
                courseType: course?.types ?? null,
                zoomJoinUrl: b.zoom_join_url || null,
                schedules: (schedules as any[])
                    .filter((s) => String(s.batch_id) === String(b._id))
                    .map((s) => ({
                        day_of_week: s.day_of_week,
                        start_time: s.start_time,
                        end_time: s.end_time,
                        webinar_link: s.webinar_link ?? null,
                        trial_webinar_link: s.trial_webinar_link ?? null
                    })),
                inPaidTrialWeek: trialCourses.has(String(b.course_id))
            };
        })
    };
}

/** The join link for one session, chosen exactly as the class reminders choose it. */
export function joinLinkFor(batch: AccessBatch, schedule: AccessSchedule): string | null {
    if (batch.courseType === "webinar") {
        const trial = (schedule.trial_webinar_link || "").trim();
        if (batch.inPaidTrialWeek && trial) return trial;
        return (schedule.webinar_link || "").trim() || null;
    }
    return batch.zoomJoinUrl;
}
