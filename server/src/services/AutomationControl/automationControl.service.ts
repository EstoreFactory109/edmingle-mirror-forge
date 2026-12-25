import AutomationSetting from "@/models/AutomationControl/automationSetting.model";
import logger from "@/utils/logger";

/**
 * Central registry + runtime read/write helpers for the scheduled WhatsApp
 * automation toggles. The admin Automation Control Panel reads/writes through
 * here, and every scheduled automation checks isAutomationEnabled(key) before
 * doing its work.
 *
 * Default = enabled: if a key has no DB document, it runs as it always has.
 */

export type AutomationKey =
    | "class_reminders"
    | "sub_batch_reminders"
    | "demo_class_reminders"
    | "extra_class_reminders"
    | "course_expiry_reminders"
    | "pregnancy_routine"
    | "post_due_enroll"
    | "trial_reminders"
    | "renewal_expired_reminders"
    | "video_selection_reminders"
    | "daily_video_reminders"
    | "extra_class_qa_reminders"
    | "webinar_link_schedules"
    | "class_link_failure_handling"
    | "funnel_nurture"
    | "funnel_cancel_nurture"
    | "funnel_bonus"
    | "partner_yoga_bonus"
    | "funnel_demo_week"
    | "gmail_inbound_leads"
    | "whatsapp_assistant"
    | "whatsapp_funnel";

export interface AutomationDef {
    key: AutomationKey;
    label: string;
    description: string;
    /** State when no setting has been saved yet. Omitted = enabled. */
    defaultEnabled?: boolean;
}

/**
 * The 10 scheduled WhatsApp automations exposed in the control panel. These are
 * the automations only — the OTP triggers (signup / forgot password / login)
 * are deliberately excluded and always run.
 */
export const AUTOMATION_DEFS: AutomationDef[] = [
    {
        key: "class_reminders",
        label: "Class Reminders",
        description: "WhatsApp reminders sent 30 and 15 minutes before a scheduled class."
    },
    {
        key: "sub_batch_reminders",
        label: "Sub-batch Reminders",
        description: "WhatsApp reminders for sub-batch class sessions before they start."
    },
    {
        key: "demo_class_reminders",
        label: "Demo Class Reminders",
        description: "Weekly WhatsApp reminders for the Thursday demo class."
    },
    {
        key: "extra_class_reminders",
        label: "Extra Class Reminders",
        description: "WhatsApp reminders to students when an extra class is scheduled. (Zoom meeting creation is unaffected.)"
    },
    {
        key: "course_expiry_reminders",
        label: "Course Expiry / Renewal Reminders",
        description: "Daily WhatsApp reminders to students whose course access is expiring soon."
    },
    {
        key: "pregnancy_routine",
        label: "Pregnancy Routine Messages",
        description: "Scheduled WhatsApp squats-routine messages at pregnancy milestones."
    },
    {
        key: "post_due_enroll",
        label: "Post-due Enroll Now",
        description: "WhatsApp 'Enroll Now' message sent after the expected due date passes."
    },
    {
        key: "trial_reminders",
        label: "Free-trial Purchase Reminders",
        description: "WhatsApp purchase reminders on day 4, day 6, and 3 hours before a free trial ends."
    },
    {
        key: "renewal_expired_reminders",
        label: "Post-expiry Renewal Reminders",
        description: "WhatsApp reminders sent 1, 3, and 7 days after a student's paid course access has expired, prompting them to renew."
    },
    {
        key: "video_selection_reminders",
        label: "Video Selection Reminders",
        description: "WhatsApp reminder at 7 PM the evening before an automatic-suggestions start day, prompting students to select their video for the next day."
    },
    {
        key: "daily_video_reminders",
        label: "Daily Video Reminders",
        description: "WhatsApp schedule update (no link) at 7 AM on each day a scheduled video appears in a course with daily video reminders turned on, so students don't miss a video that is visible only that day."
    },
    {
        key: "extra_class_qa_reminders",
        label: "Extra Class Q&A Reminders",
        description: "WhatsApp question-form link sent to a permanent extra class's students 2 days before each session (when Q&A is enabled on the class)."
    },
    {
        key: "funnel_nurture",
        label: "Funnel Follow-ups",
        description: "Three WhatsApp follow-ups to someone who finished the funnel quiz but never paid (+1h value message, then 10% off, then 20% off). Stops as soon as she buys."
    },
    {
        key: "funnel_cancel_nurture",
        label: "Funnel Win-back (cancelled before first renewal)",
        description: "Two WhatsApp follow-ups to someone who paid the ₹99 upfront and then cancelled before the first monthly debit — 10% off after 24 hours, then 20% off after 48 hours. Stops as soon as she re-subscribes."
    },
    {
        key: "funnel_bonus",
        label: "Funnel Free Bonus (day 2)",
        description: "One-time WhatsApp sent ~48 hours after someone pays the funnel trial, with a free bonus video playlist. Sent whether or not she has since cancelled — not a sales message."
    },
    {
        key: "funnel_demo_week",
        label: "Funnel Demo Week Messages",
        description: "WhatsApps across the ₹99 demo week: welcome on payment, Friday 6 PM 'Rita is live tomorrow', 1 hour before the Saturday live, a day-5 check-in, and day 6 'your plan starts tomorrow'. The check-in and plan reminder stop if she cancels or replies STOP."
    },
    {
        key: "partner_yoga_bonus",
        label: "Sunday Partner Yoga Bonus",
        description: "Every Sunday at each batch's class time, paid students of courses with the Partner Yoga toggle on get Routine 1 or Routine 2 (alternating per student)."
    },
    {
        key: "gmail_inbound_leads",
        label: "Inbound Email Leads",
        description: "WhatsApp reply sent automatically when an enquiry email arrives in the connected mailbox from a configured sender. The funnel link is chosen from the email's content."
    },
    {
        key: "webinar_link_schedules",
        label: "Webinar Link Schedules",
        description: "WhatsApp webinar link sent to a course's enrolled students on each date or weekday configured on a webinar-schedule curriculum section."
    },
    {
        key: "class_link_failure_handling",
        label: "Failed WhatsApp Retries",
        description: "When a WhatsApp is not delivered for a temporary reason (phone off, WhatsApp busy), sends it again up to 3 times. Class links are retried within minutes and, if they still fail, the support team gets a WhatsApp with the student, course, class time, link and reason. Other messages (renewals, reminders, offers) are retried after 5 min, 30 min and 2 hours, only between 9 AM and 9 PM. OTPs are never re-sent."
    },
    {
        key: "whatsapp_assistant",
        label: "WhatsApp Student Assistant",
        description: "Answers students' WhatsApp messages from their own data: next class and link, schedule, recordings, extra classes, plan and payments. Medical questions go to the team. Off until switched on.",
        defaultEnabled: false
    },
    {
        key: "whatsapp_funnel",
        label: "WhatsApp Funnel",
        description: "Takes a new lead who messages the business number through the funnel on WhatsApp: the quiz, language, batch time and plan, then a Razorpay payment link, then her address. Off until switched on.",
        defaultEnabled: false
    }
];

const VALID_KEYS = new Set<string>(AUTOMATION_DEFS.map(d => d.key));

export const isValidAutomationKey = (key: string): key is AutomationKey => VALID_KEYS.has(key);

// Short-lived cache of the full enabled-map so the scheduled crons don't hit the
// DB on every tick. Invalidated immediately whenever a toggle is written.
const CACHE_TTL_MS = 15_000;
let cache: { map: Record<string, boolean>; expiresAt: number } | null = null;

const loadEnabledMap = async (): Promise<Record<string, boolean>> => {
    const now = Date.now();
    if (cache && cache.expiresAt > now) {
        return cache.map;
    }

    const map: Record<string, boolean> = {};
    // Default everything to enabled, then overlay whatever the DB says.
    for (const def of AUTOMATION_DEFS) map[def.key] = def.defaultEnabled ?? true;

    try {
        const docs = await AutomationSetting.find({}, "key enabled").lean();
        for (const doc of docs as Array<{ key: string; enabled: boolean }>) {
            if (VALID_KEYS.has(doc.key)) map[doc.key] = doc.enabled;
        }
    } catch (err: any) {
        // On any read failure, fail OPEN (treat as enabled) so a DB hiccup never
        // silently disables every automation.
        logger.error(`Failed to load automation settings, defaulting to enabled: ${err?.message || err}`);
    }

    cache = { map, expiresAt: now + CACHE_TTL_MS };
    return map;
};

const invalidateCache = (): void => {
    cache = null;
};

/**
 * Returns whether a given scheduled automation is currently enabled.
 * Defaults to true (enabled) for unknown/unset keys and on any read error.
 */
export const isAutomationEnabled = async (key: AutomationKey): Promise<boolean> => {
    const map = await loadEnabledMap();
    return map[key] !== false;
};

/**
 * Full settings list for the admin panel: every automation with its current
 * enabled state (true when no document exists yet).
 */
export const getAllAutomationSettings = async (): Promise<
    Array<AutomationDef & { enabled: boolean }>
> => {
    const map = await loadEnabledMap();
    return AUTOMATION_DEFS.map(def => ({ ...def, enabled: map[def.key] !== false }));
};

/**
 * Persist a single automation toggle (upsert) and invalidate the cache so the
 * change takes effect on the next cron tick.
 */
export const setAutomationEnabled = async (
    key: AutomationKey,
    enabled: boolean,
    updatedBy?: string | null
): Promise<void> => {
    await AutomationSetting.findOneAndUpdate(
        { key },
        { key, enabled, updatedBy: updatedBy ?? null },
        { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    invalidateCache();
    logger.info(`Automation '${key}' set to ${enabled ? "ENABLED" : "DISABLED"} by ${updatedBy || "unknown"}`);
};
