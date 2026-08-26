/**
 * Handles inbound WhatsApp webhook events from Meta:
 *   1. Verifies HMAC signature (X-Hub-Signature-256) against APP_SECRET.
 *   2. Parses Meta's webhook payload to extract sender phone + text body.
 *   3. Looks up the sender in Profile (flexible phone match).
 *   4. Routes the question through the existing AI service.
 *   5. Sends the AI's answer back via Meta Cloud API.
 *
 * Unknown senders get a brief "please register" reply, not silenced.
 */

import crypto from 'crypto';
import AIService from '@/services/ai/ai.service';
import aiRepository from '@/repository/ai/ai.repository';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
// Course is referenced via populate('course_id'); import ensures the model is registered
// in scripts and any startup order where the webhook service loads before the course router.
import '@/models/Courses/course.model';
import Curriculum from '@/models/Curriculum/curriculum.model';
import CurriculumSection from '@/models/Curriculum/curriculum_sections.model';
import SubBatch from '@/models/Courses/subBatch.model';
// Recording repo populates Batch → schedule, trainer_id, course_id. These imports
// ensure those models are registered before any populate runs.
import '@/models/Courses/batches.model';
import '@/models/Courses/batch_schedules';
import '@/models/Profile/profile.model';
import RecordingRepository from '@/repository/Recording/recording.repository';

const recordingRepository = new RecordingRepository();
import { sendTextMessage } from '@/services/Whatsapp/sendWhatsAppMessage.service';
import logger from '@/utils/logger';

const aiService = new AIService();

const UNKNOWN_SENDER_REPLY =
    "Hi! I couldn't find an account linked to this number. Please register on our portal or contact support, and then message us again.";

const GENERIC_FAILURE_REPLY =
    "Something went wrong while processing your question. Please try again in a moment.";

const NON_TEXT_REPLY =
    "I can only understand text messages right now. Please send your question as text.";

// Standalone greetings, mentions of "pmate"/"p-mate"/"p mate", and explicit help
// commands trigger the canned capabilities reply. Designed NOT to match real
// questions that happen to start with "hi" (e.g. "Hi, when is my class?").
function isHelpRequest(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (/^(hi|hello|hey|hola|namaste|namaskar)[\s!.,?]*$/.test(t)) return true;
    if (/\bp\s*-?\s*mate\b/.test(t)) return true;
    if (/^(help|menu|start)[\s!.,?]*$/.test(t)) return true;
    if (/what (can|do) (you|u) (do|offer|help)/.test(t)) return true;
    return false;
}

// RENEWAL-SPECIFIC. Any message mentioning renew/renewal/resubscribe is treated
// as a renewal question — even mixed phrasings like "how do I pay to renew" land here.
function isRenewalQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (/\brenew(al|ing|s|ed)?\b/.test(t)) return true;
    if (/\bresubscrib(e|ing|ed|tion)?\b/.test(t)) return true;
    if (/\bextend\s+(my\s+)?(course|plan|subscription|membership|access|package|enrollment)\b/.test(t)) return true;
    return false;
}

// PURCHASE-SPECIFIC. New course buying — "how to purchase", "how to enroll",
// "I want to buy a course". Mutually exclusive with renewal (renewal runs first).
function isPurchaseQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (/\bhow\s+(do|to|can|should|may|might)\s+(i\s+|we\s+|you\s+)?(purchase|buy|enroll|enrol|subscribe|join)\b/.test(t)) return true;
    if (/\b(want\s+to|need\s+to|wish\s+to)\s+(purchase|buy|enroll|enrol|subscribe|join)\b/.test(t)) return true;
    if (/\b(purchase|buy)\s+(a\s+|the\s+|new\s+)?(course|program|plan|package|subscription)\b/.test(t)) return true;
    if (/\benroll(ing)?\s+(in|to|into|for)\s+(a\s+|the\s+)?course\b/.test(t)) return true;
    return false;
}

// GENERIC payment question — only fires when neither renewal nor purchase matched.
// "How to pay", "payment process", "how does payment work".
function isGenericPaymentQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (/\bhow\s+(do|to|can|should|may|might)\s+(i\s+|we\s+|you\s+)?pay\b/.test(t)) return true;
    if (/\bhow\s+to\s+make\s+(a\s+)?payment\b/.test(t)) return true;
    if (/\b(want\s+to|need\s+to|wish\s+to)\s+pay\b/.test(t)) return true;
    if (/\bpayment\s+(process|method|methods|options?|info|details|instructions)/.test(t)) return true;
    if (/\bhow\s+does\s+(payment|the\s+payment)\s+work\b/.test(t)) return true;
    if (/\bwhat('?s|\s+is)\s+the\s+payment\b/.test(t)) return true;
    return false;
}

// Catches "how to watch recordings / recorded videos / missed class". Does NOT
// match specific recording requests like "send me today's morning recording" —
// those have a day/time hint and are handled by the AI's existing recording resolver.
// Narrows the user's intent within recording questions: are they asking
// specifically about LIVE class recordings, RECORDED (video) courses, or both?
//
// "class/session/lecture" without a "video" / "course" qualifier indicates LIVE
// (those words mean a live session in this domain). "course videos/materials" or
// "video course" indicates RECORDED.
function detectRecordingScope(text: string): 'live' | 'video' | 'both' {
    const t = text.trim().toLowerCase();

    // LIVE signals
    if (/\blive\s+(class|classes|session|sessions|lecture|lectures|recording|recordings|meeting|webinar|course|courses)/.test(t)) return 'live';
    // "recording(s) of/for my/the class(es)/session(s)/lecture(s)/live"
    if (/\brecording(s)?\s+(of|for)\s+(my\s+|the\s+|a\s+)?(class|classes|session|sessions|lecture|lectures|live)\b/.test(t)) return 'live';
    // "my class(es)/session(s) recording(s)"
    if (/\b(my|the)\s+(class|classes|session|sessions|lecture|lectures)\s+recording/.test(t)) return 'live';
    // "rewatch my class/session/lecture"
    if (/\b(rewatch|re-watch)\s+(my\s+|the\s+|a\s+)?(class|classes|session|sessions|lecture|lectures)/.test(t)) return 'live';

    // VIDEO course signals
    if (/\b(recorded\s+course|recorded\s+courses|video\s+course|video\s+courses|recorded\s+program|recorded\s+programme)/.test(t)) return 'video';
    if (/\bpre-?recorded\s+(course|courses|video|videos|material|materials|content)/.test(t)) return 'video';
    if (/\bcourse\s+(video|videos|material|materials|content|lesson|module|library)/.test(t)) return 'video';
    if (/\b(my|the)\s+(course|programme|program)\s+(videos|materials|content)/.test(t)) return 'video';

    return 'both';
}

// Has the user already named a SPECIFIC recording (day + time/part of day)?
// If so, this is a fetch-this-specific-one request — let AI's resolveRecordingQuery
// answer, not our generic how-to handler.
function hasSpecificRecordingHint(text: string): boolean {
    const t = text.toLowerCase();
    if (/\btoday\b|\byesterday\b/.test(t)) return true;
    if (/\b(morning|afternoon|evening|night)\b/.test(t)) return true;
    if (/\b\d{1,2}(:\d{2})?\s*(am|pm)\b/.test(t)) return true;
    return false;
}

// Parses any date reference out of a user message and returns the absolute date
// in IST. Handles: today, yesterday, day before yesterday, weekday names with
// possessive variants ("Tuesday's"), "N days ago", "May 28" / "28 May" / "28th May",
// ISO "2026-05-28", DD/MM/YYYY. Returns null when no date reference found.
function parseDateReferenceFromText(text: string): Date | null {
    const t = text.trim().toLowerCase();
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const ist = new Date(now.getTime() + istOffset);
    const today = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
    const dayMs = 24 * 60 * 60 * 1000;

    if (/\bday\s+before\s+yesterday\b/.test(t)) return new Date(today.getTime() - 2 * dayMs);
    if (/\byesterday('?s){0,2}\b/.test(t)) return new Date(today.getTime() - dayMs);
    if (/\btoday('?s){0,2}\b/.test(t)) return today;

    const daysAgoMatch = t.match(/\b(\d{1,2})\s+days?\s+ago\b/);
    if (daysAgoMatch) {
        const n = parseInt(daysAgoMatch[1], 10);
        if (n >= 0 && n <= 31) return new Date(today.getTime() - n * dayMs);
    }

    // Weekday name → most recent past occurrence (or today if today is that weekday).
    const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const weekdayMatch = t.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)('?s){0,2}\b/);
    if (weekdayMatch) {
        const userDow = DAY_NAMES.indexOf(weekdayMatch[1]);
        const todayDow = today.getUTCDay();
        let diff = todayDow - userDow;
        if (diff < 0) diff += 7;
        return new Date(today.getTime() - diff * dayMs);
    }

    // Month name + day (in either order). E.g., "May 28", "28 May", "28th May 2026".
    const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
    const ABBR = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    for (let i = 0; i < MONTHS.length; i++) {
        // Negative lookahead `(?![:\d])` prevents the day-digit from greedily matching
        // a leading time like "11" in "11:30 AM" when scanning "May 11:30 AM".
        const pat1 = new RegExp(`\\b(${MONTHS[i]}|${ABBR[i]})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![:\\d])(?:[,\\s]+(\\d{4}))?\\b`);
        const pat2 = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS[i]}|${ABBR[i]})(?:[,\\s]+(\\d{4}))?\\b`);
        // Try "DD Month" first — when both forms appear ("29 May 11:30"), the user
        // almost always intends the leading day, not the time-prefix digit.
        const m2 = t.match(pat2);
        const m1 = !m2 ? t.match(pat1) : null;
        const m = m2 || m1;
        if (m) {
            const day = parseInt(m1 ? m[2] : m[1], 10);
            const yearStr = m[3];
            const year = yearStr ? parseInt(yearStr, 10) : today.getUTCFullYear();
            if (day >= 1 && day <= 31) {
                const d = new Date(Date.UTC(year, i, day));
                if (!isNaN(d.getTime())) return d;
            }
        }
    }

    // ISO 2026-05-28
    const iso = t.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
    if (iso) {
        const d = new Date(Date.UTC(parseInt(iso[1]), parseInt(iso[2]) - 1, parseInt(iso[3])));
        if (!isNaN(d.getTime())) return d;
    }

    // DD/MM/YYYY (India-localised assumption)
    const slash = t.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\b/);
    if (slash) {
        const day = parseInt(slash[1], 10);
        const month = parseInt(slash[2], 10) - 1;
        const year = parseInt(slash[3], 10);
        if (day >= 1 && day <= 31 && month >= 0 && month <= 11) {
            const d = new Date(Date.UTC(year, month, day));
            if (!isNaN(d.getTime())) return d;
        }
    }
    return null;
}

// Builds an IST calendar-day string (YYYY-MM-DD) from any Date.
function toISTDateKey(d: Date): string {
    const ms = d.getTime() + 5.5 * 60 * 60 * 1000;
    return new Date(ms).toISOString().slice(0, 10);
}

function toISTDow(d: Date): number {
    const ms = d.getTime() + 5.5 * 60 * 60 * 1000;
    return new Date(ms).getUTCDay();
}

// Parses a time hint out of the message. Returns minutes-of-day for an exact time
// (e.g. "11:30 AM" → 690) or null. Also returns the part-of-day if mentioned.
function parseTimeHint(text: string): { exactMinutes: number | null; partOfDay: 'morning' | 'afternoon' | 'evening' | 'night' | null } {
    const t = text.toLowerCase();
    // Tolerates separators like ":" or ";" (typo) before the minutes — "11;00 AM".
    const timeMatch = t.match(/\b(\d{1,2})\s*[:;.]?\s*(\d{2})?\s*(am|pm)\b/);
    let exactMinutes: number | null = null;
    if (timeMatch) {
        let hour = parseInt(timeMatch[1], 10);
        const minutes = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
        const meridiem = timeMatch[3];
        if (meridiem === 'pm' && hour < 12) hour += 12;
        if (meridiem === 'am' && hour === 12) hour = 0;
        if (hour >= 0 && hour <= 23 && minutes >= 0 && minutes <= 59) {
            exactMinutes = hour * 60 + minutes;
        }
    }
    let partOfDay: 'morning' | 'afternoon' | 'evening' | 'night' | null = null;
    if (/\bmorning\b/.test(t)) partOfDay = 'morning';
    else if (/\bafternoon\b/.test(t)) partOfDay = 'afternoon';
    else if (/\bevening\b/.test(t)) partOfDay = 'evening';
    else if (/\bnight\b/.test(t)) partOfDay = 'night';
    return { exactMinutes, partOfDay };
}

// Extracts start_time minutes from "Tuesday 11:30 AM - 12:30 PM" style strings.
function parseBatchTimingMinutes(s: string | null | undefined): number | null {
    if (!s) return null;
    const m = String(s).toLowerCase().match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/);
    if (!m) return null;
    let hour = parseInt(m[1], 10);
    const mins = m[2] ? parseInt(m[2], 10) : 0;
    if (m[3] === 'pm' && hour < 12) hour += 12;
    if (m[3] === 'am' && hour === 12) hour = 0;
    return hour * 60 + mins;
}

// In-IST part-of-day classifier (300 min = 5 AM, 720 = noon, 1020 = 5 PM, 1260 = 9 PM)
function classifyPartOfDay(minutes: number): 'morning' | 'afternoon' | 'evening' | 'night' {
    if (minutes >= 300 && minutes < 720) return 'morning';
    if (minutes >= 720 && minutes < 1020) return 'afternoon';
    if (minutes >= 1020 && minutes < 1260) return 'evening';
    return 'night';
}

interface MatchedRecording {
    courseName: string;
    batchName: string;
    batchTiming: string;
    recordingLink: string;
    recordedAt: Date;
    expiresAt: Date | null;
    classMinutes: number | null;
    dateKey: string;       // IST calendar day of recordedAt — used for exact-date match
    batchDow: number | null; // day-of-week the BATCH meets (parsed from batchTiming)
}

// "Tuesday 11:30 AM - 12:30 PM" → 2 (Tuesday)
function parseBatchTimingDow(s: string | null | undefined): number | null {
    if (!s) return null;
    const m = String(s).toLowerCase().match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
    if (!m) return null;
    const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    return names.indexOf(m[1]);
}

// Find recordings for a student that match the user's date+time reference.
// Strategy:
//   1. Exact-date match first (against IST calendar day).
//   2. If no exact match, fall back to weekday match.
//   3. Further filter by exact time (within ±90 min) or part-of-day when provided.
async function findStudentRecordingsForRef(
    studentId: string,
    targetDate: Date,
    timeHint: { exactMinutes: number | null; partOfDay: 'morning' | 'afternoon' | 'evening' | 'night' | null }
): Promise<{ matches: MatchedRecording[]; matchedByWeekdayFallback: boolean }> {
    try {
        // Large page size to cover the user's entire active library.
        const result = await recordingRepository.getStudentRecordings(studentId, 1, 200);
        if (!result.success || !result.data) {
            return { matches: [], matchedByWeekdayFallback: false };
        }
        const raw: any[] = (result.data as any)?.recordings || [];
        const summaries: MatchedRecording[] = raw
            .filter((r: any) => !!r?.recordingLink)
            .map((r: any) => {
                const recordedAt = new Date(r.recordedAt);
                const classMinutes = parseBatchTimingMinutes(r.batchTiming);
                return {
                    courseName: String(r.courseName || 'N/A'),
                    batchName: String(r.batchName || 'N/A'),
                    batchTiming: String(r.batchTiming || ''),
                    recordingLink: String(r.recordingLink),
                    recordedAt,
                    expiresAt: r.expiresAt ? new Date(r.expiresAt) : null,
                    classMinutes,
                    dateKey: !isNaN(recordedAt.getTime()) ? toISTDateKey(recordedAt) : '',
                    batchDow: parseBatchTimingDow(r.batchTiming)
                };
            });

        // Match strategy:
        // 1. Exact date — recording uploaded on the user's named date (works for
        //    "today" / "yesterday" cases where the recording was made same day).
        // 2. Batch-weekday — the BATCH's scheduled day matches the user's weekday.
        //    This is what people actually mean when they say "Tuesday's class".
        // 3. Recording-day-of-week fallback for legacy recordings without schedule.
        const targetKey = toISTDateKey(targetDate);
        const targetDow = toISTDow(targetDate);
        let candidates = summaries.filter(s => s.dateKey === targetKey);
        let matchedByWeekdayFallback = false;
        if (candidates.length === 0) {
            const byBatchDow = summaries.filter(s => s.batchDow !== null && s.batchDow === targetDow);
            if (byBatchDow.length > 0) {
                candidates = byBatchDow;
                matchedByWeekdayFallback = true;
            } else {
                candidates = summaries.filter(s => toISTDow(s.recordedAt) === targetDow);
                matchedByWeekdayFallback = candidates.length > 0;
            }
        }
        if (candidates.length === 0) return { matches: [], matchedByWeekdayFallback: false };

        // Refine by time hint when supplied.
        if (timeHint.exactMinutes !== null) {
            const exactly = candidates.filter(c => c.classMinutes !== null && Math.abs(c.classMinutes - timeHint.exactMinutes!) <= 90);
            if (exactly.length > 0) candidates = exactly;
        } else if (timeHint.partOfDay) {
            const pod = candidates.filter(c => c.classMinutes !== null && classifyPartOfDay(c.classMinutes) === timeHint.partOfDay);
            if (pod.length > 0) candidates = pod;
        }
        return { matches: candidates, matchedByWeekdayFallback };
    } catch (err: any) {
        logger.error(`findStudentRecordingsForRef threw: ${err?.message ?? err}`);
        return { matches: [], matchedByWeekdayFallback: false };
    }
}

function fmtIstDate(d: Date): string {
    return d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

function buildRecordingMissReply(originalMessage: string): string {
    return [
        `I couldn't find that recording in your library. It may have expired, or there was no recorded class at that time.`,
        ``,
        `You can check all available recordings at https://app.pregnancy101.in/student/recordings, or rephrase your request — for example:`,
        `  - "today morning class"`,
        `  - "yesterday 9 PM"`,
        `  - "Tuesday 11:30 AM class"`,
        ``,
        `If you still need help, please contact our support team.`
    ].join('\n');
}

function buildRecordingHitReply(matches: MatchedRecording[], byWeekdayFallback: boolean): string {
    if (matches.length === 1) {
        const m = matches[0];
        const lines: string[] = [];
        if (byWeekdayFallback) {
            lines.push(`Found your recording from your ${m.batchTiming || 'class'} batch (uploaded ${fmtIstDate(m.recordedAt)}):`);
        } else {
            lines.push(`Here's your recording for "${m.courseName}" (${m.batchName})${m.batchTiming ? `, ${m.batchTiming}` : ''}, recorded on ${fmtIstDate(m.recordedAt)}:`);
        }
        lines.push(``, m.recordingLink);
        if (m.expiresAt) {
            lines.push(``);
            lines.push(`Note: This link expires on ${fmtIstDate(m.expiresAt)}.`);
        }
        return lines.join('\n');
    }
    // Multiple matches → ask user to disambiguate.
    const top = matches.slice(0, 5);
    const list = top.map((m, i) =>
        `${i + 1}. "${m.courseName}" — ${fmtIstDate(m.recordedAt)}${m.batchTiming ? ` (${m.batchTiming})` : ''}`
    ).join('\n');
    return [
        `I found ${matches.length} recordings matching that. Could you be a bit more specific (date or time)?`,
        ``,
        list,
        ``,
        `Or check the full list at https://app.pregnancy101.in/student/recordings.`
    ].join('\n');
}

interface RecordingDateResolution {
    kind: 'today' | 'yesterday' | 'expired' | 'future' | 'none';
    enrichedText?: string;
}

// Decides what to do with a message that names a date for a recording lookup:
//   today / yesterday → enrich with that anchor + "recording of" prefix
//   older → too old (>36h), reply with expired-window message
//   future → no recording yet
//   none  → no recognisable date, continue normal flow
const DAY_PATTERN = /\b(today|yesterday|day\s+before\s+yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday)('?s){0,2}\b/i;

function resolveRecordingDateRef(text: string): RecordingDateResolution {
    if (!text || text.trim().length === 0 || text.trim().length > 100) return { kind: 'none' };
    // Avoid catching schedule-style questions or how-to questions — those route elsewhere.
    if (/^\s*(when|what|is|are|do|does|why|how|tell|show)\b/i.test(text)) return { kind: 'none' };
    // Already mentions "recording" — no need to enrich, fall through to AI as-is.
    if (/\brecording/i.test(text)) return { kind: 'none' };

    const date = parseDateReferenceFromText(text);
    if (!date) return { kind: 'none' };

    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const ist = new Date(now.getTime() + istOffset);
    const today = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
    const dayMs = 24 * 60 * 60 * 1000;
    const diffDays = Math.round((date.getTime() - today.getTime()) / dayMs);

    if (diffDays === 0) {
        const newText = DAY_PATTERN.test(text) ? text.replace(DAY_PATTERN, 'today') : text;
        return { kind: 'today', enrichedText: `recording of ${newText}` };
    }
    if (diffDays === -1) {
        const newText = DAY_PATTERN.test(text) ? text.replace(DAY_PATTERN, 'yesterday') : text;
        return { kind: 'yesterday', enrichedText: `recording of ${newText}` };
    }
    if (diffDays < -1) return { kind: 'expired' };
    return { kind: 'future' };
}

const EXPIRED_RECORDING_REPLY = [
    "That recording is no longer accessible. Live class recordings are available for only 36 HOURS after the class ends, so anything older than yesterday has already expired.",
    "",
    "If you need a class from today or yesterday, just tell me — for example:",
    "  - \"today morning class\"",
    "  - \"yesterday 9 PM\"",
    "",
    "For an older recording, please contact our support team."
].join('\n');

const FUTURE_RECORDING_REPLY = [
    "That class hasn't happened yet, so there's no recording available.",
    "",
    "I can fetch recordings from today or yesterday. Once your class is over, it'll appear in the portal at https://app.pregnancy101.in/student/recordings and you can ask me for it within 36 hours."
].join('\n');

// True only when the user is asking HOW to watch recordings (steps/instructions),
// NOT when requesting a specific recording be sent. The distinction:
//   - "How to watch my class recording"          → how-to (this handler)
//   - "Can you provide my class recording"       → request → AI's recording resolver
//   - "Send me yesterday's recording"            → specific request → AI resolver
// We require a clear "how" / "where" question prefix, plus recording/video context.
function isRecordingHowQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    // Specific request (with day/time) → defer to AI's resolveRecordingQuery.
    if (hasSpecificRecordingHint(t)) return false;
    // "rewatch" always implies looking at past content — clear how-to intent.
    if (/\b(rewatch|re-watch)\b/.test(t)) return true;

    // Must have a clear HOW/WHERE phrasing. Without it, treat as a recording REQUEST
    // (handled by the AI's resolver which can ask for specifics).
    const isHowQuestion = /\bhow\s+(do|to|can|should|may|might|i|we|you)\b/.test(t) ||
                          /\bwhere\s+(can|do|are|is|to)\b/.test(t) ||
                          /\bhow\s+to\b/.test(t);
    if (!isHowQuestion) return false;

    // AND must mention recording / video / material context.
    if (/\b(recording|recordings|recorded|video|videos|missed\s+class|past\s+class|past\s+classes|past\s+session)\b/.test(t)) return true;
    if (/\b(class|classes|session|sessions|lecture|lectures)\s+(recording|recordings|video|videos)\b/.test(t)) return true;
    if (/\b(course|programme|program)\s+(video|videos|material|materials|content)\b/.test(t)) return true;
    return false;
}

// Renders the live-class-recordings flow (Flow 1).
function renderLiveFlow(lines: string[]): void {
    lines.push(`FOR LIVE CLASS RECORDINGS (past live sessions):`);
    lines.push(``);
    lines.push(`1. From the student portal — open https://app.pregnancy101.in/student/recordings. All your class recordings appear there, organised by date and batch.`);
    lines.push(``);
    lines.push(`2. Ask me here — just tell me WHICH recording you need. I need at least:`);
    lines.push(`   • Which day: "today" or "yesterday"`);
    lines.push(`   • Time of day: a specific time ("9 PM", "10 AM") OR part of day ("morning", "afternoon", "evening", "night")`);
    lines.push(``);
    lines.push(`   Example phrasings I understand:`);
    lines.push(`     - "today morning class recording"`);
    lines.push(`     - "yesterday 9 PM recording"`);
    lines.push(`     - "today 10 AM recording"`);
    lines.push(``);
    lines.push(`IMPORTANT: Live class recordings are available for ONLY 36 HOURS after the class ends. After that, the link expires and the recording is no longer accessible — even from the portal. So watch them soon!`);
}

// Renders the recorded-(video)-course flow (Flow 2).
function renderVideoFlow(lines: string[]): void {
    lines.push(`FOR RECORDED (VIDEO) COURSES:`);
    lines.push(``);
    lines.push(`The videos are already in the portal as part of the course materials.`);
    lines.push(``);
    lines.push(`How to access:`);
    lines.push(`- Log in at https://app.pregnancy101.in/student/dashboard`);
    lines.push(`- Open the course → browse the sections → tap any video to watch`);
    lines.push(`- These videos do NOT expire — you can rewatch as many times as you like during your enrollment period.`);
}

// Renders the per-course automation rules section for the user's video courses.
function renderAutomationRules(lines: string[], videoCourses: CourseWithAutomation[]): void {
    const coursesWithAutomation = videoCourses.filter(c => c.automationSections.length > 0);
    if (coursesWithAutomation.length === 0) return;
    lines.push(``);
    lines.push(`Content release rules for your recorded course${coursesWithAutomation.length === 1 ? '' : 's'}:`);
    for (const c of coursesWithAutomation) {
        lines.push(``);
        lines.push(`In "${c.courseTitle}":`);
        const byType = new Map<string, string[]>();
        for (const s of c.automationSections) {
            const key = s.automationType || 'other';
            if (!byType.has(key)) byType.set(key, []);
            byType.get(key)!.push(s.sectionName);
        }
        for (const [type, sectionNames] of byType) {
            const sample = c.automationSections.find(s => (s.automationType || 'other') === type);
            const description = describeAutomation(type === 'other' ? null : type, sample?.period || null);
            const sectionList = sectionNames.slice(0, 4).map(n => `"${n}"`).join(', ');
            const overflow = sectionNames.length > 4 ? ` (and ${sectionNames.length - 4} more)` : '';
            lines.push(`  • Sections ${sectionList}${overflow}: ${description}`);
        }
    }
}

// Scope tells us which flow(s) to render based on what the user explicitly asked
// about. 'both' is the default for generic "how to watch recordings" questions;
// 'live' / 'video' fire when the user names the type ("live class recordings",
// "video course materials").
function buildRecordingAnswer(
    _firstName: string | null,
    courses: CourseWithAutomation[],
    scope: 'live' | 'video' | 'both'
): string {
    const liveCourses = courses.filter(c => c.courseType === 'live' && !c.isExpired);
    const videoCourses = courses.filter(c => c.courseType === 'video' && !c.isExpired);
    const expiredCourses = courses.filter(c => c.isExpired);

    const lines: string[] = [];

    if (scope === 'live') {
        renderLiveFlow(lines);
        // If the user asked about live but doesn't currently own one, gently flag it.
        if (liveCourses.length === 0) {
            lines.push(``);
            lines.push(`──────`);
            lines.push(``);
            if (videoCourses.length > 0) {
                const list = videoCourses.map(c => `"${c.courseTitle}"`).join(', ');
                lines.push(`Heads-up: your current ${videoCourses.length === 1 ? 'course' : 'courses'} ${list} ${videoCourses.length === 1 ? 'is a recorded (video) course' : 'are recorded (video) courses'}, not a live course — so the live-recording flow above doesn't apply to you right now. Ask me "how to watch my course videos" for instructions on accessing those.`);
            } else if (expiredCourses.length > 0) {
                const list = expiredCourses.map(c => `"${c.courseTitle}"`).join(', ');
                lines.push(`Heads-up: your ${list} ${expiredCourses.length === 1 ? 'has' : 'have'} expired, so the recording links are no longer accessible. Renew at https://app.pregnancy101.in/student/enrolled-courses to restore access.`);
            } else {
                lines.push(`Heads-up: I don't see any courses on your account yet. Enroll first at https://app.pregnancy101.in.`);
            }
        } else {
            lines.push(``);
            lines.push(`──────`);
            lines.push(``);
            lines.push(`YOUR LIVE COURSES:`);
            for (const c of liveCourses) lines.push(`- "${c.courseTitle}"`);
        }
    } else if (scope === 'video') {
        renderVideoFlow(lines);
        if (videoCourses.length === 0) {
            lines.push(``);
            lines.push(`──────`);
            lines.push(``);
            if (liveCourses.length > 0) {
                const list = liveCourses.map(c => `"${c.courseTitle}"`).join(', ');
                lines.push(`Heads-up: your current ${liveCourses.length === 1 ? 'course' : 'courses'} ${list} ${liveCourses.length === 1 ? 'is a live course' : 'are live courses'}, not a recorded course — so the flow above doesn't apply to you right now. Ask me "how to watch live class recordings" instead.`);
            } else if (expiredCourses.length > 0) {
                const list = expiredCourses.map(c => `"${c.courseTitle}"`).join(', ');
                lines.push(`Heads-up: your ${list} ${expiredCourses.length === 1 ? 'has' : 'have'} expired, so the materials are no longer accessible. Renew at https://app.pregnancy101.in/student/enrolled-courses to restore access.`);
            } else {
                lines.push(`Heads-up: I don't see any courses on your account yet. Enroll first at https://app.pregnancy101.in.`);
            }
        } else {
            lines.push(``);
            lines.push(`──────`);
            lines.push(``);
            lines.push(`YOUR RECORDED COURSES:`);
            for (const c of videoCourses) lines.push(`- "${c.courseTitle}"`);
            renderAutomationRules(lines, videoCourses);
        }
    } else {
        // Generic question → both flows + personalised footer.
        lines.push(`There are two ways to watch recorded content, depending on the type of course you're enrolled in:`);
        lines.push(``);
        renderLiveFlow(lines);
        lines.push(``);
        lines.push(`──────`);
        lines.push(``);
        renderVideoFlow(lines);

        if (liveCourses.length > 0 || videoCourses.length > 0) {
            lines.push(``);
            lines.push(`──────`);
            lines.push(``);
            lines.push(`YOUR COURSES:`);
            for (const c of liveCourses) lines.push(`- "${c.courseTitle}" — live course (use Flow 1 above for recordings)`);
            for (const c of videoCourses) lines.push(`- "${c.courseTitle}" — recorded course (use Flow 2 above)`);
            renderAutomationRules(lines, videoCourses);
        } else if (expiredCourses.length > 0) {
            lines.push(``);
            lines.push(`──────`);
            lines.push(``);
            const list = expiredCourses.map(c => `"${c.courseTitle}"`).join(', ');
            lines.push(`Note: your ${list} ${expiredCourses.length === 1 ? 'has' : 'have'} expired, so neither flow above is currently available for you. Renew at https://app.pregnancy101.in/student/enrolled-courses to restore access.`);
        }
    }

    lines.push(``);
    lines.push(`Anything else I can help with?`);
    return lines.join('\n');
}

// Demo class is held every Thursday for students in a SubBatch — completely
// separate from the regular live courses. Catches any question about joining/
// attending a class that mentions "thursday" OR "demo".
function isDemoClassQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;

    // Explicit demo mention always wins.
    if (/\bdemo\s+(class|session|lecture|live|meeting)/.test(t)) return true;
    if (/\b(how|where)\s+(do\s+i|to|can\s+i)\s+(join|attend|enter|find|get)\s+(my\s+|the\s+|a\s+)?demo/.test(t)) return true;

    // Any message that mentions Thursday in the context of a class/session belongs
    // to the demo handler — there are no regular live classes on Thursday.
    if (/\bthursday\b/.test(t) && /\b(class|session|live|demo|meeting|webinar|lecture)\b/.test(t)) return true;
    if (/\b(join|attend|enter)\s+(my\s+|the\s+|a\s+)?thursday\b/.test(t)) return true;
    return false;
}

// Check whether the user is currently in any active sub-batch (today's date
// falls between its startDate and endDate, and they're in its studentId array).
async function isStudentInActiveSubBatch(studentId: string): Promise<boolean> {
    try {
        const now = new Date();
        const count = await SubBatch.countDocuments({
            studentId: studentId,
            startDate: { $lte: now },
            endDate: { $gte: now }
        });
        return count > 0;
    } catch (err: any) {
        logger.error(`SubBatch lookup failed for student ${studentId}: ${err?.message ?? err}`);
        return false;
    }
}

function buildDemoClassAnswer(_firstName: string | null, inSubBatch: boolean): string {
    if (inSubBatch) {
        return [
            `Your demo class is held every Thursday. Here are two ways to join:`,
            ``,
            `1. From WhatsApp — I'll send you a reminder message here twice on Thursday: once 30 minutes before the class starts and again 15 minutes before. Each reminder has a one-tap join link — just tap it.`,
            ``,
            `2. From the student portal — open https://app.pregnancy101.in/student/extra-class. The join link for your upcoming demo class is available there as well.`,
            ``,
            `See you in class! Anything else I can help with?`
        ].join('\n');
    }
    return [
        `You don't currently have a demo class scheduled — demo classes are reserved for students who've been added to a sub-batch.`,
        ``,
        `If you'd like to attend, please reach out to our support team and they'll get you set up.`,
        ``,
        `Anything else I can help with?`
    ].join('\n');
}

// Catches "how to join live class", "how to attend class", "where is my class link",
// and similar phrasings about joining/attending sessions. Doesn't trigger on schedule
// status queries (e.g. "when is my next class") — those go through normal AI.
function isLiveClassQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;
    if (/\bhow\s+(do|to|can|should|may|might)\s+(i\s+|we\s+|you\s+)?(join|attend|enter)\s+(my\s+|the\s+|a\s+)?(live\s+)?(class|session|meeting|webinar)/.test(t)) return true;
    if (/\b(want\s+to|need\s+to|wish\s+to)\s+(join|attend)\s+(my\s+|the\s+|a\s+)?(live\s+)?(class|session|meeting|webinar)/.test(t)) return true;
    if (/\bhow\s+do\s+i\s+(get|find)\s+(the\s+)?(class|meeting|join)\s+link/.test(t)) return true;
    if (/\b(live\s+class|live\s+session)\s+(link|join|info|details)/.test(t)) return true;
    if (/\bwhere\s+(is|do\s+i\s+find)\s+(my\s+|the\s+)?(class|meeting|join)\s+(link|url)/.test(t)) return true;
    return false;
}

interface CourseWithAutomation {
    courseTitle: string;
    courseType: 'live' | 'video' | 'webinar' | 'unknown';
    isExpired: boolean;
    automationSections: Array<{
        sectionName: string;
        automationType: string | null;
        period: string | null;
        startDate: Date | null;
        endDate: Date | null;
    }>;
}

// For a renewal/access question we already fetch enrollments. This separate fetcher
// also pulls course.types + curriculum sections so we can describe live vs video flow.
async function fetchUserCoursesWithType(studentId: string): Promise<CourseWithAutomation[]> {
    try {
        const enrollments = await Enrollment.find({
            student_id: studentId,
            $or: [
                { payment_status: 'paid' },
                { payment_id: { $exists: true, $ne: null } }
            ]
        })
        .populate('course_id', 'title types')
        .lean();

        if (!enrollments || enrollments.length === 0) return [];

        const results: CourseWithAutomation[] = [];
        const today = new Date();

        for (const e of enrollments as any[]) {
            const course = e.course_id;
            if (!course) continue;

            const courseType: 'live' | 'video' | 'webinar' | 'unknown' =
                course.types === 'live' || course.types === 'video' || course.types === 'webinar' ? course.types : 'unknown';

            // Determine expired same way as elsewhere: status flag or expire_date past.
            let isExpired = false;
            if (e.status === 'inactive' || e.payment_status === 'unpaid') isExpired = true;
            if (e.expire_date) {
                const exp = new Date(e.expire_date);
                if (!isNaN(exp.getTime()) && exp.getTime() < today.getTime()) isExpired = true;
            }

            // For video courses, peek at curriculum sections to surface automation rules.
            const automationSections: CourseWithAutomation['automationSections'] = [];
            if (courseType === 'video') {
                try {
                    const curriculums = await Curriculum.find({ course_id: course._id }).select('_id').lean();
                    const curriculumIds = curriculums.map((c: any) => c._id);
                    if (curriculumIds.length > 0) {
                        const sections = await CurriculumSection.find({
                            curriculum_id: { $in: curriculumIds },
                            automation: true
                        })
                        .select('name automation_type automation_period automation_start_date automation_end_date')
                        .lean();
                        for (const s of sections as any[]) {
                            automationSections.push({
                                sectionName: s.name || 'Unnamed section',
                                automationType: s.automation_type || null,
                                period: s.automation_period || null,
                                startDate: s.automation_start_date ? new Date(s.automation_start_date) : null,
                                endDate: s.automation_end_date ? new Date(s.automation_end_date) : null
                            });
                        }
                    }
                } catch (err: any) {
                    logger.warn(`Could not fetch curriculum sections for course ${course._id}: ${err?.message ?? err}`);
                }
            }

            results.push({
                courseTitle: course.title || 'your course',
                courseType,
                isExpired,
                automationSections
            });
        }

        // De-duplicate by course title (a student could have multiple enrollments for the same course).
        const seen = new Set<string>();
        return results.filter(r => {
            if (seen.has(r.courseTitle)) return false;
            seen.add(r.courseTitle);
            return true;
        });
    } catch (err: any) {
        logger.error(`fetchUserCoursesWithType failed for student ${studentId}: ${err?.message ?? err}`);
        return [];
    }
}

function describeAutomation(automationType: string | null, period: string | null): string {
    switch (automationType) {
        case 'automatic_suggestions':
            return "You'll see a set of material options for this section, and you can pick the one that's relevant for you. Once you select, that becomes your assigned material for that section.";
        case 'video_schedules_for_trainers':
            return "The trainer controls when each video in this section becomes available. Materials unlock on their schedule.";
        case 'monthly_schedule':
            return period === 'months'
                ? "Materials are released gradually — one batch per month, starting from your enrollment date."
                : "Materials are released gradually based on a scheduled drop, starting from your enrollment date.";
        case 'webinar_schedules_for_students':
            return "You'll get the webinar link for this section right here on WhatsApp on each scheduled day — there's nothing to open in the dashboard.";
        default:
            return "Materials in this section have an automation rule — your trainer can clarify the exact timing.";
    }
}

// Focused on the question literally asked: "how to join live class".
// If user has live courses → full join instructions.
// If user has only recorded courses → brief redirect (no automation breakdown here).
// If user has both → live instructions + brief note about the recorded ones.
function buildLiveClassAnswer(_firstName: string | null, courses: CourseWithAutomation[]): string {
    if (courses.length === 0) {
        return [
            `I don't see any courses on your account yet. To join classes, you'll first need to enroll at https://app.pregnancy101.in.`,
            ``,
            `Reply with "how to purchase a course" if you'd like step-by-step instructions.`
        ].join('\n');
    }

    const liveCourses = courses.filter(c => c.courseType === 'live' && !c.isExpired);
    const videoCourses = courses.filter(c => c.courseType === 'video' && !c.isExpired);
    const expiredCourses = courses.filter(c => c.isExpired);
    const unknownTypeCourses = courses.filter(c => c.courseType === 'unknown' && !c.isExpired);

    const lines: string[] = [];

    if (liveCourses.length > 0) {
        const courseList = liveCourses.map(c => `"${c.courseTitle}"`).join(', ');
        lines.push(`For your live ${liveCourses.length === 1 ? 'course' : 'courses'} (${courseList}), there are two ways to join each session:`);
        lines.push(``);
        lines.push(`1. From the student portal — log in at https://app.pregnancy101.in/student/dashboard. When a class is starting (or already ongoing), a "Join" button appears next to it. Tap it to enter the Zoom session directly.`);
        lines.push(``);
        lines.push(`2. From the WhatsApp reminder — about 15 minutes before each class, I'll send you a reminder message here with a one-tap meeting link. Just tap that link.`);
        lines.push(``);
        lines.push(`Either path works — the meeting is the same.`);

        // If they ALSO have video courses, give a one-line acknowledgement so they
        // don't wonder why those aren't mentioned. No automation breakdown here —
        // that belongs to the recording/material question.
        if (videoCourses.length > 0) {
            const list = videoCourses.map(c => `"${c.courseTitle}"`).join(', ');
            lines.push(``);
            lines.push(`Note: your ${list} ${videoCourses.length === 1 ? 'is a recorded course' : 'are recorded courses'} with no live sessions — for those, just open the portal and watch the materials. Ask me "how to watch recorded videos" for full details.`);
        }
    } else if (videoCourses.length > 0) {
        // Only recorded courses. Keep this BRIEF — the user asked about live class.
        const list = videoCourses.map(c => `"${c.courseTitle}"`).join(', ');
        const verb = videoCourses.length === 1 ? 'is a recorded course' : 'are recorded courses';
        lines.push(`You don't have any live courses on your account right now. Your ${list} ${verb}, so there are no live sessions to attend.`);
        lines.push(``);
        lines.push(`To learn from your courses, log in at https://app.pregnancy101.in/student/dashboard and open the course. Ask me "how to watch recorded videos" if you want the full details on materials and release rules.`);
    } else if (unknownTypeCourses.length > 0) {
        const list = unknownTypeCourses.map(c => `"${c.courseTitle}"`).join(', ');
        lines.push(`I couldn't determine the format of ${list}. Please check the course page on the portal, or reply here and our team will clarify.`);
    } else if (expiredCourses.length > 0) {
        const list = expiredCourses.map(c => `"${c.courseTitle}"`).join(', ');
        lines.push(`Your ${list} ${expiredCourses.length === 1 ? 'has' : 'have'} expired, so there are no live sessions or materials available right now.`);
        lines.push(``);
        lines.push(`To regain access, renew at https://app.pregnancy101.in/student/enrolled-courses — tap "Renew Package" next to your course.`);
    }

    lines.push(``);
    lines.push(`Anything else I can help with?`);
    return lines.join('\n');
}

function buildPurchaseAnswer(_firstName: string | null): string {
    return [
        `Here's how to purchase a course on our platform:`,
        ``,
        `1. Browse courses at https://app.pregnancy101.in`,
        `2. Pick the course you're interested in and tap "Enroll Now"`,
        `3. Sign in (or create a new account)`,
        `4. On the checkout page, choose your package/duration`,
        `5. Pay via UPI, debit/credit card, or netbanking through Razorpay`,
        ``,
        `Your enrollment activates immediately after successful payment, and you can start learning right away. I'll send you a confirmation here on WhatsApp.`,
        ``,
        `Anything else I can help with?`
    ].join('\n');
}

function buildGenericPaymentAnswer(_firstName: string | null): string {
    return [
        `Here's how payments work on our platform — there are two paths depending on what you're doing.`,
        ``,
        `BUYING A NEW COURSE:`,
        `1. Browse courses at https://app.pregnancy101.in`,
        `2. Pick a course and tap "Enroll Now"`,
        `3. Sign in or create an account`,
        `4. On the checkout page, choose your package/duration`,
        `5. Pay via UPI, debit/credit card, or netbanking through Razorpay`,
        ``,
        `RENEWING AN EXISTING COURSE:`,
        `- 3 days and 1 day before your course expires, I'll send you a WhatsApp reminder here with a one-tap renewal link. Just tap that link.`,
        `- Or anytime within 7 days of expiry: open https://app.pregnancy101.in/student/enrolled-courses, find the course, and tap "Renew Now".`,
        `- After expiry: same page, tap "Renew Package".`,
        `- On the renewal page, choose how long to renew for and complete the payment.`,
        ``,
        `All payments are processed securely through Razorpay. After payment, your enrollment updates automatically and you'll get a confirmation here.`,
        ``,
        `Anything else I can help with?`
    ].join('\n');
}

interface EnrollmentSummary {
    courseTitle: string;
    expireDate: Date | null;
    daysUntilExpiry: number | null;
    isExpired: boolean;
}

// Read enrollments relevant to a renewal question. Two groups:
//   - Currently paid + active                            → "expiring soon" or "still valid"
//   - Cron has already marked inactive due to expiry     → "expired" (was paid before)
// The cron sets both status='inactive' AND payment_status='unpaid' on expiry, so a single
// status filter would hide all post-cron expired enrollments — that's the wrong message for
// a renewal question. We include both groups and let the summary builder categorise.
async function fetchUserEnrollmentSummaries(studentId: string): Promise<EnrollmentSummary[]> {
    try {
        const enrollments = await Enrollment.find({
            student_id: studentId,
            $or: [
                // Currently active + paid
                { payment_status: 'paid' },
                // Was paid before, now flipped to inactive/unpaid by the expiry cron
                { payment_id: { $exists: true, $ne: null } }
            ]
        })
        .populate('course_id', 'title')
        .lean();

        const today = new Date();
        const todayMs = today.getTime();
        const MS_PER_DAY = 1000 * 60 * 60 * 24;

        const summaries: EnrollmentSummary[] = enrollments.map((e: any) => {
            const expireDate = e.expire_date ? new Date(e.expire_date) : null;
            let daysUntilExpiry: number | null = null;
            let isExpired = false;
            // Cron-marked inactive enrollments are expired even if expire_date math
            // disagrees (e.g., a missing expire_date on an old record).
            if (e.status === 'inactive' || e.payment_status === 'unpaid') {
                isExpired = true;
            }
            if (expireDate && !isNaN(expireDate.getTime())) {
                const diffMs = expireDate.getTime() - todayMs;
                daysUntilExpiry = Math.ceil(diffMs / MS_PER_DAY);
                if (diffMs < 0) isExpired = true;
            }
            return {
                courseTitle: e.course_id?.title || 'your course',
                expireDate,
                daysUntilExpiry,
                isExpired
            };
        });

        // Sort: expired first (most overdue at top), then soonest-expiring, then no-date last.
        summaries.sort((a, b) => {
            if (a.isExpired !== b.isExpired) return a.isExpired ? -1 : 1;
            if (a.daysUntilExpiry === null) return 1;
            if (b.daysUntilExpiry === null) return -1;
            return a.daysUntilExpiry - b.daysUntilExpiry;
        });
        return summaries;
    } catch (err: any) {
        logger.error(`fetchUserEnrollmentSummaries failed for student ${studentId}: ${err?.message ?? err}`);
        return [];
    }
}

function fmtDate(d: Date | null): string {
    if (!d) return 'soon';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

const PORTAL_RENEW_URL = 'https://app.pregnancy101.in/student/enrolled-courses';

function buildRenewalAnswer(_firstName: string | null, summaries: EnrollmentSummary[]): string {
    if (summaries.length === 0) {
        return [
            `I don't see any active courses on your account.`,
            ``,
            `If you'd like to enroll, visit https://app.pregnancy101.in and browse our courses. If you think this is an error, just reply here and our team will help.`
        ].join('\n');
    }

    const expired = summaries.filter(s => s.isExpired);
    const expiringSoon = summaries.filter(s => !s.isExpired && s.daysUntilExpiry !== null && s.daysUntilExpiry <= 3);
    const stillValid = summaries.filter(s => !s.isExpired && (s.daysUntilExpiry === null || s.daysUntilExpiry > 3));

    const lines: string[] = [];

    if (expired.length > 0) {
        const list = expired.map(e => `"${e.courseTitle}"`).join(', ');
        const verb = expired.length === 1 ? 'has' : 'have';
        lines.push(`Your ${list} ${verb} expired. To renew:`);
        lines.push(`1. Open ${PORTAL_RENEW_URL}`);
        lines.push(`2. Find the expired course and tap "Renew Package"`);
        lines.push(`3. Complete payment via UPI, card, or netbanking on Razorpay`);
        lines.push(``);
        lines.push(`Your access will extend automatically once payment is confirmed, and I'll send you a confirmation here.`);
    }

    if (expiringSoon.length > 0) {
        if (lines.length > 0) lines.push(``);
        for (const e of expiringSoon) {
            const d = e.daysUntilExpiry ?? 0;
            const dayLabel = d === 0 ? 'today' : d === 1 ? 'tomorrow' : `${d} days from now`;
            lines.push(`Your "${e.courseTitle}" expires on ${fmtDate(e.expireDate)} (${dayLabel}).`);
        }
        lines.push(``);
        lines.push(`You'll receive a WhatsApp reminder with a one-tap renewal link shortly (we send reminders 3 days and 1 day before expiry). Just tap that link when it arrives — no need to do anything else.`);
        lines.push(``);
        lines.push(`To renew earlier, reply here with "renew now" and our team will send you a direct payment link.`);
    }

    if (stillValid.length > 0 && expired.length === 0 && expiringSoon.length === 0) {
        for (const s of stillValid) {
            if (s.expireDate && s.daysUntilExpiry !== null) {
                lines.push(`Good news — your "${s.courseTitle}" is valid until ${fmtDate(s.expireDate)} (${s.daysUntilExpiry} days left). No need to renew yet.`);
            } else {
                lines.push(`Your "${s.courseTitle}" is currently active.`);
            }
        }
        lines.push(``);
        lines.push(`When your course is within 3 days of expiry, I'll automatically send you a WhatsApp reminder here with a one-tap renewal link.`);
        lines.push(``);
        lines.push(`If you'd like to renew early for any reason, reply with "renew now" and our team will arrange a payment link.`);
    } else if (stillValid.length > 0) {
        // Only mention still-valid courses in passing if they're not the lead story.
        const otherList = stillValid.map(s => `"${s.courseTitle}" (valid until ${fmtDate(s.expireDate)})`).join(', ');
        lines.push(``);
        lines.push(`Your other ${stillValid.length === 1 ? 'course' : 'courses'} ${otherList} ${stillValid.length === 1 ? 'is' : 'are'} still valid — no action needed there yet.`);
    }

    lines.push(``);
    lines.push(`Anything else I can help with?`);
    return lines.join('\n');
}

// Catches small-talk, personal questions, jokes, weather, off-topic chatter.
// Returns a polite redirect introducing Pmate's scope rather than burning OpenAI
// tokens for a vague "I'm a program" answer.
function isOutOfScopeQuestion(text: string): boolean {
    const t = text.trim().toLowerCase();
    if (!t) return false;

    // Pleasantries about the bot itself.
    if (/\bhow\s+(are\s+you|r\s+u|you\s+doing|is\s+life|are\s+u)\b/.test(t)) return true;
    if (/\bwhat'?s\s+up\b|\bwhat\s+is\s+up\b|\bsup\b/.test(t)) return true;
    if (/\b(who|what)\s+are\s+you\b/.test(t)) return true;
    if (/\bwhere\s+are\s+you\s+from\b/.test(t)) return true;
    if (/\bwhat'?s?\s+your\s+(name|age)\b/.test(t)) return true;
    if (/\bare\s+you\s+(human|real|a\s+bot|an?\s+ai|a\s+person)\b/.test(t)) return true;

    // Pure thanks / acknowledgements.
    if (/^(thanks?|thank\s+you|ty|thx|ok|okay|cool|nice|great|good|got\s+it|alright|fine|noted)[\s!.,?]*$/.test(t)) return true;
    if (/\b(you'?re|youre)\s+(great|awesome|nice|the\s+best|cool)\b/.test(t)) return true;

    // Common off-topic / personal questions.
    if (/\btell\s+me\s+(a\s+)?(joke|story|riddle|poem)\b/.test(t)) return true;
    if (/\b(weather|news|stock|football|cricket|movie|song|recipe|gossip)\b/.test(t)) return true;
    if (/\b(your\s+favourite|your\s+favorite|favorite\s+(color|food|movie))\b/.test(t)) return true;
    if (/\bdo\s+you\s+(like|love|enjoy|hate|prefer)\b/.test(t)) return true;
    if (/\b(can\s+you|will\s+you)\s+(date|marry|kiss|hug|love)\b/.test(t)) return true;
    if (/^\s*(lol|lmao|haha|hehe|ok\s+thanks)[\s!.,?]*$/.test(t)) return true;

    return false;
}

function buildOutOfScopeReply(): string {
    return [
        `I'm Pmate, your Pregnancy101 assistant — I can only help with things related to your courses on this platform.`,
        ``,
        `Here's what I can do:`,
        `- Class schedule, join links, and live class info`,
        `- Demo class on Thursdays (for sub-batch students)`,
        `- Recordings — fetch any class recording by day/date`,
        `- Recorded course materials and content release rules`,
        `- Payments, renewals, and purchases`,
        `- Enrollment status`,
        ``,
        `What would you like help with?`
    ].join('\n');
}

function buildHelpReply(firstName: string | null): string {
    const greeting = firstName ? `Hi ${firstName}!` : 'Hi!';
    return [
        `${greeting} I'm Pmate, your WhatsApp assistant.`,
        '',
        "Here's what I can help you with — just ask in plain English:",
        '',
        'How-to questions (I answer instantly):',
        '- "How to join live class?" — how to attend your live sessions',
        '- "How to join thursday class?" / "demo class" — demo class join info',
        '- "How to watch recorded videos?" — accessing recordings and course materials',
        '- "How to make a payment?" — overview of buying and renewing',
        '- "How to renew my course?" — renewal options + your current status',
        '- "How to purchase a course?" — new course purchase steps',
        '',
        'Class schedule:',
        '- "When is my next class?"',
        '- "What are my classes this week?"',
        '- "Send me today\'s class link" — works when a class is starting soon',
        '',
        'Recordings (live class only, available for 36 hours):',
        '- "Today morning class recording"',
        '- "Yesterday 9 PM recording"',
        '',
        'Enrollment & payments:',
        '- "Are my courses still active?"',
        '- "Show my recent payments"',
        '',
        "You can write in any language. What would you like to know?"
    ].join('\n');
}

// Verifies Meta's X-Hub-Signature-256 header. The signature is HMAC-SHA256(rawBody, APP_SECRET).
export function verifySignature(rawBody: Buffer | string, headerSignature: string | undefined): boolean {
    const appSecret = process.env.APP_SECRET;
    if (!appSecret) {
        logger.error('APP_SECRET not set — refusing to verify webhook signature.');
        return false;
    }
    if (!headerSignature || !headerSignature.startsWith('sha256=')) return false;

    const expected = crypto
        .createHmac('sha256', appSecret)
        .update(rawBody)
        .digest('hex');
    const provided = headerSignature.slice('sha256='.length);

    const expectedBuf = Buffer.from(expected, 'hex');
    const providedBuf = Buffer.from(provided, 'hex');
    if (expectedBuf.length !== providedBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

// Meta sends an inbound message inside a deeply nested structure:
//   entry[0].changes[0].value.messages[0]
// We only care about text messages; everything else (statuses, reactions, etc.) is ignored.
interface ParsedInboundText {
    from: string;
    text: string;
    waMessageId: string;
}

export function extractInboundTextMessages(payload: any): ParsedInboundText[] {
    const results: ParsedInboundText[] = [];
    const entries = Array.isArray(payload?.entry) ? payload.entry : [];
    for (const entry of entries) {
        const changes = Array.isArray(entry?.changes) ? entry.changes : [];
        for (const change of changes) {
            const messages = Array.isArray(change?.value?.messages) ? change.value.messages : [];
            for (const msg of messages) {
                if (msg?.type === 'text' && typeof msg.text?.body === 'string' && typeof msg.from === 'string') {
                    results.push({
                        from: msg.from,
                        text: msg.text.body,
                        waMessageId: msg.id
                    });
                }
            }
        }
    }
    return results;
}

// Detects non-text messages we received (image, audio, sticker, etc.) so we can
// reply with a "text only please" nudge.
export function extractInboundNonTextSenders(payload: any): string[] {
    const senders: string[] = [];
    const entries = Array.isArray(payload?.entry) ? payload.entry : [];
    for (const entry of entries) {
        const changes = Array.isArray(entry?.changes) ? entry.changes : [];
        for (const change of changes) {
            const messages = Array.isArray(change?.value?.messages) ? change.value.messages : [];
            for (const msg of messages) {
                if (msg?.type && msg.type !== 'text' && typeof msg.from === 'string') {
                    senders.push(msg.from);
                }
            }
        }
    }
    return senders;
}

// In-memory dedupe so a Meta retry of the same message doesn't trigger two AI runs + two replies.
// 1000-item LRU is plenty for webhook volume; if process restarts we accept the at-most-once dedupe is reset.
const processedMessageIds = new Set<string>();
const MAX_DEDUPE_SIZE = 1000;

function markProcessed(messageId: string): void {
    if (processedMessageIds.size >= MAX_DEDUPE_SIZE) {
        const first = processedMessageIds.values().next().value;
        if (first !== undefined) processedMessageIds.delete(first);
    }
    processedMessageIds.add(messageId);
}

async function handleSingleMessage(msg: ParsedInboundText): Promise<void> {
    if (processedMessageIds.has(msg.waMessageId)) {
        logger.info(`Duplicate WhatsApp webhook delivery ${msg.waMessageId} — ignoring.`);
        return;
    }
    markProcessed(msg.waMessageId);

    logger.info(`WhatsApp inbound from ${msg.from}: ${msg.text}`);

    const lookup = await aiRepository.findStudentByAnyPhone(msg.from);

    // Greetings / "hi pmate" / "help" → canned capabilities reply.
    // Sent regardless of registration so unregistered senders also see what the bot does.
    if (isHelpRequest(msg.text)) {
        const firstName = lookup.success && lookup.data ? lookup.data.first_name : null;
        await sendTextMessage(msg.from, buildHelpReply(firstName));
        return;
    }

    if (!lookup.success || !lookup.data) {
        await sendTextMessage(msg.from, UNKNOWN_SENDER_REPLY);
        return;
    }

    // Out-of-scope small talk / off-topic — polite redirect identifying Pmate
    // and listing supported domains. Routed early to skip OpenAI for chit-chat.
    if (isOutOfScopeQuestion(msg.text)) {
        await sendTextMessage(msg.from, buildOutOfScopeReply());
        return;
    }

    // "How to watch recordings" → course-type-aware reply.
    // Checked before live-class question so "how to watch missed class" lands here
    // (recording) rather than the live-join handler.
    if (isRecordingHowQuestion(msg.text)) {
        const courses = await fetchUserCoursesWithType(lookup.data.studentId);
        const scope = detectRecordingScope(msg.text);
        await sendTextMessage(msg.from, buildRecordingAnswer(lookup.data.first_name, courses, scope));
        return;
    }

    // Demo / Thursday class → SubBatch-based handler. Must run before isLiveClassQuestion
    // because "how to join thursday class" matches BOTH but demo is more specific.
    if (isDemoClassQuestion(msg.text)) {
        const inSubBatch = await isStudentInActiveSubBatch(lookup.data.studentId);
        await sendTextMessage(msg.from, buildDemoClassAnswer(lookup.data.first_name, inSubBatch));
        return;
    }

    // Live-class question → course-type-aware reply (live vs recorded + automation rules).
    // Checked before payment intents because "how to join class" doesn't overlap
    // with renewal/purchase phrasings.
    if (isLiveClassQuestion(msg.text)) {
        const courses = await fetchUserCoursesWithType(lookup.data.studentId);
        await sendTextMessage(msg.from, buildLiveClassAnswer(lookup.data.first_name, courses));
        return;
    }

    // Renewal questions → enrollment-aware deterministic reply.
    // Most specific intent → checked first so mixed phrasings like
    // "how do I pay to renew" land here, not on the generic payment handler.
    if (isRenewalQuestion(msg.text)) {
        const summaries = await fetchUserEnrollmentSummaries(lookup.data.studentId);
        await sendTextMessage(msg.from, buildRenewalAnswer(lookup.data.first_name, summaries));
        return;
    }

    // Purchase questions → new-course-purchase instructions only.
    if (isPurchaseQuestion(msg.text)) {
        await sendTextMessage(msg.from, buildPurchaseAnswer(lookup.data.first_name));
        return;
    }

    // Generic "how to pay" / "payment process" → combined answer covering both flows.
    if (isGenericPaymentQuestion(msg.text)) {
        await sendTextMessage(msg.from, buildGenericPaymentAnswer(lookup.data.first_name));
        return;
    }

    // Resolve any date reference in the message (today / yesterday / weekday /
    // N days ago / "May 28" / "2026-05-26" / DD/MM/YYYY etc.) and use it to
    // look up recordings in the database. The DB's expires_at field is the truth
    // about availability — never refuse based on a guessed 36-hour rule.
    const parsedDate = parseDateReferenceFromText(msg.text);
    const isFutureOnly = parsedDate && parsedDate.getTime() > Date.now() + 24 * 60 * 60 * 1000;
    const looksLikeRecordingRequest = parsedDate !== null
        && !/\brecording/i.test(msg.text)
        && !/^\s*(when|what|is|are|do|does|why|how|tell|show)\b/i.test(msg.text)
        && msg.text.trim().length <= 100;

    if (looksLikeRecordingRequest && !isFutureOnly && parsedDate) {
        const timeHint = parseTimeHint(msg.text);
        const { matches, matchedByWeekdayFallback } = await findStudentRecordingsForRef(
            lookup.data.studentId, parsedDate, timeHint
        );
        if (matches.length > 0) {
            await sendTextMessage(msg.from, buildRecordingHitReply(matches, matchedByWeekdayFallback));
        } else {
            await sendTextMessage(msg.from, buildRecordingMissReply(msg.text));
        }
        return;
    }
    if (looksLikeRecordingRequest && isFutureOnly) {
        await sendTextMessage(msg.from, FUTURE_RECORDING_REPLY);
        return;
    }

    const askResult = await aiService.askStudent(lookup.data.phone, msg.text);
    const replyText = askResult.data?.answer?.trim() || GENERIC_FAILURE_REPLY;

    const sendResult = await sendTextMessage(msg.from, replyText);
    if (!sendResult.success) {
        logger.error(`Failed to send WhatsApp reply to ${msg.from}: ${sendResult.error}`);
    }
}

export async function processInboundWebhook(payload: any): Promise<void> {
    const textMessages = extractInboundTextMessages(payload);
    const nonTextSenders = extractInboundNonTextSenders(payload);

    await Promise.all([
        ...textMessages.map(handleSingleMessage),
        ...nonTextSenders.map(from => sendTextMessage(from, NON_TEXT_REPLY))
    ]);
}
