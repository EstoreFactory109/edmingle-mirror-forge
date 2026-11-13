import axios from "axios";
import path from "path";
import { pathToFileURL } from "url";
import { env } from "@/config/configurations";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import aiRepository from "@/repository/ai/ai.repository";
import serviceExecutor from "@/services/ai/serviceExecutor";

type StudentPortalServiceItem = {
    service_name: string;
    code_file_path: string[];
    description: string;
};

type StudentPortalServicesConfig = {
    context: string;
    services: StudentPortalServiceItem[];
};

type MatchResult = {
    service_name: string;
    code_file_path: string[];
    description: string;
    confidence: number;
    reason: string;
};

type ClassifyResult = {
    question: string;
    interpreted_question: string;
    detected_language: string;
    model_used: string;
    source: "openai" | "fallback";
    exact_match: MatchResult | null;
};

type AskResult = {
    student: { id: string; name: string } | null;
    question: string;
    interpreted_question: string;
    detected_language: string;
    matched_service: string | null;
    confidence: number;
    reason: string;
    answer: string;
    relevant_data: Record<string, unknown> | null;
    note?: string;
};

type IntelligentResponseShape = {
    answer?: string;
    relevant_data?: Record<string, unknown> | null;
};

type DateRangeExtraction = {
    has_range?: boolean;
    start_date?: string | null;
    end_date?: string | null;
    intent?: string;
};

type RecordingTemporalHint = {
    hasDetails: boolean;
    dayAnchor: "today" | "yesterday" | null;
    requestedMinutes: number | null;
    partOfDay: "morning" | "afternoon" | "evening" | "night" | null;
};

type ReframeResponseShape = {
    detected_language?: string;
    interpreted_question?: string;
};

type ClassifyResponseShape = {
    exact_match?: {
        service_name?: string;
        confidence?: number;
        reason?: string;
    };
};

type VerifyResponseShape = {
    is_match?: boolean;
    confidence?: number;
    reason?: string;
    corrected_service_name?: string;
};

class AIService {
    private cachedCatalog: StudentPortalServicesConfig | null = null;
    private readonly model = "gpt-4o-mini";

    private async loadCatalog(): Promise<StudentPortalServicesConfig> {
        if (this.cachedCatalog) {
            return this.cachedCatalog;
        }

        const configPath = path.join(process.cwd(), "student-portal-services.config.js");
        const configFileUrl = pathToFileURL(configPath).href;
        const importedModule = await import(configFileUrl);
        const loadedConfig = importedModule.default as StudentPortalServicesConfig;

        if (!loadedConfig?.services || !Array.isArray(loadedConfig.services)) {
            throw new Error("Invalid student services config format.");
        }

        this.cachedCatalog = loadedConfig;
        return loadedConfig;
    }

    private tokenize(input: string): string[] {
        return input
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, " ")
            .split(/\s+/)
            .filter(Boolean);
    }

    private async callOpenAIJSON(systemPrompt: string, userPayload: Record<string, unknown>, timeout = 20000) {
        if (!env.openaiApiKey) {
            throw new Error("OPENAI_API_KEY is missing.");
        }

        const response = await axios.post(
            "https://api.openai.com/v1/chat/completions",
            {
                model: this.model,
                temperature: 0.1,
                messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: JSON.stringify(userPayload) }
                ],
                response_format: { type: "json_object" }
            },
            {
                headers: {
                    Authorization: `Bearer ${env.openaiApiKey}`,
                    "Content-Type": "application/json"
                },
                timeout
            }
        );

        const rawContent = response.data?.choices?.[0]?.message?.content as string | undefined;
        if (!rawContent) {
            throw new Error("OpenAI returned empty content.");
        }

        return JSON.parse(rawContent) as Record<string, unknown>;
    }

    private async reframeQuestion(question: string): Promise<{ interpretedQuestion: string; detectedLanguage: string }> {
        const systemPrompt = "You are a multilingual query interpreter. Detect language and rewrite the question in clear English while preserving intent exactly.";
        const parsed = await this.callOpenAIJSON(systemPrompt, {
            instruction: "Return JSON with keys: detected_language, interpreted_question. interpreted_question must be English and concise.",
            question
        }) as ReframeResponseShape;

        const interpretedQuestion = typeof parsed.interpreted_question === "string" && parsed.interpreted_question.trim()
            ? parsed.interpreted_question.trim()
            : question.trim();

        const detectedLanguage = typeof parsed.detected_language === "string" && parsed.detected_language.trim()
            ? parsed.detected_language.trim()
            : "unknown";

        return { interpretedQuestion, detectedLanguage };
    }

    private getFallbackMatch(question: string, services: StudentPortalServiceItem[]): MatchResult | null {
        const questionTokens = new Set(this.tokenize(question));

        const scored = services.map((service) => {
            const haystack = `${service.service_name} ${service.description} ${service.code_file_path.join(" ")}`;
            const serviceTokens = this.tokenize(haystack);
            const uniqueServiceTokens = new Set(serviceTokens);
            let overlap = 0;

            questionTokens.forEach((token) => {
                if (uniqueServiceTokens.has(token)) {
                    overlap += 1;
                }
            });

            const denominator = Math.max(questionTokens.size, 1);
            const confidence = Math.min(0.95, overlap / denominator);

            return {
                service_name: service.service_name,
                code_file_path: service.code_file_path,
                description: service.description,
                confidence: Number(confidence.toFixed(3)),
                reason: overlap > 0
                    ? `Matched ${overlap} keyword(s) from your question.`
                    : "Closest semantic fallback based on catalog text."
            };
        });

        const ranked = scored.sort((a, b) => b.confidence - a.confidence);
        return ranked.length > 0 ? ranked[0] : null;
    }

    private async getOpenAIMatch(question: string, services: StudentPortalServiceItem[]): Promise<MatchResult> {
        const serviceCatalogForPrompt = services.map((service) => ({
            service_name: service.service_name,
            description: service.description,
            code_file_path: service.code_file_path
        }));

        const systemPrompt = "You are a strict service router. Choose exactly one best service for the student question.";
        const parsed = await this.callOpenAIJSON(systemPrompt, {
            instruction: "Return JSON only with key exact_match. exact_match must include: service_name, confidence (0 to 1), reason.",
            question,
            services: serviceCatalogForPrompt
        }) as ClassifyResponseShape;
        const exactMatch = parsed.exact_match;
        if (!exactMatch?.service_name) {
            throw new Error("OpenAI returned no exact_match.");
        }

        const matchedService = services.find((service) => service.service_name === exactMatch.service_name);
        if (!matchedService) {
            throw new Error("OpenAI exact_match service_name not found in catalog.");
        }

        const boundedConfidence = typeof exactMatch.confidence === "number"
            ? Math.max(0, Math.min(1, exactMatch.confidence))
            : 0.5;

        return {
            service_name: matchedService.service_name,
            code_file_path: matchedService.code_file_path,
            description: matchedService.description,
            confidence: Number(boundedConfidence.toFixed(3)),
            reason: typeof exactMatch.reason === "string" && exactMatch.reason.trim()
                ? exactMatch.reason.trim()
                : "Matched by AI classifier."
        };
    }

    private async verifyMatch(
        originalQuestion: string,
        interpretedQuestion: string,
        candidateMatch: MatchResult,
        services: StudentPortalServiceItem[]
    ): Promise<MatchResult> {
        const systemPrompt = "You are a quality auditor for service routing. Validate whether the selected service is truly the best match.";
        const parsed = await this.callOpenAIJSON(systemPrompt, {
            instruction: "Return JSON with keys: is_match (boolean), confidence (0 to 1), reason, corrected_service_name (optional).",
            original_question: originalQuestion,
            interpreted_question: interpretedQuestion,
            candidate_match: candidateMatch,
            services: services.map((service) => ({
                service_name: service.service_name,
                description: service.description
            }))
        }) as VerifyResponseShape;

        const isMatch = parsed.is_match === true;
        const verifierConfidence = typeof parsed.confidence === "number"
            ? Math.max(0, Math.min(1, parsed.confidence))
            : candidateMatch.confidence;

        if (isMatch) {
            return {
                ...candidateMatch,
                confidence: Number(verifierConfidence.toFixed(3)),
                reason: typeof parsed.reason === "string" && parsed.reason.trim()
                    ? parsed.reason.trim()
                    : candidateMatch.reason
            };
        }

        if (typeof parsed.corrected_service_name === "string" && parsed.corrected_service_name.trim()) {
            const corrected = services.find((service) => service.service_name === parsed.corrected_service_name?.trim());
            if (corrected) {
                return {
                    service_name: corrected.service_name,
                    code_file_path: corrected.code_file_path,
                    description: corrected.description,
                    confidence: Number(verifierConfidence.toFixed(3)),
                    reason: typeof parsed.reason === "string" && parsed.reason.trim()
                        ? parsed.reason.trim()
                        : "Verifier corrected the matched service."
                };
            }
        }

        return candidateMatch;
    }

    // Schedules from the executor only carry day_of_week (0-6) + start/end time.
    // The LLM is unreliable at converting day_of_week into an absolute date, so
    // we compute the next occurrence deterministically here and attach it.
    // After this, the LLM only has to *read* next_occurrence_date — not derive it.
    private attachNextOccurrenceDates(rawData: unknown): unknown {
        const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
        const { day: currentDow, nowMinutes } = this.getISTNow();
        const todayISO = this.getISTTodayISO();
        const today = this.parseISODate(todayISO);
        if (!today) return rawData;

        const enrich = (s: any) => {
            if (!s || typeof s.day_of_week !== "number") return s;
            const startMinutes = this.toMinutes(s.start_time || "");
            const endMinutes = this.toMinutes(s.end_time || "");
            let daysUntil = (s.day_of_week - currentDow + 7) % 7;
            if (daysUntil === 0 && endMinutes !== null && nowMinutes >= endMinutes) {
                // Today's class has ended — next occurrence is one week out.
                daysUntil = 7;
            }
            const next = new Date(today);
            next.setUTCDate(next.getUTCDate() + daysUntil);
            const isOngoing =
                daysUntil === 0 &&
                startMinutes !== null &&
                endMinutes !== null &&
                startMinutes <= nowMinutes &&
                nowMinutes <= endMinutes;
            return {
                ...s,
                next_occurrence_date: this.formatISODate(next),
                next_occurrence_day_name: dayNames[next.getUTCDay()],
                days_until: daysUntil,
                is_ongoing: isOngoing
            };
        };

        const data = rawData as any;
        if (!data || typeof data !== "object") return data;

        const out: any = { ...data };
        if (Array.isArray(data.schedules)) out.schedules = data.schedules.map(enrich);
        if (Array.isArray(data.upcomingMeetings)) out.upcomingMeetings = data.upcomingMeetings.map(enrich);
        return out;
    }

    private async generateIntelligentResponse(
        question: string,
        interpretedQuestion: string,
        matchedService: string,
        rawData: unknown
    ): Promise<{ answer: string; relevant_data: Record<string, unknown> | null }> {
        const now = new Date();
        const istOffset = 5.5 * 60 * 60 * 1000;
        const istNow = new Date(now.getTime() + istOffset);
        const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
        const currentDay = istNow.getUTCDay();
        const currentTime = `${String(istNow.getUTCHours()).padStart(2, "0")}:${String(istNow.getUTCMinutes()).padStart(2, "0")}`;
        const currentDateStr = istNow.toISOString().split("T")[0];

        const enrichedData = this.attachNextOccurrenceDates(rawData);

        const systemPrompt = `You are an intelligent student assistant for an education platform. Your job is to analyze the student's question and the fetched data, then provide an accurate, helpful answer.

CONTEXT:
- Current IST date: ${currentDateStr}
- Current IST time: ${currentTime}
- Current day: ${dayNames[currentDay]} (day_of_week index: ${currentDay})
- Day mapping: 0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday

DATE / DAY RULES — VERY IMPORTANT:
- Every schedule entry already has these PRE-COMPUTED fields: next_occurrence_date (YYYY-MM-DD), next_occurrence_day_name, days_until, is_ongoing.
- ALWAYS use next_occurrence_date and next_occurrence_day_name VERBATIM. NEVER derive a date yourself from day_of_week — you WILL get it wrong.
- For "next class" / "upcoming class": pick the schedule with the smallest days_until and report its next_occurrence_date + next_occurrence_day_name.
- For "today's class": pick the schedule where days_until == 0.
- For "tomorrow's class": pick days_until == 1.

STATUS RULES FOR MEETING/CLASS QUERIES:
- If is_ongoing is true -> status "ongoing"
- Else if days_until == 0 -> status "upcoming_today" (current time is before start_time) OR "completed_today" (after end_time)
- Else -> status "upcoming"

STRICT RULES FOR LINKS (VERY IMPORTANT - FOLLOW EXACTLY):
- NEVER include zoom_join_url or any meeting link in the answer or relevant_data UNLESS the student's question contains words like "link", "join link", "meeting link", "class link", "zoom link", "meet link", "google meet link", "URL", or "join". (zoom_join_url holds the class meeting link whether the class runs on Zoom or Google Meet.)
- Questions like "when is my next class", "what is my upcoming class", "tell me my schedule", "class details", "class timing" do NOT ask for a link. Do NOT provide any link for these.
- If the student asks for a link (detected by keywords above):
  - If zoom_join_url exists and is non-empty and class is ongoing or upcoming_today -> provide the link directly
  - If zoom_join_url exists but class is not today or not soon -> provide link but mention when the class is
  - If zoom_join_url is null/undefined/empty -> say "Meeting link has not been generated yet. It will be available closer to class time."
- If the class already ended today -> say "This class has already ended for today. Your next session is on [next day]."

RESPONSE FORMAT:
- answer: A concise, helpful natural language response addressing ONLY what the student asked. Be specific with times and days. ALWAYS mention: course name, batch/class name, and schedule timing when such data exists. NEVER include links unless the student explicitly asked for one.
- relevant_data: A structured object with the most relevant extracted fields (class_title, course, day, start_time, end_time, status, next_class_day). ONLY include zoom_join_url field if the student explicitly asked for a link. Set relevant_data to null if no meaningful data to extract.

Return JSON with keys: answer, relevant_data`;

        try {
            const parsed = await this.callOpenAIJSON(systemPrompt, {
                student_question: question,
                interpreted_question: interpretedQuestion,
                matched_service: matchedService,
                fetched_data: enrichedData
            }, 30000) as IntelligentResponseShape;

            const answer = typeof parsed.answer === "string" && parsed.answer.trim()
                ? parsed.answer.trim()
                : "I found your data but couldn't generate a specific answer. Please check the relevant data below.";

            const relevantData = parsed.relevant_data && typeof parsed.relevant_data === "object"
                ? parsed.relevant_data
                : null;

            return { answer, relevant_data: relevantData };
        } catch (error) {
            logger.error(`generateIntelligentResponse failed: ${error}`);
            return {
                answer: "I retrieved your data but encountered an issue generating a detailed response. Please try again.",
                relevant_data: null
            };
        }
    }

    private toMinutes(time: string): number | null {
        if (!time || typeof time !== "string" || !time.includes(":")) {
            return null;
        }
        const [h, m] = time.split(":").map((part) => Number(part));
        if (Number.isNaN(h) || Number.isNaN(m)) {
            return null;
        }
        return (h * 60) + m;
    }

    private getISTNow() {
        const now = new Date();
        const istOffsetMs = 5.5 * 60 * 60 * 1000;
        const istNow = new Date(now.getTime() + istOffsetMs);
        const day = istNow.getUTCDay();
        const hours = istNow.getUTCHours();
        const minutes = istNow.getUTCMinutes();
        return {
            day,
            nowMinutes: (hours * 60) + minutes
        };
    }

    private getISTTodayISO(): string {
        const now = new Date();
        const istOffsetMs = 5.5 * 60 * 60 * 1000;
        const istNow = new Date(now.getTime() + istOffsetMs);
        return istNow.toISOString().split("T")[0];
    }

    private parseISODate(dateStr: string): Date | null {
        const date = new Date(`${dateStr}T00:00:00Z`);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    private formatISODate(date: Date): string {
        return date.toISOString().split("T")[0];
    }

    private dayNameFromISO(dateStr: string): string {
        const d = this.parseISODate(dateStr);
        if (!d) {
            return "Unknown";
        }
        const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
        return dayNames[d.getUTCDay()];
    }

    private async extractDateRangeFromQuestion(question: string, interpretedQuestion: string): Promise<{ startDate: string; endDate: string } | null> {
        const today = this.getISTTodayISO();
        const prompt = `You extract date range intent for class schedule queries.
- Today in IST is ${today}
- Return JSON with: has_range (boolean), start_date (YYYY-MM-DD or null), end_date (YYYY-MM-DD or null), intent
- Handle phrases like: next week, this week, today, tomorrow, this month, date ranges like "7th May to 12th May"
- If no clear date range is requested, set has_range=false and null dates
- If only one exact date is requested, set start_date=end_date
- Never guess invalid dates.`;

        try {
            const parsed = await this.callOpenAIJSON(prompt, {
                question,
                interpreted_question: interpretedQuestion
            }) as DateRangeExtraction;

            if (!parsed.has_range || !parsed.start_date || !parsed.end_date) {
                return null;
            }

            const start = this.parseISODate(parsed.start_date);
            const end = this.parseISODate(parsed.end_date);
            if (!start || !end) {
                return null;
            }

            if (start.getTime() > end.getTime()) {
                return { startDate: parsed.end_date, endDate: parsed.start_date };
            }

            return { startDate: parsed.start_date, endDate: parsed.end_date };
        } catch (error) {
            logger.error(`Date range extraction failed: ${error}`);
            return null;
        }
    }

    private buildDateRangeScheduleResponse(rawData: unknown, startDate: string, endDate: string, includeLink: boolean) {
        const source = rawData as {
            schedules?: Array<{
                day_of_week?: number;
                start_time?: string;
                end_time?: string;
                batch_id?: { title?: string; zoom_join_url?: string | null; course_id?: { title?: string } };
            }>;
            upcomingMeetings?: Array<{
                day_of_week?: number;
                start_time?: string;
                end_time?: string;
                batch_id?: { title?: string; zoom_join_url?: string | null; course_id?: { title?: string } };
            }>;
        };

        const schedules = Array.isArray(source?.schedules)
            ? source.schedules
            : (Array.isArray(source?.upcomingMeetings) ? source.upcomingMeetings : []);

        const start = this.parseISODate(startDate);
        const end = this.parseISODate(endDate);
        if (!start || !end) {
            return {
                answer: "I could not parse the requested date range.",
                relevant_data: null as Record<string, unknown> | null
            };
        }

        const occurrences: Array<Record<string, unknown>> = [];
        const cursor = new Date(start);
        while (cursor.getTime() <= end.getTime()) {
            const cursorDay = cursor.getUTCDay();
            const cursorISO = this.formatISODate(cursor);

            schedules.forEach((schedule) => {
                if (typeof schedule.day_of_week !== "number" || schedule.day_of_week !== cursorDay) {
                    return;
                }
                const item: Record<string, unknown> = {
                    date: cursorISO,
                    day: this.dayNameFromISO(cursorISO),
                    course: schedule.batch_id?.course_id?.title || null,
                    batch: schedule.batch_id?.title || null,
                    start_time: schedule.start_time || null,
                    end_time: schedule.end_time || null
                };
                if (includeLink) {
                    item.zoom_join_url = schedule.batch_id?.zoom_join_url || null;
                }
                occurrences.push(item);
            });
            cursor.setUTCDate(cursor.getUTCDate() + 1);
        }

        occurrences.sort((a, b) => {
            const dateCmp = String(a.date).localeCompare(String(b.date));
            if (dateCmp !== 0) {
                return dateCmp;
            }
            return String(a.start_time || "").localeCompare(String(b.start_time || ""));
        });

        if (occurrences.length === 0) {
            return {
                answer: `I could not find any classes scheduled between ${startDate} and ${endDate}.`,
                relevant_data: {
                    date_range: { start_date: startDate, end_date: endDate },
                    classes: []
                } as Record<string, unknown>
            };
        }

        const scheduleLines = occurrences.map((item, index) => {
            const day = String(item.day || "");
            const date = String(item.date || "");
            const course = String(item.course || "N/A");
            const batch = String(item.batch || "N/A");
            const startTime = String(item.start_time || "N/A");
            const endTime = String(item.end_time || "N/A");
            return `${index + 1}. ${day}, ${date}: ${course} | ${batch} | ${startTime} - ${endTime}`;
        });

        const answer = `I found ${occurrences.length} class schedule(s) between ${startDate} and ${endDate}.\n${scheduleLines.join("\n")}`;

        return {
            answer,
            relevant_data: {
                date_range: { start_date: startDate, end_date: endDate },
                classes: occurrences
            } as Record<string, unknown>
        };
    }

    private isLinkRequest(question: string): boolean {
        const q = question.toLowerCase();
        return q.includes("link")
            || q.includes("meeting link")
            || q.includes("class link")
            || q.includes("join link")
            || q.includes("zoom link")
            || q.includes("meet link")
            || q.includes("google meet")
            || q.includes("join");
    }

    private isRecordingIntent(question: string, interpretedQuestion: string, matchedService: string): boolean {
        if (matchedService === "Student Recordings Library") {
            return true;
        }
        const q = `${question} ${interpretedQuestion}`.toLowerCase();
        return q.includes("recording") || q.includes("recorded class") || q.includes("session video");
    }

    private extractRecordingHint(question: string, interpretedQuestion: string): RecordingTemporalHint {
        const text = `${question} ${interpretedQuestion}`.toLowerCase();
        const dayAnchor: "today" | "yesterday" | null = text.includes("yesterday")
            ? "yesterday"
            : (text.includes("today") ? "today" : null);

        const partOfDay: "morning" | "afternoon" | "evening" | "night" | null =
            text.includes("morning") ? "morning"
                : text.includes("afternoon") ? "afternoon"
                    : text.includes("evening") ? "evening"
                        : text.includes("night") ? "night"
                            : null;

        let requestedMinutes: number | null = null;
        const timeMatch = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
        if (timeMatch) {
            let hour = Number(timeMatch[1]);
            const mins = Number(timeMatch[2] || "0");
            const meridiem = timeMatch[3];
            if (meridiem === "pm" && hour < 12) {
                hour += 12;
            }
            if (meridiem === "am" && hour === 12) {
                hour = 0;
            }
            requestedMinutes = (hour * 60) + mins;
        }

        const hasDetails = dayAnchor !== null || partOfDay !== null || requestedMinutes !== null;
        return { hasDetails, dayAnchor, requestedMinutes, partOfDay };
    }

    private getISTDateAndTimeParts(dateInput: string | Date): { isoDate: string; minutes: number } | null {
        const d = new Date(dateInput);
        if (Number.isNaN(d.getTime())) {
            return null;
        }
        const istOffsetMs = 5.5 * 60 * 60 * 1000;
        const ist = new Date(d.getTime() + istOffsetMs);
        const isoDate = ist.toISOString().split("T")[0];
        return { isoDate, minutes: (ist.getUTCHours() * 60) + ist.getUTCMinutes() };
    }

    private parseStartMinutesFromBatchTiming(batchTiming: string | null | undefined): number | null {
        if (!batchTiming) {
            return null;
        }
        const lower = batchTiming.toLowerCase();
        const match = lower.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/);
        if (!match) {
            return null;
        }
        let hour = Number(match[1]);
        const mins = Number(match[2] || "0");
        const meridiem = match[3];
        if (meridiem === "pm" && hour < 12) {
            hour += 12;
        }
        if (meridiem === "am" && hour === 12) {
            hour = 0;
        }
        return (hour * 60) + mins;
    }

    private resolveRecordingQuery(
        question: string,
        interpretedQuestion: string,
        rawData: unknown
    ): { handled: boolean; answer: string; relevant_data: Record<string, unknown> | null } {
        const data = rawData as { recordings?: Array<Record<string, unknown>> };
        const recordings = Array.isArray(data?.recordings) ? data.recordings : [];
        const expiredMessage = "Your recording link has expired. Please contact support.";

        if (recordings.length === 0) {
            return { handled: true, answer: expiredMessage, relevant_data: null };
        }

        const hint = this.extractRecordingHint(question, interpretedQuestion);
        if (!hint.hasDetails) {
            return {
                handled: true,
                answer: "Please tell me which class recording you need (for example: today morning class, yesterday 9 PM, or today 10 AM).",
                relevant_data: null
            };
        }

        const today = this.getISTTodayISO();
        const todayDate = this.parseISODate(today)!;
        const yesterdayDate = new Date(todayDate);
        yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
        const yesterdayISO = this.formatISODate(yesterdayDate);

        const filtered = recordings.filter((item) => {
            const recordedAt = item.recordedAt as string | Date | undefined;
            const timeParts = recordedAt ? this.getISTDateAndTimeParts(recordedAt) : null;
            const batchTimingStart = this.parseStartMinutesFromBatchTiming(item.batchTiming as string | undefined);
            const classMinutes = batchTimingStart ?? timeParts?.minutes ?? null;

            if (hint.dayAnchor === "today" && (!timeParts || timeParts.isoDate !== today)) {
                return false;
            }
            if (hint.dayAnchor === "yesterday" && (!timeParts || timeParts.isoDate !== yesterdayISO)) {
                return false;
            }

            if (hint.partOfDay && classMinutes !== null) {
                const inMorning = classMinutes >= 300 && classMinutes < 720;
                const inAfternoon = classMinutes >= 720 && classMinutes < 1020;
                const inEvening = classMinutes >= 1020 && classMinutes < 1260;
                const inNight = classMinutes >= 1260 || classMinutes < 300;
                if (
                    (hint.partOfDay === "morning" && !inMorning) ||
                    (hint.partOfDay === "afternoon" && !inAfternoon) ||
                    (hint.partOfDay === "evening" && !inEvening) ||
                    (hint.partOfDay === "night" && !inNight)
                ) {
                    return false;
                }
            }

            if (hint.requestedMinutes !== null && classMinutes !== null) {
                if (Math.abs(classMinutes - hint.requestedMinutes) > 90) {
                    return false;
                }
            }

            return true;
        });

        if (filtered.length === 0) {
            return { handled: true, answer: expiredMessage, relevant_data: null };
        }

        if (filtered.length > 1) {
            return {
                handled: true,
                answer: "I found multiple recordings matching your request. Please specify the class more precisely (for example exact time, course, or batch).",
                relevant_data: {
                    possible_matches: filtered.slice(0, 5).map((r) => ({
                        course: r.courseName || null,
                        batch: r.batchName || null,
                        schedule: r.batchTiming || null,
                        recordedAt: r.recordedAt || null
                    }))
                }
            };
        }

        const match = filtered[0];
        const recordingLink = (match.recordingLink as string | null | undefined) || null;
        if (!recordingLink) {
            return { handled: true, answer: expiredMessage, relevant_data: null };
        }

        return {
            handled: true,
            answer: `Here is your recording for course ${String(match.courseName || "N/A")}, batch ${String(match.batchName || "N/A")}, scheduled ${String(match.batchTiming || "N/A")}: ${recordingLink}`,
            relevant_data: {
                course: match.courseName || null,
                batch: match.batchName || null,
                schedule: match.batchTiming || null,
                recordedAt: match.recordedAt || null,
                expiresAt: match.expiresAt || null,
                recordingLink
            }
        };
    }

    private resolveMeetingLinkSupport(rawData: unknown): { handled: boolean; answer: string; relevant_data: Record<string, unknown> | null } {
        const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
        const source = rawData as {
            schedules?: Array<{
                day_of_week?: number;
                start_time?: string;
                end_time?: string;
                batch_id?: { title?: string; zoom_join_url?: string | null; course_id?: { title?: string } };
            }>;
            upcomingMeetings?: Array<{
                day_of_week?: number;
                start_time?: string;
                end_time?: string;
                batch_id?: { title?: string; zoom_join_url?: string | null; course_id?: { title?: string } };
            }>;
        };

        const schedules = Array.isArray(source?.schedules)
            ? source.schedules
            : (Array.isArray(source?.upcomingMeetings) ? source.upcomingMeetings : []);

        if (schedules.length === 0) {
            return {
                handled: true,
                answer: "I could not find any scheduled classes for you right now.",
                relevant_data: null
            };
        }

        const { day: currentDay, nowMinutes } = this.getISTNow();

        const enriched = schedules
            .map((schedule) => {
                const startMinutes = this.toMinutes(schedule.start_time || "");
                const endMinutes = this.toMinutes(schedule.end_time || "");
                return { schedule, startMinutes, endMinutes };
            })
            .filter((item) => item.startMinutes !== null && item.endMinutes !== null && typeof item.schedule.day_of_week === "number");

        const ongoing = enriched.find((item) =>
            item.schedule.day_of_week === currentDay &&
            item.startMinutes! <= nowMinutes &&
            nowMinutes <= item.endMinutes!
        );

        if (ongoing) {
            const link = ongoing.schedule.batch_id?.zoom_join_url || null;
            const relevantData = {
                class_title: ongoing.schedule.batch_id?.title || null,
                course: ongoing.schedule.batch_id?.course_id?.title || null,
                day: dayNames[currentDay],
                start_time: ongoing.schedule.start_time || null,
                end_time: ongoing.schedule.end_time || null,
                status: "ongoing",
                zoom_join_url: link
            };

            if (link) {
                return {
                    handled: true,
                    answer: `Your class is currently ongoing for course ${ongoing.schedule.batch_id?.course_id?.title || "N/A"}, batch ${ongoing.schedule.batch_id?.title || "N/A"}, scheduled ${dayNames[currentDay]} ${ongoing.schedule.start_time} - ${ongoing.schedule.end_time}. Here is your meeting link: ${link}`,
                    relevant_data: relevantData
                };
            }

            return {
                handled: true,
                answer: `Your class is currently ongoing for course ${ongoing.schedule.batch_id?.course_id?.title || "N/A"}, batch ${ongoing.schedule.batch_id?.title || "N/A"}, scheduled ${dayNames[currentDay]} ${ongoing.schedule.start_time} - ${ongoing.schedule.end_time}. The meeting link has not been generated yet.`,
                relevant_data: relevantData
            };
        }

        const upcomingToday = enriched
            .filter((item) =>
                item.schedule.day_of_week === currentDay &&
                item.startMinutes! > nowMinutes
            )
            .sort((a, b) => a.startMinutes! - b.startMinutes!);

        const in15 = upcomingToday.find((item) => (item.startMinutes! - nowMinutes) <= 15);
        const in30 = upcomingToday.find((item) => (item.startMinutes! - nowMinutes) <= 30);
        const target = in15 || in30 || null;

        if (target) {
            const link = target.schedule.batch_id?.zoom_join_url || null;
            const delta = target.startMinutes! - nowMinutes;
            const windowLabel = delta <= 15 ? "next 15 minutes" : "next 30 minutes";
            const relevantData = {
                class_title: target.schedule.batch_id?.title || null,
                course: target.schedule.batch_id?.course_id?.title || null,
                day: dayNames[currentDay],
                start_time: target.schedule.start_time || null,
                end_time: target.schedule.end_time || null,
                status: "upcoming",
                starts_in_minutes: delta,
                zoom_join_url: link
            };

            if (link) {
                return {
                    handled: true,
                    answer: `Your upcoming class is for course ${target.schedule.batch_id?.course_id?.title || "N/A"}, batch ${target.schedule.batch_id?.title || "N/A"}, scheduled ${dayNames[currentDay]} ${target.schedule.start_time} - ${target.schedule.end_time} (in about ${delta} minutes). Here is your meeting link: ${link}`,
                    relevant_data: relevantData
                };
            }

            return {
                handled: true,
                answer: `Your upcoming class is for course ${target.schedule.batch_id?.course_id?.title || "N/A"}, batch ${target.schedule.batch_id?.title || "N/A"}, scheduled ${dayNames[currentDay]} ${target.schedule.start_time} - ${target.schedule.end_time} (in about ${delta} minutes). The meeting link has not been generated yet.`,
                relevant_data: relevantData
            };
        }

        const completedToday = enriched
            .filter((item) => item.schedule.day_of_week === currentDay && item.endMinutes! < nowMinutes)
            .sort((a, b) => b.endMinutes! - a.endMinutes!)[0];

        if (completedToday) {
            return {
                handled: true,
                answer: `Your class is already over for today: course ${completedToday.schedule.batch_id?.course_id?.title || "N/A"}, batch ${completedToday.schedule.batch_id?.title || "N/A"}, scheduled ${dayNames[currentDay]} ${completedToday.schedule.start_time} - ${completedToday.schedule.end_time}.`,
                relevant_data: {
                    class_title: completedToday.schedule.batch_id?.title || null,
                    course: completedToday.schedule.batch_id?.course_id?.title || null,
                    day: dayNames[currentDay],
                    start_time: completedToday.schedule.start_time || null,
                    end_time: completedToday.schedule.end_time || null,
                    status: "completed_today"
                }
            };
        }

        return {
            handled: true,
            answer: "I could not find any ongoing class or class in the next 30 minutes. Please check your upcoming schedule.",
            relevant_data: null
        };
    }

    askStudent = async (phone: string, question: string) => {
        try {
            const normalizedPhone = phone.trim();
            const normalizedQuestion = question.trim();

            if (!normalizedPhone || !normalizedQuestion) {
                return new serviceResponse<AskResult>(false, 400, "Phone and question are required.", {
                    student: null,
                    question: normalizedQuestion,
                    interpreted_question: "",
                    detected_language: "unknown",
                    matched_service: null,
                    confidence: 0,
                    reason: "",
                    answer: "",
                    relevant_data: null
                });
            }

            const studentLookup = await aiRepository.getStudentByPhone(normalizedPhone);
            if (!studentLookup.success || !studentLookup.data) {
                return new serviceResponse<AskResult>(false, 404, studentLookup.message, {
                    student: null,
                    question: normalizedQuestion,
                    interpreted_question: "",
                    detected_language: "unknown",
                    matched_service: null,
                    confidence: 0,
                    reason: "Student not found with provided phone number.",
                    answer: "No student account found with this phone number.",
                    relevant_data: null
                });
            }

            const { studentId, first_name, last_name } = studentLookup.data;

            const classifyResponse = await this.classifyStudentQuestion(normalizedQuestion);
            if (!classifyResponse.success || !classifyResponse.data?.exact_match) {
                return new serviceResponse<AskResult>(false, 422, "Could not determine the correct service for this question.", {
                    student: { id: studentId, name: `${first_name} ${last_name}` },
                    question: normalizedQuestion,
                    interpreted_question: classifyResponse.data?.interpreted_question || normalizedQuestion,
                    detected_language: classifyResponse.data?.detected_language || "unknown",
                    matched_service: null,
                    confidence: 0,
                    reason: "AI could not confidently match a service.",
                    answer: "I couldn't understand what you're asking for. Could you please rephrase your question?",
                    relevant_data: null
                });
            }

            const { exact_match, interpreted_question, detected_language } = classifyResponse.data;

            const executionResult = await serviceExecutor.execute(exact_match.service_name, studentId);

            if (executionResult.note && !executionResult.data) {
                return new serviceResponse<AskResult>(true, 200, "Query resolved successfully.", {
                    student: { id: studentId, name: `${first_name} ${last_name}` },
                    question: normalizedQuestion,
                    interpreted_question,
                    detected_language,
                    matched_service: exact_match.service_name,
                    confidence: exact_match.confidence,
                    reason: exact_match.reason,
                    answer: executionResult.note,
                    relevant_data: null,
                    note: executionResult.note
                });
            }

            if (this.isRecordingIntent(normalizedQuestion, interpreted_question, exact_match.service_name)) {
                const recordingResult = this.resolveRecordingQuery(
                    normalizedQuestion,
                    interpreted_question,
                    executionResult.data
                );
                if (recordingResult.handled) {
                    return new serviceResponse<AskResult>(true, 200, "Query resolved successfully.", {
                        student: { id: studentId, name: `${first_name} ${last_name}` },
                        question: normalizedQuestion,
                        interpreted_question,
                        detected_language,
                        matched_service: exact_match.service_name,
                        confidence: exact_match.confidence,
                        reason: exact_match.reason,
                        answer: recordingResult.answer,
                        relevant_data: recordingResult.relevant_data
                    });
                }
            }

            const includeLink = this.isLinkRequest(normalizedQuestion);
            const dateRange = await this.extractDateRangeFromQuestion(normalizedQuestion, interpreted_question);
            if (dateRange && executionResult.data) {
                const ranged = this.buildDateRangeScheduleResponse(
                    executionResult.data,
                    dateRange.startDate,
                    dateRange.endDate,
                    includeLink
                );
                return new serviceResponse<AskResult>(true, 200, "Query resolved successfully.", {
                    student: { id: studentId, name: `${first_name} ${last_name}` },
                    question: normalizedQuestion,
                    interpreted_question,
                    detected_language,
                    matched_service: exact_match.service_name,
                    confidence: exact_match.confidence,
                    reason: exact_match.reason,
                    answer: ranged.answer,
                    relevant_data: ranged.relevant_data
                });
            }

            if (this.isLinkRequest(normalizedQuestion)) {
                const supportResult = this.resolveMeetingLinkSupport(executionResult.data);
                if (supportResult.handled) {
                    return new serviceResponse<AskResult>(true, 200, "Query resolved successfully.", {
                        student: { id: studentId, name: `${first_name} ${last_name}` },
                        question: normalizedQuestion,
                        interpreted_question: interpreted_question,
                        detected_language: detected_language,
                        matched_service: exact_match.service_name,
                        confidence: exact_match.confidence,
                        reason: exact_match.reason,
                        answer: supportResult.answer,
                        relevant_data: supportResult.relevant_data
                    });
                }
            }

            const intelligentResponse = await this.generateIntelligentResponse(
                normalizedQuestion,
                interpreted_question,
                exact_match.service_name,
                executionResult.data
            );

            return new serviceResponse<AskResult>(true, 200, "Query resolved successfully.", {
                student: { id: studentId, name: `${first_name} ${last_name}` },
                question: normalizedQuestion,
                interpreted_question,
                detected_language,
                matched_service: exact_match.service_name,
                confidence: exact_match.confidence,
                reason: exact_match.reason,
                answer: intelligentResponse.answer,
                relevant_data: intelligentResponse.relevant_data
            });
        } catch (error) {
            logger.error(`askStudent failed: ${error}`);
            return new serviceResponse<AskResult>(false, 500, "Failed to process student query.", {
                student: null,
                question,
                interpreted_question: question,
                detected_language: "unknown",
                matched_service: null,
                confidence: 0,
                reason: "Internal error occurred.",
                answer: "Something went wrong while processing your question. Please try again.",
                relevant_data: null
            });
        }
    };

    classifyStudentQuestion = async (question: string) => {
        try {
            const normalizedQuestion = question.trim();
            if (!normalizedQuestion) {
                return new serviceResponse<ClassifyResult>(false, 400, "Question is required.", {
                    question: "",
                    interpreted_question: "",
                    detected_language: "unknown",
                    model_used: this.model,
                    source: "fallback",
                    exact_match: null
                });
            }

            const catalog = await this.loadCatalog();
            const services = catalog.services;
            let interpretedQuestion = normalizedQuestion;
            let detectedLanguage = "unknown";

            let exactMatch: MatchResult | null = null;
            let source: "openai" | "fallback" = "openai";

            try {
                const reframed = await this.reframeQuestion(normalizedQuestion);
                interpretedQuestion = reframed.interpretedQuestion;
                detectedLanguage = reframed.detectedLanguage;

                const initialMatch = await this.getOpenAIMatch(interpretedQuestion, services);
                exactMatch = await this.verifyMatch(normalizedQuestion, interpretedQuestion, initialMatch, services);
            } catch (aiError) {
                logger.error(`AI classification failed. Falling back to keyword match: ${aiError}`);
                source = "fallback";
                exactMatch = this.getFallbackMatch(normalizedQuestion, services);
            }

            return new serviceResponse<ClassifyResult>(true, 200, "Service matches resolved successfully.", {
                question: normalizedQuestion,
                interpreted_question: interpretedQuestion,
                detected_language: detectedLanguage,
                model_used: this.model,
                source,
                exact_match: exactMatch
            });
        } catch (error) {
            logger.error(`Failed to classify student question: ${error}`);
            return new serviceResponse<ClassifyResult>(false, 500, "Failed to classify question.", {
                question,
                interpreted_question: question,
                detected_language: "unknown",
                model_used: this.model,
                source: "fallback",
                exact_match: null
            });
        }
    };
}

export default AIService;
