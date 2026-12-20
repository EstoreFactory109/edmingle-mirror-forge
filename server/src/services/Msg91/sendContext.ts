import { AsyncLocalStorage } from "async_hooks";

/**
 * What a class-link WhatsApp is about, carried alongside the send.
 *
 * The class-link senders hand phone numbers to SendWebinarReminderService /
 * SendReminderService, which pick a template and call sendMsg91WaTemplate. None
 * of those layers know the student, course or class time, and threading them
 * through every signature would touch a dozen call sites. Instead the sender
 * wraps its call in withClassLinkContext, and sendMsg91WaTemplate reads the
 * context back here and stores it on the log row.
 *
 * That stored context is what the failure handler later needs: the data to
 * retry the exact message, and to tell support who to send which link to.
 */
export interface ClassLinkRecipient {
    phone: string;
    name?: string | null;
    studentId?: string | null;
}

export interface ClassLinkContextInput {
    course: string;
    batch?: string | null;
    /** Shown to support, e.g. "Mon 15 Dec, 7:00 AM". */
    classTime: string;
    /** When the class starts. Retries stop then. Null when not known. */
    classStartAt?: Date | null;
    /** The original join link (never the per-student /r/ token). */
    link: string;
    recipients: ClassLinkRecipient[];
}

/** One recipient's context, as stored on her log row. */
export interface ClassLinkContext {
    kind: "class_link";
    /** Last 10 digits of her number: groups every send of one link to one student. */
    phone_key: string;
    student_id: string | null;
    student_name: string | null;
    course: string;
    batch: string | null;
    class_time: string;
    class_start_at: Date | null;
    link: string;
}

/** A retry re-sends inside this, so its row links back to the first attempt. */
export interface RetryInfo {
    attempt: number;
    retryOf: string;
}

interface Store {
    /** Null for a retry of a message that is not a class link. */
    shared: Omit<ClassLinkContext, "student_id" | "student_name" | "phone_key"> | null;
    byPhone: Map<string, ClassLinkRecipient>;
    retry?: RetryInfo;
}

const storage = new AsyncLocalStorage<Store>();

/** Runs `fn` with the class details attached to every WhatsApp it sends. */
export function withClassLinkContext<T>(input: ClassLinkContextInput, fn: () => Promise<T>): Promise<T> {
    const byPhone = new Map<string, ClassLinkRecipient>();
    for (const recipient of input.recipients) {
        const key = phoneKey(recipient.phone);
        if (key) byPhone.set(key, recipient);
    }
    return storage.run(
        {
            shared: {
                kind: "class_link",
                course: input.course,
                batch: input.batch ?? null,
                class_time: input.classTime,
                class_start_at: input.classStartAt ?? null,
                link: input.link
            },
            byPhone
        },
        fn
    );
}

/** Re-sends a stored message with its original context and the retry details. */
export function withRetryContext<T>(context: ClassLinkContext, phone: string, retry: RetryInfo, fn: () => Promise<T>): Promise<T> {
    const byPhone = new Map<string, ClassLinkRecipient>();
    const key = phoneKey(phone);
    if (key) byPhone.set(key, { phone, name: context.student_name, studentId: context.student_id });
    const { student_id: _id, student_name: _name, phone_key: _key, ...shared } = context;
    return storage.run({ shared, byPhone, retry }, fn);
}

/** Re-sends a stored message that is not a class link, linked to its first attempt. */
export function withPlainRetryContext<T>(retry: RetryInfo, fn: () => Promise<T>): Promise<T> {
    return storage.run({ shared: null, byPhone: new Map(), retry }, fn);
}

/** Retry details when the current send is a retry, of any message. */
export function currentRetryInfo(): RetryInfo | undefined {
    return storage.getStore()?.retry;
}

/** Last 10 digits of a phone number, however it was written. */
export function phoneKey(phone: string | null | undefined): string {
    return String(phone ?? "").replace(/\D/g, "").slice(-10);
}

/** The context for a send to `phone`, or null when the send is not a class link. */
export function currentClassLinkContext(phone: string): { context: ClassLinkContext; retry?: RetryInfo } | null {
    const store = storage.getStore();
    if (!store?.shared) return null;
    const recipient = store.byPhone.get(phoneKey(phone));
    return {
        context: {
            ...store.shared,
            phone_key: phoneKey(phone),
            student_id: recipient?.studentId ?? null,
            student_name: recipient?.name ?? null
        },
        retry: store.retry
    };
}

/** "Mon 15 Dec, 7:00 AM" in India time — how the class time reads to support. */
export function formatClassTime(date: Date): string {
    const day = date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
    const time = date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
    return `${day}, ${time.toUpperCase()}`;
}

/** The moment a class starting `minutesUntil` minutes from `now` begins, to the minute. */
export function classStartFrom(now: Date, minutesUntil: number): Date {
    const start = new Date(now.getTime() + minutesUntil * 60_000);
    start.setSeconds(0, 0);
    return start;
}

/** A class at "HH:MM" India time on the IST day of `day`, as a Date (null if the time is not HH:MM). */
export function istClassStart(day: Date, hhmm: string | null | undefined): Date | null {
    if (!/^\d{1,2}:\d{2}$/.test(hhmm || "")) return null;
    const ymd = day.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const [h, m] = String(hhmm).split(":");
    const at = new Date(`${ymd}T${h.padStart(2, "0")}:${m}:00+05:30`);
    return isNaN(at.getTime()) ? null : at;
}
