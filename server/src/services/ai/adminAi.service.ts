import axios from "axios";
import path from "path";
import { pathToFileURL } from "url";
import crypto from "crypto";
import { env } from "@/config/configurations";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import adminServiceExecutor from "@/services/ai/adminServiceExecutor";

// ── Types ──────────────────────────────────────────────────────────────────────

type EndpointDef = { method: string; path: string; body?: string };

type AdminServiceItem = {
    service_name: string;
    code_file_path: string[];
    description: string;
    endpoints?: Record<string, EndpointDef>;
};

type AdminServicesConfig = {
    context: string;
    apiBasePath: string;
    services: AdminServiceItem[];
};

type MatchResult = {
    service_name: string;
    description: string;
    confidence: number;
    reason: string;
    endpoints?: Record<string, EndpointDef>;
};

type ClassifyResult = {
    question: string;
    interpreted_question: string;
    detected_language: string;
    model_used: string;
    source: "openai" | "fallback";
    exact_match: MatchResult | null;
};

type ExtractedAction = {
    operation: string;
    endpoint_key: string;
    params: Record<string, unknown>;
    missing_required_fields: string[];
    clarification_needed: boolean;
    clarification_message?: string;
};

export type ActionPlan = {
    actionId: string;
    adminId: string;
    serviceName: string;
    operation: string;
    endpoint: EndpointDef;
    endpointKey: string;
    params: Record<string, unknown>;
    description: string;
    createdAt: Date;
};

type ActionPlanResult = {
    type: "action_plan";
    question: string;
    interpreted_question: string;
    matched_service: string;
    action: {
        actionId: string;
        operation: string;
        endpoint: EndpointDef;
        params: Record<string, unknown>;
        description: string;
    };
};

type ReadResult = {
    type: "answer";
    question: string;
    interpreted_question: string;
    matched_service: string;
    answer: string;
    relevant_data: Record<string, unknown> | null;
};

type FieldSchema = {
    label: string;
    type: string;
    placeholder?: string;
    value?: string;
};

type ClarificationResult = {
    type: "clarification";
    question: string;
    interpreted_question: string;
    matched_service: string;
    message: string;
    missing_fields: string[];
    field_schema: FieldSchema[];
    provided_params: Record<string, unknown>;
    endpoint_key: string;
    operation: string;
};

type NextStep = {
    label: string;
    prompt: string;
};

type ExecutionResult = {
    question: string;
    matched_service: string;
    operation: string;
    answer: string;
    relevant_data: Record<string, unknown> | null;
    next_steps?: NextStep[];
    auto_next_prompt?: string;
    disambiguation?: {
        field: string;
        candidates: { id: string; label: string }[];
        actionId: string;
    };
};

type AskResponse = ActionPlanResult | ReadResult | ClarificationResult;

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

// ── Service ────────────────────────────────────────────────────────────────────

const ACTION_PLAN_TTL_MS = 5 * 60 * 1000;

class AdminAIService {
    private cachedCatalog: AdminServicesConfig | null = null;
    private readonly model = "gpt-4o-mini";
    private pendingActions = new Map<string, ActionPlan>();
    private cleanupTimers = new Map<string, ReturnType<typeof setTimeout>>();

    // ── Catalog ────────────────────────────────────────────────────────────────

    private async loadCatalog(): Promise<AdminServicesConfig> {
        if (this.cachedCatalog) return this.cachedCatalog;

        const configPath = path.join(process.cwd(), "admin-portal-services.config.js");
        const configFileUrl = pathToFileURL(configPath).href;
        const importedModule = await import(configFileUrl);
        const loaded = importedModule.default as AdminServicesConfig;

        if (!loaded?.services || !Array.isArray(loaded.services)) {
            throw new Error("Invalid admin services config format.");
        }

        this.cachedCatalog = loaded;
        return loaded;
    }

    // ── OpenAI helper ──────────────────────────────────────────────────────────

    private async callOpenAIJSON(
        systemPrompt: string,
        userPayload: Record<string, unknown>,
        timeout = 20000,
        maxRetries = 3,
    ): Promise<Record<string, unknown>> {
        if (!env.openaiApiKey) throw new Error("OPENAI_API_KEY is missing.");

        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                const response = await axios.post(
                    "https://api.openai.com/v1/chat/completions",
                    {
                        model: this.model,
                        temperature: 0.1,
                        messages: [
                            { role: "system", content: systemPrompt },
                            { role: "user", content: JSON.stringify(userPayload) },
                        ],
                        response_format: { type: "json_object" },
                    },
                    {
                        headers: {
                            Authorization: `Bearer ${env.openaiApiKey}`,
                            "Content-Type": "application/json",
                        },
                        timeout,
                    },
                );

                const raw = response.data?.choices?.[0]?.message?.content as string | undefined;
                if (!raw) throw new Error("OpenAI returned empty content.");
                return JSON.parse(raw) as Record<string, unknown>;
            } catch (err: any) {
                const status = err?.response?.status;
                if (status === 429) {
                    const errBody = err?.response?.data?.error?.message || err?.response?.data?.message || "";
                    const isQuotaExhausted = /quota|billing|exceeded|insufficient/i.test(errBody);

                    if (isQuotaExhausted) {
                        logger.error(`[OpenAI] Quota/billing issue: ${errBody}`);
                        throw new Error("OpenAI API quota exhausted. Please check your billing at https://platform.openai.com/account/billing");
                    }

                    if (attempt < maxRetries) {
                        const headerRetry = Number(err?.response?.headers?.["retry-after"]);
                        const backoff = headerRetry > 0 ? headerRetry : (5 * 2 ** attempt);
                        logger.warn(`[OpenAI] Rate limited (429). Detail: ${errBody}. Retrying in ${backoff}s (attempt ${attempt + 1}/${maxRetries})`);
                        await new Promise((r) => setTimeout(r, backoff * 1000));
                        continue;
                    }
                    logger.error(`[OpenAI] Rate limit exhausted after ${maxRetries} retries. Detail: ${errBody}`);
                    throw new Error("AI service is temporarily busy. Please wait a moment and try again.");
                }
                throw err;
            }
        }
        throw new Error("AI service request failed after retries.");
    }

    // ── Question reframing ─────────────────────────────────────────────────────

    private isLikelyEnglish(text: string): boolean {
        const asciiChars = text.replace(/[^a-zA-Z0-9\s.,!?'"@#$%&()\-:;/]/g, "");
        return asciiChars.length / Math.max(text.length, 1) > 0.85;
    }

    private async reframeQuestion(question: string): Promise<{ interpretedQuestion: string; detectedLanguage: string }> {
        if (this.isLikelyEnglish(question)) {
            return { interpretedQuestion: question.trim(), detectedLanguage: "english" };
        }

        const systemPrompt =
            "You are a multilingual query interpreter. Detect language and rewrite the question in clear English while preserving intent exactly.";
        const parsed = (await this.callOpenAIJSON(systemPrompt, {
            instruction:
                "Return JSON with keys: detected_language, interpreted_question. interpreted_question must be English and concise.",
            question,
        })) as ReframeResponseShape;

        return {
            interpretedQuestion:
                typeof parsed.interpreted_question === "string" && parsed.interpreted_question.trim()
                    ? parsed.interpreted_question.trim()
                    : question.trim(),
            detectedLanguage:
                typeof parsed.detected_language === "string" && parsed.detected_language.trim()
                    ? parsed.detected_language.trim()
                    : "unknown",
        };
    }

    // ── Service classification ─────────────────────────────────────────────────

    private tokenize(input: string): string[] {
        return input
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, " ")
            .split(/\s+/)
            .filter(Boolean);
    }

    private getFallbackMatch(question: string, services: AdminServiceItem[]): MatchResult | null {
        const questionTokens = new Set(this.tokenize(question));
        const scored = services.map((s) => {
            const haystack = `${s.service_name} ${s.description} ${s.code_file_path.join(" ")}`;
            const serviceTokens = new Set(this.tokenize(haystack));
            let overlap = 0;
            questionTokens.forEach((t) => { if (serviceTokens.has(t)) overlap += 1; });
            const confidence = Math.min(0.95, overlap / Math.max(questionTokens.size, 1));
            return {
                service_name: s.service_name,
                description: s.description,
                confidence: Number(confidence.toFixed(3)),
                reason: overlap > 0 ? `Matched ${overlap} keyword(s).` : "Closest semantic fallback.",
                endpoints: s.endpoints,
            };
        });
        scored.sort((a, b) => b.confidence - a.confidence);
        return scored.length > 0 ? scored[0] : null;
    }

    private async getOpenAIMatch(question: string, services: AdminServiceItem[]): Promise<MatchResult> {
        const catalog = services.map((s) => ({
            service_name: s.service_name,
            description: s.description,
            endpoints: s.endpoints ? Object.keys(s.endpoints) : [],
        }));

        const systemPrompt = `You are a strict service router for an admin portal. Choose exactly one best service for the admin's question.

CRITICAL role synonym rules:
- "student", "user", "client", "learner" → Learner and User Management
- "teacher", "trainer", "guide", "instructor" → Trainer and Admin User Management
- Example: "edit the client's email" → Learner and User Management
- Example: "change teacher password" → Trainer and Admin User Management
- If the question is about changing email/phone/name/password but does NOT mention student/trainer/user/client/teacher/guide/instructor, do NOT guess — the system will ask the admin to pick student or trainer first.

CRITICAL disambiguation rules for hierarchical entities:
- "Create/add a CURRICULUM for/in a course" → Curriculum Management
- "Create/add a SECTION in/for a curriculum" → Section Management (NOT Curriculum Management)
- "Create/add a MATERIAL in/for/to a section" → Material Management (NOT Section Management)
- "Create/add a BATCH for a course" → Batch Management (NOT Course Management)
- "Create/add a SCHEDULE for a batch" → Batch Schedule Management (NOT Batch Management)
- The key word is what entity is being CREATED, not what parent it belongs to.

CRITICAL automation rules:
- "set up automation" / "configure automation" / "automate section" / "enable automation" → Section Automation and Drip (endpoint: updateAutomation)
- "disable automation" / "remove automation" / "turn off automation" / "stop automation" → Section Automation and Drip (endpoint: disableAutomation)
- If the user says "automate" in context of a section, always pick Section Automation and Drip, NOT Section Management.

CRITICAL material schedule date rules:
- "set schedule date" / "set visibility date" / "configure schedule date" / "set material schedule" → Material Management (endpoint: setScheduleDate)
- When user mentions "schedule date" or "visibility date" for materials, always use Material Management::setScheduleDate, NOT Material Management::update or Section Automation and Drip.
- "set monthly schedule date" / "set display date for student" / "monthly schedule for student" → Material Management (endpoint: setMonthlyScheduleDate)
- When user mentions "monthly schedule" for a student or per-student dates, always use Material Management::setMonthlyScheduleDate.

CRITICAL enrollment edit rules:
- "edit enrollment" / "update enrollment" / "change enrollment status or payment" → Enrollment Lifecycle Management (endpoint: updateEnrollment)
- NOT Manual Enrollment (that is only for creating new enrollments).`;
        const parsed = (await this.callOpenAIJSON(systemPrompt, {
            instruction:
                "Return JSON with key exact_match containing: service_name, confidence (0 to 1), reason.",
            question,
            services: catalog,
        })) as ClassifyResponseShape;

        const exactMatch = parsed.exact_match;
        if (!exactMatch?.service_name) throw new Error("OpenAI returned no exact_match.");

        const matched = services.find((s) => s.service_name === exactMatch.service_name);
        if (!matched) throw new Error("OpenAI exact_match service_name not found in catalog.");

        const confidence =
            typeof exactMatch.confidence === "number" ? Math.max(0, Math.min(1, exactMatch.confidence)) : 0.5;

        return {
            service_name: matched.service_name,
            description: matched.description,
            confidence: Number(confidence.toFixed(3)),
            reason:
                typeof exactMatch.reason === "string" && exactMatch.reason.trim()
                    ? exactMatch.reason.trim()
                    : "Matched by AI classifier.",
            endpoints: matched.endpoints,
        };
    }

    private async verifyMatch(
        originalQuestion: string,
        interpretedQuestion: string,
        candidate: MatchResult,
        services: AdminServiceItem[],
    ): Promise<MatchResult> {
        const systemPrompt =
            "You are a quality auditor for service routing. Validate whether the selected service is the best match.";
        const parsed = (await this.callOpenAIJSON(systemPrompt, {
            instruction:
                "Return JSON with keys: is_match (boolean), confidence (0 to 1), reason, corrected_service_name (optional).",
            original_question: originalQuestion,
            interpreted_question: interpretedQuestion,
            candidate_match: candidate,
            services: services.map((s) => ({ service_name: s.service_name, description: s.description })),
        })) as VerifyResponseShape;

        const isMatch = parsed.is_match === true;
        const verifierConfidence =
            typeof parsed.confidence === "number" ? Math.max(0, Math.min(1, parsed.confidence)) : candidate.confidence;

        if (isMatch) {
            return {
                ...candidate,
                confidence: Number(verifierConfidence.toFixed(3)),
                reason:
                    typeof parsed.reason === "string" && parsed.reason.trim()
                        ? parsed.reason.trim()
                        : candidate.reason,
            };
        }

        if (typeof parsed.corrected_service_name === "string" && parsed.corrected_service_name.trim()) {
            const corrected = services.find((s) => s.service_name === parsed.corrected_service_name?.trim());
            if (corrected) {
                return {
                    service_name: corrected.service_name,
                    description: corrected.description,
                    confidence: Number(verifierConfidence.toFixed(3)),
                    reason:
                        typeof parsed.reason === "string" && parsed.reason.trim()
                            ? parsed.reason.trim()
                            : "Verifier corrected the matched service.",
                    endpoints: corrected.endpoints,
                };
            }
        }

        return candidate;
    }

    // ── Parameter extraction ───────────────────────────────────────────────────

    private static readonly REQUIRED_FIELDS: Record<string, Record<string, { label: string; type: string; placeholder?: string; optional?: boolean; showWhen?: { field: string; value: string | string[] } }[]>> = {
        "Course Management": {
            create: [
                { label: "Title", type: "text", placeholder: "e.g. Advanced React" },
                { label: "Description", type: "textarea", placeholder: "Brief course description" },
                { label: "Duration (hours)", type: "number", placeholder: "e.g. 10" },
                { label: "Status", type: "select:draft,published", placeholder: "draft or published" },
                { label: "Type", type: "select:live,video", placeholder: "live or video" },
            ],
        },
        "Category Management": {
            create: [
                { label: "Name", type: "text", placeholder: "e.g. Programming" },
                { label: "Description", type: "text", placeholder: "Category description" },
            ],
        },
        "Curriculum Management": {
            create: [
                { label: "Name", type: "text", placeholder: "e.g. React Curriculum" },
                { label: "Course Name", type: "text", placeholder: "e.g. Advanced React" },
            ],
        },
        "Section Management": {
            create: [
                { label: "Title", type: "text", placeholder: "e.g. Introduction" },
                { label: "Course Name", type: "text", placeholder: "e.g. Advanced React" },
                { label: "Curriculum Name", type: "text", placeholder: "e.g. React Curriculum" },
            ],
        },
        "Material Management": {
            create: [
                { label: "Title", type: "text", placeholder: "e.g. Lesson 1 Video" },
                { label: "Course Name", type: "text", placeholder: "e.g. Advanced React" },
                { label: "Curriculum Name", type: "text", placeholder: "e.g. React Curriculum" },
                { label: "Section Name", type: "text", placeholder: "e.g. Introduction" },
                { label: "Description", type: "textarea", placeholder: "Material description", optional: true },
                { label: "Type", type: "select:video,document,quiz,assignment,reading,exercise,other", placeholder: "Select material type" },
                { label: "URL", type: "text", placeholder: "https://example.com", optional: true },
                { label: "Content", type: "textarea", placeholder: "Text content", optional: true },
                { label: "Display", type: "select:all,trainer,student,none", placeholder: "Who can see this" },
                { label: "Is Required", type: "select:yes,no", placeholder: "Is this material required?" },
                { label: "Schedule Date", type: "date", placeholder: "YYYY-MM-DD (for video schedule automation)", optional: true },
            ],
            update: [
                { label: "Material Name", type: "text", placeholder: "e.g. Lesson 1 Video" },
                { label: "Course Name", type: "text", placeholder: "e.g. Advanced React" },
                { label: "Curriculum Name", type: "text", placeholder: "e.g. React Curriculum" },
                { label: "Section Name", type: "text", placeholder: "e.g. Introduction" },
                { label: "Schedule Date", type: "date", placeholder: "YYYY-MM-DD (visibility date)", optional: true },
                { label: "Title", type: "text", placeholder: "New title", optional: true },
                { label: "Description", type: "textarea", placeholder: "New description", optional: true },
                { label: "URL", type: "text", placeholder: "https://example.com", optional: true },
                { label: "Display", type: "select:all,trainer,student,none", placeholder: "Who can see this", optional: true },
            ],
            setScheduleDate: [
                { label: "Material Name", type: "text", placeholder: "e.g. Lesson 1 Video" },
                { label: "Course Name", type: "text", placeholder: "e.g. Advanced React" },
                { label: "Curriculum Name", type: "text", placeholder: "e.g. React Curriculum" },
                { label: "Section Name", type: "text", placeholder: "e.g. Introduction" },
                { label: "Schedule Date", type: "date", placeholder: "YYYY-MM-DD" },
            ],
            setMonthlyScheduleDate: [
                { label: "Student Name", type: "text", placeholder: "e.g. John Doe or john@example.com" },
                { label: "Course Name", type: "text", placeholder: "e.g. Advanced React" },
                { label: "Curriculum Name", type: "text", placeholder: "e.g. React Curriculum" },
                { label: "Section Name", type: "text", placeholder: "e.g. Introduction" },
                { label: "Display Date", type: "date", placeholder: "YYYY-MM-DD" },
            ],
        },
        "Section Automation and Drip": {
            updateAutomation: [
                { label: "Course Name", type: "text", placeholder: "e.g. Advanced React" },
                { label: "Curriculum Name", type: "text", placeholder: "e.g. React Curriculum" },
                { label: "Section Name", type: "text", placeholder: "e.g. Introduction" },
                { label: "Automation Type", type: "select:automatic_suggestions,video_schedules_for_trainers,monthly_schedule,webinar_schedules_for_students", placeholder: "Select automation type" },
                { label: "Period", type: "select:days,months", placeholder: "Select period", optional: true, showWhen: { field: "Automation Type", value: "automatic_suggestions" } },
                { label: "Start Day", type: "select:Sunday,Monday,Tuesday,Wednesday,Thursday,Friday,Saturday", placeholder: "Select start day", optional: true, showWhen: { field: "Period", value: "days" } },
                { label: "End Day", type: "select:Sunday,Monday,Tuesday,Wednesday,Thursday,Friday,Saturday", placeholder: "Select end day", optional: true, showWhen: { field: "Period", value: "days" } },
                { label: "Start Date", type: "date", placeholder: "YYYY-MM-DD", optional: true, showWhen: { field: "Period", value: "months" } },
                { label: "End Date", type: "date", placeholder: "YYYY-MM-DD", optional: true, showWhen: { field: "Period", value: "months" } },
            ],
            disableAutomation: [
                { label: "Course Name", type: "text", placeholder: "e.g. Advanced React" },
                { label: "Curriculum Name", type: "text", placeholder: "e.g. React Curriculum" },
                { label: "Section Name", type: "text", placeholder: "e.g. Introduction" },
            ],
        },
        "Batch Management": {
            create: [
                { label: "Title", type: "text", placeholder: "e.g. January Batch" },
                { label: "Course Name", type: "text", placeholder: "e.g. Advanced React" },
                { label: "Start Date", type: "date", placeholder: "YYYY-MM-DD" },
                { label: "End Date", type: "date", placeholder: "YYYY-MM-DD" },
            ],
        },
        "Batch Schedule Management": {
            create: [
                { label: "Batch Name", type: "text", placeholder: "e.g. January Batch" },
                { label: "Day of Week", type: "number", placeholder: "0=Sun, 1=Mon, ..., 6=Sat" },
                { label: "Start Time", type: "text", placeholder: "e.g. 09:00" },
                { label: "End Time", type: "text", placeholder: "e.g. 10:00" },
            ],
        },
        "Sub-Batch Management": {
            create: [
                { label: "Title", type: "text", placeholder: "e.g. Group A" },
                { label: "Batch Name", type: "text", placeholder: "e.g. January Batch" },
            ],
        },
        "Supplementary and Extra Classes": {
            create: [
                { label: "Title", type: "text", placeholder: "e.g. Doubt Clearing Session" },
                { label: "Date", type: "date", placeholder: "YYYY-MM-DD" },
                { label: "Start Time", type: "text", placeholder: "e.g. 14:00" },
                { label: "End Time", type: "text", placeholder: "e.g. 15:00" },
            ],
        },
        "Learner and User Management": {
            createStudent: [
                { label: "First Name", type: "text", placeholder: "e.g. John" },
                { label: "Email", type: "text", placeholder: "e.g. john@example.com" },
            ],
            updateStudent: [
                { label: "Student Email", type: "search:student", placeholder: "Enter student email to identify" },
                { label: "First Name", type: "text", placeholder: "New first name", optional: true },
                { label: "Last Name", type: "text", placeholder: "New last name", optional: true },
                { label: "New Email", type: "text", placeholder: "New email address", optional: true },
                { label: "Phone", type: "text", placeholder: "New phone number", optional: true },
            ],
        },
        "Trainer and Admin User Management": {
            createTrainer: [
                { label: "First Name", type: "text", placeholder: "e.g. Dr. Smith" },
                { label: "Email", type: "text", placeholder: "e.g. smith@example.com" },
            ],
            updateTrainer: [
                { label: "Trainer Email", type: "text", placeholder: "Enter trainer email to identify" },
                { label: "First Name", type: "text", placeholder: "New first name", optional: true },
                { label: "Last Name", type: "text", placeholder: "New last name", optional: true },
                { label: "New Email", type: "text", placeholder: "New email address", optional: true },
                { label: "Phone", type: "text", placeholder: "New phone number", optional: true },
                { label: "New Password", type: "text", placeholder: "New password (min 8 chars)", optional: true },
            ],
            changeTrainerPassword: [
                { label: "Trainer Email", type: "text", placeholder: "Enter trainer email to identify" },
                { label: "New Password", type: "text", placeholder: "New password (min 8 chars)" },
            ],
            createAdmin: [
                { label: "First Name", type: "text", placeholder: "e.g. Admin" },
                { label: "Email", type: "text", placeholder: "e.g. admin@example.com" },
                { label: "Password", type: "text", placeholder: "Min 8 characters" },
            ],
        },
        "Manual Enrollment": {
            createEnrollment: [
                { label: "Student Name", type: "search:student", placeholder: "Search student by name or email" },
                { label: "Course Name", type: "search:course", placeholder: "Search for a course by name" },
                { label: "Status", type: "select:pending,active,completed,cancelled,suspended,inactive", placeholder: "Select status" },
                { label: "Payment Status", type: "select:pending,paid,failed,refunded,unpaid", placeholder: "Select payment status" },
                { label: "Expire Date", type: "date", placeholder: "YYYY-MM-DD", optional: true },
            ],
        },
        "Enrollment Lifecycle Management": {
            updateEnrollment: [
                { label: "Student Name", type: "search:student", placeholder: "Search student by name, email, or phone" },
                { label: "Course Name", type: "search:course", placeholder: "Search for a course by name" },
                { label: "Status", type: "select:pending,active,completed,cancelled,suspended,inactive", placeholder: "Select status", optional: true },
                { label: "Payment Status", type: "select:pending,paid,failed,refunded,unpaid", placeholder: "Select payment status", optional: true },
                { label: "Expire Date", type: "date", placeholder: "YYYY-MM-DD", optional: true },
            ],
        },
    };

    private getRequiredFieldsForService(serviceName: string, endpointKey: string): { label: string; type: string; placeholder?: string; optional?: boolean; showWhen?: { field: string; value: string | string[] } }[] {
        return AdminAIService.REQUIRED_FIELDS[serviceName]?.[endpointKey] || [];
    }

    private async extractActionParameters(
        question: string,
        interpretedQuestion: string,
        matchedService: MatchResult,
    ): Promise<ExtractedAction> {
        const endpointDescriptions = matchedService.endpoints
            ? Object.entries(matchedService.endpoints).map(([key, ep]) => ({
                  key,
                  method: ep.method,
                  path: ep.path,
                  body: (ep as any).body,
              }))
            : [];

        const requiredFieldsByEndpoint: Record<string, string[]> = {};
        if (AdminAIService.REQUIRED_FIELDS[matchedService.service_name]) {
            for (const [epKey, fields] of Object.entries(AdminAIService.REQUIRED_FIELDS[matchedService.service_name])) {
                requiredFieldsByEndpoint[epKey] = fields.map((f) => f.label);
            }
        }

        const systemPrompt = `You are a parameter extractor for an admin portal AI assistant.

Given the admin's question and the matched service with its available endpoints, determine:
1. Which endpoint/operation the admin wants (create, update, delete, list, etc.)
2. Extract all parameters from the question that the endpoint needs

REQUIRED FIELDS PER ENDPOINT (these MUST be present for write operations):
${JSON.stringify(requiredFieldsByEndpoint, null, 2)}

STRICT RULES:
- For "create" operations: check every required field. If ANY required field is missing from the question, you MUST set clarification_needed=true and list ALL missing fields in missing_required_fields.
- For "update" operations: the entity name or title is required, plus the fields to update. Use the entity's name/title, NOT its MongoDB ObjectId.
- For "delete" operations: the entity name or title is required. Use the entity's name/title, NOT its MongoDB ObjectId.
- For "list"/"get" operations: extract filter parameters; these are lenient (no required fields).
- NEVER invent or assume values the admin didn't provide. Only extract what's explicitly stated.
- ALWAYS use human-readable names instead of ObjectIds. The system will resolve names to IDs automatically.
  - For courses: use "course_name" (e.g. {"course_name": "Advanced React"})
  - For batches: use "batch_name" (e.g. {"batch_name": "January Batch"})
  - For categories: use "category_name" (e.g. {"category_name": "Programming"})
  - For curricula: use "curriculum_name" (e.g. {"curriculum_name": "React Curriculum"})
  - For sections: use "section_name" (e.g. {"section_name": "Introduction"})
  - For students/trainers: use "student_name"/"trainer_name" or "student_email"/"trainer_email"
  - For the entity being updated/deleted itself, use "name" or "title" param with the entity's name.
- NEVER ask the admin for MongoDB ObjectIds. Always ask for names/titles instead.
- IMPORTANT: Extract parent entity references from context. Examples:
  - "Add curriculum in temp course" → extract course_name: "temp course"
  - "Create section in React Curriculum" → extract curriculum_name: "React Curriculum"  
  - "Add material to Introduction section" → extract section_name: "Introduction"
  - "Create batch for Advanced React" → extract course_name: "Advanced React"
  - Phrases like "in", "for", "to", "of", "under" followed by an entity name indicate a parent reference.
- For "Section Automation and Drip" service:
  - "set up / configure / enable automation" → endpoint_key: "updateAutomation"
  - "disable / remove / turn off automation" → endpoint_key: "disableAutomation"
  - "add automation to X" / "automate X" / "enable automation on X" → extract section_name: "X"
  - Extract automation_type if mentioned (automatic_suggestions, video_schedules_for_trainers, monthly_schedule, webinar_schedules_for_students)
  - Extract period, start_day, end_day, start_date, end_date if provided
  - Extract course_name, curriculum_name, section_name from context
  - IMPORTANT: For video_schedules_for_trainers, monthly_schedule and webinar_schedules_for_students, ONLY section_name, course_name, curriculum_name, and automation_type are needed. Do NOT list period, start_day, end_day, start_date, end_date as missing for these types.
- For "Material Management" when setting schedule dates / visibility dates:
  - "set schedule date" / "set visibility date for material X" → endpoint_key: "setScheduleDate"
  - Extract schedule_date as YYYY-MM-DD format
  - Extract material_name and parent context (section_name, curriculum_name, course_name) if provided
  - When user says "set schedule date for materials in section X", extract section_name and prompt for material name and date via endpoint_key: "setScheduleDate"
- For "Material Management" when setting monthly schedule dates (per-student display dates):
  - "set monthly schedule" / "set display date for student X" / "set monthly schedule date" → endpoint_key: "setMonthlyScheduleDate"
  - Extract student_name ONLY if a REAL person name or email is explicitly given (e.g. "for John Doe", "for john@email.com"). Generic phrases like "for a student", "for another student", "for student" are NOT student names — leave student_name empty and mark it as missing.
  - Extract section_name, course_name, curriculum_name, display_date from context
  - Only the FIRST material's date needs to be set; subsequent materials are auto-scheduled monthly.
  - This is different from setScheduleDate — setMonthlyScheduleDate is per-student, setScheduleDate is per-material.
- ROLE SYNONYMS (use these to decide which service to route to):
  - "student", "user", "client", "learner" → Learner and User Management
  - "teacher", "trainer", "guide", "instructor" → Trainer and Admin User Management
  Example: "change the email of a client" → Learner and User Management::updateStudent
  Example: "update teacher phone" → Trainer and Admin User Management::updateTrainer
  - If the prompt changes email/phone/name/password but does NOT say student OR trainer (or synonyms), list "User Type" in missing_required_fields and set clarification_needed=true. Do NOT default to student or trainer.
  - When "User Type: student" or "user_type: student" appears in the question, route to Learner and User Management::updateStudent.
  - When "User Type: trainer" or "user_type: trainer" appears, route to Trainer and Admin User Management::updateTrainer.
- For "Learner and User Management":
  - "edit student" / "update student info" / "change student email/phone/name" / "edit user" / "update client" → endpoint_key: "updateStudent"
  - Extract student_name (or student_email) to identify which student. Then extract the new values (first_name, last_name, new_email, phone).
  - Student Name is required to identify the student. At least one field to update must be provided or clarified.
  - IMPORTANT pattern: "change email from X to Y" / "change email of X to Y" / "update email from X to Y":
    X is the OLD email that IDENTIFIES the student → set student_name = X (or student_email = X)
    Y is the NEW email value → set new_email = Y
    In this case Student Name IS provided (via the old email), so do NOT mark it as missing.
  - Similarly for phone: "change phone from X to Y" / "change phone of X to Y":
    X is the OLD phone that IDENTIFIES the student → set student_phone = X
    Y is the NEW phone value → set phone = Y
    In this case Student Name IS provided (via the old phone), so do NOT mark it as missing.
  - Users can be identified by name, email, OR phone number. All three are valid identifiers.
  - IMPORTANT: Use the correct param key based on the type of identifier:
    - Name → student_name
    - Email → student_email
    - Phone number (digits only) → student_phone
    Do NOT put a phone number in student_name or an email in student_name. Use the specific key.
  - CRITICAL: When the user wants to update name/first_name/last_name, a name alone is NOT a reliable identifier (it could match multiple people or be confused with the new value). In this case, you MUST ask for the student's email as the unique identifier. Set student_email as missing and clarification_needed=true. Example: "change name of Ankan to Ankit" → extract first_name="Ankit", but mark Student Name as missing and ask for email to identify the student.
- For "Trainer and Admin User Management":
  - "edit trainer" / "update trainer info" / "change trainer email/phone/name" → endpoint_key: "updateTrainer"
  - "change trainer password" / "reset trainer password" → endpoint_key: "changeTrainerPassword"
  - Extract trainer_name (or trainer_email) to identify which trainer. Then extract the new values (first_name, last_name, new_email, phone, new_password).
  - Trainer Name is required to identify the trainer.
  - IMPORTANT pattern: "change email from X to Y" / "change email of X to Y":
    X = old email identifying the trainer → set trainer_name = X (or trainer_email = X)
    Y = new email → set new_email = Y
    In this case Trainer Name IS provided, so do NOT mark it as missing.
  - Similarly for phone: "change phone from X to Y" → trainer_phone = X, phone = Y
  - Trainers can be identified by name, email, OR phone number.
  - Use the correct param key: name → trainer_name, email → trainer_email, phone → trainer_phone.
  - CRITICAL: When updating a trainer's name, a name alone is NOT a reliable identifier. Ask for the trainer's email as the unique identifier instead.
- For "Enrollment Lifecycle Management":
  - "edit enrollment" / "update enrollment" / "change enrollment status/payment/expiry" → endpoint_key: "updateEnrollment"
  - Requires student (name/email/phone) AND course name to identify which enrollment to edit.
  - Editable fields (same as admin edit popup): status, payment_status, expire_date.
  - If the admin only says "edit enrollment" without student/course, mark Student Name and Course Name as missing.
  - If student and course are known but no field to update is given, mark Status, Payment Status, and Expire Date as missing (clarification_needed=true).
- Only list a field in missing_required_fields if it is TRULY not mentioned anywhere in the question.

Return JSON with keys:
- operation: the action type (create, update, delete, list, get, trigger, etc.)
- endpoint_key: which endpoint from the service to use
- params: extracted parameters as a flat object (only values explicitly provided)
- missing_required_fields: array of field labels that are required but NOT provided by the admin
- clarification_needed: boolean (true if any required field is missing)
- clarification_message: a friendly message asking the admin to provide the missing fields`;

        const parsed = (await this.callOpenAIJSON(
            systemPrompt,
            {
                question,
                interpreted_question: interpretedQuestion,
                service_name: matchedService.service_name,
                service_description: matchedService.description,
                endpoints: endpointDescriptions,
                required_fields: requiredFieldsByEndpoint,
            },
            25000,
        )) as Record<string, unknown>;

        return {
            operation: typeof parsed.operation === "string" ? parsed.operation : "unknown",
            endpoint_key: typeof parsed.endpoint_key === "string" ? parsed.endpoint_key : "",
            params: parsed.params && typeof parsed.params === "object" ? (parsed.params as Record<string, unknown>) : {},
            missing_required_fields: Array.isArray(parsed.missing_required_fields)
                ? (parsed.missing_required_fields as string[])
                : [],
            clarification_needed: parsed.clarification_needed === true,
            clarification_message:
                typeof parsed.clarification_message === "string" ? parsed.clarification_message : undefined,
        };
    }

    // ── Intelligent response for read queries ──────────────────────────────────

    private async generateReadResponse(
        question: string,
        interpretedQuestion: string,
        matchedService: string,
        rawData: unknown,
    ): Promise<{ answer: string; relevant_data: Record<string, unknown> | null }> {
        const systemPrompt = `You are an intelligent admin assistant for an education platform.
Analyze the admin's question and the fetched data, then provide an accurate, helpful answer.

RULES:
- Be concise and actionable
- Format numbers, dates, and lists clearly
- If the data is a list, summarize count and key details
- If no data found, say so clearly
- Return JSON with keys: answer (string), relevant_data (object or null)`;

        try {
            const parsed = await this.callOpenAIJSON(
                systemPrompt,
                {
                    admin_question: question,
                    interpreted_question: interpretedQuestion,
                    matched_service: matchedService,
                    fetched_data: rawData,
                },
                30000,
            );

            return {
                answer:
                    typeof parsed.answer === "string" && parsed.answer.trim()
                        ? parsed.answer.trim()
                        : "Data retrieved but could not generate a summary.",
                relevant_data:
                    parsed.relevant_data && typeof parsed.relevant_data === "object"
                        ? (parsed.relevant_data as Record<string, unknown>)
                        : null,
            };
        } catch (error) {
            logger.error(`generateReadResponse failed: ${error}`);
            return { answer: "Retrieved data but failed to generate a response. Please try again.", relevant_data: null };
        }
    }

    private generateExecutionSummary(
        serviceName: string,
        operation: string,
        params: Record<string, unknown>,
        result: unknown,
    ): string {
        const rd = result && typeof result === "object" ? result as Record<string, any> : {};
        const inner = rd.course || rd.curriculum || rd.batch || rd.section || rd.student || rd.trainer || rd;
        const name = this.extractName([inner, params], ["title", "name", "first_name", "student_name", "trainer_name"], "");
        const entity = serviceName.replace(/ Management| and Drip/g, "").trim().toLowerCase();

        const opVerbs: Record<string, string> = {
            create: "created", update: "updated", delete: "deleted",
            updateAutomation: "enabled automation on",
            disableAutomation: "disabled automation on",
            setScheduleDate: "set the schedule date for",
            setMonthlyScheduleDate: "set the monthly schedule for",
            createEnrollment: "enrolled", createStudent: "created",
            updateStudent: "updated student info for",
            updateTrainer: "updated trainer info for",
            changeTrainerPassword: "changed password for",
            updateEnrollment: "updated enrollment for",
        };
        const verb = opVerbs[operation] || `completed ${operation} on`;

        if (name) return `Successfully ${verb} ${entity} '${name}'.`;
        return `Successfully ${verb} the ${entity}.`;
    }

    private generateActionDescription(
        serviceName: string,
        operation: string,
        params: Record<string, unknown>,
    ): string {
        const paramSummary = Object.entries(params)
            .filter(([, v]) => v !== null && v !== undefined && v !== "")
            .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
            .join(", ");
        return `${operation.charAt(0).toUpperCase() + operation.slice(1)} via ${serviceName}${paramSummary ? ` (${paramSummary})` : ""}`;
    }

    // ── Action plan store ──────────────────────────────────────────────────────

    private storeActionPlan(plan: ActionPlan): void {
        this.pendingActions.set(plan.actionId, plan);
        const timer = setTimeout(() => {
            this.pendingActions.delete(plan.actionId);
            this.cleanupTimers.delete(plan.actionId);
        }, ACTION_PLAN_TTL_MS);
        this.cleanupTimers.set(plan.actionId, timer);
    }

    private retrieveActionPlan(actionId: string, adminId: string): ActionPlan | null {
        const plan = this.pendingActions.get(actionId);
        if (!plan) return null;
        if (plan.adminId !== adminId) return null;
        return plan;
    }

    private consumeActionPlan(actionId: string): void {
        this.pendingActions.delete(actionId);
        const timer = this.cleanupTimers.get(actionId);
        if (timer) {
            clearTimeout(timer);
            this.cleanupTimers.delete(actionId);
        }
    }

    // ── Meta / help question detection ───────────────────────────────────────

    private isMetaQuestion(question: string): boolean {
        const lower = question.toLowerCase().trim();
        const metaPatterns = [
            /^(what|which)\s+(can|do)\s+you\s+(do|help|offer|support|handle)/,
            /^(help|commands|capabilities|features|services|menu)$/,
            /^(list|show|tell)\s+(me\s+)?(your|the|all)?\s*(capabilities|features|services|commands|options|functions)/,
            /what\s+(are\s+)?(your|the)\s+(capabilities|features|services|options|functions)/,
            /how\s+can\s+you\s+help/,
            /what\s+(services|things)\s+(can|do)\s+you/,
            /^hi$|^hello$|^hey$/,
        ];
        return metaPatterns.some((p) => p.test(lower));
    }

    private isTooVague(question: string): boolean {
        const words = question.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter(Boolean);
        if (words.length > 2) return false;
        const vagueSingleWords = new Set([
            "list", "show", "get", "fetch", "create", "add", "delete", "remove",
            "update", "edit", "change", "modify", "view", "see", "check", "find",
        ]);
        return words.every((w) => vagueSingleWords.has(w));
    }

    private static readonly STUDENT_ROLE_PATTERN = /\b(students?|learners?|users?|clients?)\b/i;
    private static readonly TRAINER_ROLE_PATTERN = /\b(trainers?|teachers?|guides?|instructors?)\b/i;

    private looksLikeProfileUpdate(question: string): boolean {
        const lower = question.toLowerCase();
        const hasUpdateVerb = /\b(change|update|edit|modify|set|reset)\b/.test(lower);
        const hasProfileField = /\b(email|e-mail|phone|password|name|first\s*name|last\s*name)\b/.test(lower);
        const isOtherEntity = /\b(course|batch|curriculum|section|material|schedule|enrollment|automation)\b/.test(lower);
        return hasUpdateVerb && hasProfileField && !isOtherEntity;
    }

    private hasUserRoleHint(question: string): boolean {
        if (AdminAIService.STUDENT_ROLE_PATTERN.test(question)) return true;
        if (AdminAIService.TRAINER_ROLE_PATTERN.test(question)) return true;
        const lower = question.toLowerCase();
        if (/\buser\s*type\s*:\s*student\b/.test(lower) || /\buser\s*type\s*:\s*trainer\b/.test(lower)) return true;
        return false;
    }

    private needsUserTypeClarification(question: string): boolean {
        return this.looksLikeProfileUpdate(question) && !this.hasUserRoleHint(question);
    }

    private paramValue(params: Record<string, unknown>, ...keys: string[]): string {
        for (const k of keys) {
            const v = params[k];
            if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
        }
        return "";
    }

    private labelToParamKey(label: string): string {
        return label.toLowerCase().replace(/[^a-z0-9]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
    }

    private parseDetailsFromQuestion(question: string): Record<string, unknown> {
        const match = question.match(/\.\s*Details:\s*(.+)$/is);
        if (!match) return {};

        const params: Record<string, unknown> = {};
        const pairs = match[1].split(/,\s*(?=[A-Za-z][^:]*:)/);
        for (const pair of pairs) {
            const colonIdx = pair.indexOf(":");
            if (colonIdx < 0) continue;
            const label = pair.slice(0, colonIdx).trim();
            const value = pair.slice(colonIdx + 1).trim();
            if (!label || !value) continue;
            params[this.labelToParamKey(label)] = value;
        }
        return params;
    }

    private mergeExtractedParams(
        ...sources: Array<Record<string, unknown> | undefined>
    ): Record<string, unknown> {
        const merged: Record<string, unknown> = {};
        for (const src of sources) {
            if (!src) continue;
            for (const [key, value] of Object.entries(src)) {
                if (value === undefined || value === "") continue;
                const normKey = this.labelToParamKey(key);
                let normVal = value;
                if (normKey === "status" || normKey === "payment_status") {
                    normVal = String(value).trim().toLowerCase();
                }
                merged[normKey] = normVal;
            }
        }
        return merged;
    }

    private hasEnrollmentIdentifiers(params: Record<string, unknown>): boolean {
        const hasStudent = !!this.paramValue(
            params,
            "student_name",
            "student_email",
            "student_phone",
        );
        const hasCourse = !!this.paramValue(params, "course_name", "course_title");
        return hasStudent && hasCourse;
    }

    private hasEnrollmentUpdateFields(params: Record<string, unknown>): boolean {
        return !!(
            this.paramValue(params, "status")
            || this.paramValue(params, "payment_status")
            || this.paramValue(params, "expire_date")
        );
    }

    private evaluateEnrollmentEditClarification(extracted: ExtractedAction): void {
        if (extracted.endpoint_key !== "updateEnrollment") return;

        if (this.hasEnrollmentIdentifiers(extracted.params) && this.hasEnrollmentUpdateFields(extracted.params)) {
            extracted.clarification_needed = false;
            extracted.missing_required_fields = [];
            return;
        }

        extracted.clarification_needed = true;
        if (!this.hasEnrollmentIdentifiers(extracted.params)) {
            for (const label of ["Student Name", "Course Name"]) {
                if (!extracted.missing_required_fields.includes(label)) {
                    extracted.missing_required_fields.push(label);
                }
            }
        } else if (!this.hasEnrollmentUpdateFields(extracted.params)) {
            for (const label of ["Status", "Payment Status", "Expire Date"]) {
                if (!extracted.missing_required_fields.includes(label)) {
                    extracted.missing_required_fields.push(label);
                }
            }
        }
    }

    private static readonly EXCLUDED_SERVICES = new Set([
        "Admin Access Guard",
        "Admin Authentication",
        "Common Password Recovery",
        "Admin Settings Placeholders",
        "Admin Reports",
    ]);

    private async buildCapabilitiesResponse(): Promise<string> {
        const catalog = await this.loadCatalog();
        const grouped: Record<string, string[]> = {};
        for (const s of catalog.services) {
            if (AdminAIService.EXCLUDED_SERVICES.has(s.service_name)) continue;
            const category = this.categorizeService(s.service_name);
            if (!grouped[category]) grouped[category] = [];
            grouped[category].push(s.service_name);
        }

        let msg = "Here's what I can help you with:\n\n";
        for (const [category, names] of Object.entries(grouped)) {
            msg += `**${category}**\n`;
            for (const name of names) {
                msg += `- ${name}\n`;
            }
            msg += "\n";
        }
        msg += "Just describe what you want to do in plain English — for example:\n";
        msg += '- "Create a new course called Advanced React"\n';
        msg += '- "List all batches for the Prenatal Yoga course"\n';
        msg += '- "Enroll student John in React course"\n';
        msg += '- "Show me dashboard stats"\n';
        return msg;
    }

    private categorizeService(name: string): string {
        if (/course|curriculum|section|material/i.test(name)) return "Courses & Content";
        if (/batch|schedule|sub-batch|zoom|recording/i.test(name)) return "Batches & Scheduling";
        if (/enrollment|manual enrollment/i.test(name)) return "Enrollments";
        if (/learner|trainer|admin|user/i.test(name)) return "User Management";
        if (/payment|pricing/i.test(name)) return "Payments";
        if (/dashboard|report|profile|password|mandatory|setting/i.test(name)) return "Admin & Settings";
        if (/extra|supplementary/i.test(name)) return "Batches & Scheduling";
        return "Other";
    }

    // ── Post-action next steps ───────────────────────────────────────────────

    private extractName(sources: (Record<string, any> | undefined)[], keys: string[], fallback: string): string {
        for (const src of sources) {
            if (!src) continue;
            for (const k of keys) {
                const val = src[k];
                if (val && typeof val === "string" && val.trim()) return val.trim();
            }
        }
        return fallback;
    }

    private getNextSteps(serviceName: string, operation: string, params: Record<string, unknown>, result: unknown): NextStep[] {
        const resultData = result && typeof result === "object" ? result as Record<string, any> : {};
        const innerData = resultData.course || resultData.curriculum || resultData.batch || resultData.section || resultData.student || resultData.trainer || resultData;
        const steps: NextStep[] = [];

        if (serviceName === "Course Management" && operation === "create") {
            const courseTitle = this.extractName([innerData, params], ["title", "name"], "");
            if (!courseTitle) return steps;
            steps.push({
                label: "Create a curriculum",
                prompt: `Create a curriculum for course "${courseTitle}"`,
            });
            steps.push({
                label: "Create a batch",
                prompt: `Create a batch for course "${courseTitle}"`,
            });
        }

        if (serviceName === "Curriculum Management" && operation === "create") {
            const currName = this.extractName([innerData, params], ["name", "title"], "");
            if (!currName) return steps;
            steps.push({
                label: "Add a section",
                prompt: `Create a section in curriculum "${currName}"`,
            });
        }

        if (serviceName === "Section Management" && operation === "create") {
            const secTitle = this.extractName([innerData, params], ["name", "title"], "");
            if (!secTitle) return steps;
            steps.push({
                label: "Add a material",
                prompt: `Add a material to section "${secTitle}"`,
            });
            steps.push({
                label: "Set up automation",
                prompt: `Set up automation on section "${secTitle}"`,
            });
        }

        if (serviceName === "Section Automation and Drip" && operation === "updateAutomation") {
            const secTitle = this.extractName([innerData, params], ["name", "title", "section_name"], "");
            const autoType = String(innerData?.automation_type || params.automation_type || "");
            const courseName = String(params.course_name || "");
            const currName = String(params.curriculum_name || "");
            const ctx = courseName && currName ? ` in course "${courseName}", curriculum "${currName}"` : "";

            if (autoType === "video_schedules_for_trainers" && secTitle) {
                const materials: any[] = Array.isArray(innerData?.materials) ? innerData.materials : [];
                if (materials.length > 0) {
                    for (const mat of materials.slice(0, 5)) {
                        const matTitle = typeof mat === "object" ? (mat.title || mat.name) : String(mat);
                        if (matTitle) {
                            steps.push({
                                label: `Set date: ${matTitle}`,
                                prompt: `Set schedule date for material "${matTitle}" in section "${secTitle}"${ctx}`,
                            });
                        }
                    }
                    if (materials.length > 5) {
                        steps.push({
                            label: `${materials.length - 5} more materials...`,
                            prompt: `Set schedule date for materials in section "${secTitle}"${ctx}`,
                        });
                    }
                } else {
                    steps.push({
                        label: "Set visibility dates on materials",
                        prompt: `Set schedule date for materials in section "${secTitle}"${ctx}`,
                    });
                }
            }
            if (autoType === "monthly_schedule" && secTitle) {
                steps.push({
                    label: "Set monthly schedule for a student",
                    prompt: `Set monthly schedule date in section "${secTitle}"${ctx}`,
                });
            }
            if (secTitle) {
                steps.push({
                    label: "Add a material",
                    prompt: `Add a material to section "${secTitle}"`,
                });
            }
            steps.push({
                label: "Disable automation",
                prompt: secTitle ? `Disable automation on section "${secTitle}"` : "Disable automation on this section",
            });
        }

        if (serviceName === "Section Automation and Drip" && operation === "disableAutomation") {
            const secTitle = this.extractName([innerData, params], ["name", "title", "section_name"], "");
            steps.push({
                label: "Re-enable automation",
                prompt: secTitle ? `Set up automation on section "${secTitle}"` : "Set up automation on a section",
            });
        }

        if (serviceName === "Material Management" && operation === "create") {
            const matTitle = this.extractName([innerData, params], ["title", "name"], "");
            const secName = String(params.section_name || "");
            if (matTitle && secName) {
                steps.push({
                    label: "Set schedule date",
                    prompt: `Set schedule date for material "${matTitle}" in section "${secName}"`,
                });
            }
            steps.push({
                label: "Add another material",
                prompt: secName ? `Add another material to section "${secName}"` : "Add another material",
            });
        }

        if (serviceName === "Material Management" && operation === "setScheduleDate") {
            const ctx = resultData?._ctx || {};
            const secName = String(ctx.section_name || params.section_name || "");
            const courseName = String(ctx.course_name || params.course_name || "");
            const currName = String(ctx.curriculum_name || params.curriculum_name || "");
            const pending: string[] = Array.isArray(resultData?.pending_materials) ? resultData.pending_materials : [];

            if (pending.length > 0 && secName) {
                for (const matName of pending.slice(0, 5)) {
                    const ctx = courseName && currName
                        ? ` in course "${courseName}", curriculum "${currName}"`
                        : "";
                    steps.push({
                        label: `Set date: ${matName}`,
                        prompt: `Set schedule date for material "${matName}" in section "${secName}"${ctx}`,
                    });
                }
                if (pending.length > 5) {
                    steps.push({
                        label: `${pending.length - 5} more materials...`,
                        prompt: `Set schedule date for materials in section "${secName}"`,
                    });
                }
            } else if (secName) {
                steps.push({
                    label: "Add a material",
                    prompt: `Add a material to section "${secName}"`,
                });
            }
        }

        if (serviceName === "Material Management" && operation === "setMonthlyScheduleDate") {
            const ctx = resultData?._ctx || {};
            const secName = String(ctx.section_name || params.section_name || "");
            const courseName = String(ctx.course_name || params.course_name || "");
            const currName = String(ctx.curriculum_name || params.curriculum_name || "");
            const extraCtx = courseName && currName ? ` in course "${courseName}", curriculum "${currName}"` : "";

            if (secName) {
                steps.push({
                    label: "Set date for another student",
                    prompt: `Set monthly schedule date in section "${secName}"${extraCtx}`,
                });
            }
            steps.push({
                label: "Disable automation",
                prompt: secName ? `Disable automation on section "${secName}"` : "Disable automation on this section",
            });
        }

        if (serviceName === "Material Management" && operation === "update") {
            const matTitle = this.extractName([innerData, params], ["title", "name", "material_name"], "");
            const secName = String(params.section_name || "");
            if (params.schedule_date && secName) {
                steps.push({
                    label: "Set date on another material",
                    prompt: `Set schedule date for another material in section "${secName}"`,
                });
            }
            if (matTitle) {
                steps.push({
                    label: "View material details",
                    prompt: `View details of material "${matTitle}"`,
                });
            }
        }

        if (serviceName === "Batch Management" && operation === "create") {
            const batchTitle = this.extractName([innerData, params], ["title", "name"], "");
            if (!batchTitle) return steps;
            steps.push({
                label: "Add a schedule",
                prompt: `Create a schedule for batch "${batchTitle}"`,
            });
            steps.push({
                label: "Add students to batch",
                prompt: `Add students to batch "${batchTitle}"`,
            });
        }

        if (serviceName === "Batch Schedule Management" && operation === "create") {
            steps.push({
                label: "Add another schedule",
                prompt: `Create another schedule for the same batch`,
            });
            steps.push({
                label: "Trigger Zoom automation",
                prompt: `Trigger Zoom meeting creation automation`,
            });
        }

        if (serviceName === "Learner and User Management" && operation === "createStudent") {
            const studentName = String(params.first_name || "the student");
            steps.push({
                label: "Enroll this student",
                prompt: `Enroll student "${studentName}" in a course`,
            });
        }

        if (serviceName === "Learner and User Management" && operation === "updateStudent") {
            steps.push({
                label: "Enroll this student",
                prompt: `Enroll student "${String(params.student_name || params.first_name || "the student")}" in a course`,
            });
        }

        if (serviceName === "Trainer and Admin User Management" && operation === "updateTrainer") {
            steps.push({
                label: "Change trainer password",
                prompt: `Change password for trainer "${String(params.trainer_name || params.first_name || "")}"`,
            });
        }

        if (serviceName === "Manual Enrollment" && operation === "createEnrollment") {
            steps.push({
                label: "Add to a batch",
                prompt: `Add the enrolled student to a batch`,
            });
            steps.push({
                label: "Enroll another student",
                prompt: `Enroll a student in a course`,
            });
        }

        return steps;
    }

    // ── Determine if operation is read-only ────────────────────────────────────

    private isReadOperation(method: string): boolean {
        return method.toUpperCase() === "GET";
    }

    // ── Public API ─────────────────────────────────────────────────────────────

    classifyAdminQuestion = async (question: string) => {
        try {
            const normalizedQuestion = question.trim();
            if (!normalizedQuestion) {
                return new serviceResponse<ClassifyResult>(false, 400, "Question is required.", {
                    question: "",
                    interpreted_question: "",
                    detected_language: "unknown",
                    model_used: this.model,
                    source: "fallback",
                    exact_match: null,
                });
            }

            const catalog = await this.loadCatalog();
            const services = catalog.services.filter(
                (s) => !AdminAIService.EXCLUDED_SERVICES.has(s.service_name),
            );
            let interpretedQuestion = normalizedQuestion;
            let detectedLanguage = "unknown";
            let exactMatch: MatchResult | null = null;
            let source: "openai" | "fallback" = "openai";

            try {
                const reframed = await this.reframeQuestion(normalizedQuestion);
                interpretedQuestion = reframed.interpretedQuestion;
                detectedLanguage = reframed.detectedLanguage;
                const initial = await this.getOpenAIMatch(interpretedQuestion, services);
                if (initial.confidence >= 0.8) {
                    exactMatch = initial;
                } else {
                    exactMatch = await this.verifyMatch(normalizedQuestion, interpretedQuestion, initial, services);
                }
            } catch (aiError) {
                logger.error(`Admin AI classification failed, falling back: ${aiError}`);
                source = "fallback";
                exactMatch = this.getFallbackMatch(normalizedQuestion, services);
            }

            return new serviceResponse<ClassifyResult>(true, 200, "Service matched.", {
                question: normalizedQuestion,
                interpreted_question: interpretedQuestion,
                detected_language: detectedLanguage,
                model_used: this.model,
                source,
                exact_match: exactMatch,
            });
        } catch (error) {
            logger.error(`classifyAdminQuestion failed: ${error}`);
            return new serviceResponse<ClassifyResult>(false, 500, "Failed to classify question.", {
                question,
                interpreted_question: question,
                detected_language: "unknown",
                model_used: this.model,
                source: "fallback",
                exact_match: null,
            });
        }
    };

    askAdmin = async (
        question: string,
        adminId: string,
        formContext?: {
            provided_params?: Record<string, unknown>;
            endpoint_key?: string;
            operation?: string;
            matched_service?: string;
        },
    ) => {
        try {
            const normalized = question.trim();
            if (!normalized) {
                return new serviceResponse<AskResponse>(false, 400, "Question is required.", {
                    type: "answer",
                    question: "",
                    interpreted_question: "",
                    matched_service: "",
                    answer: "Please enter a question.",
                    relevant_data: null,
                });
            }

            if (this.isMetaQuestion(normalized)) {
                const capabilitiesMsg = await this.buildCapabilitiesResponse();
                return new serviceResponse<AskResponse>(true, 200, "Capabilities listed.", {
                    type: "answer",
                    question: normalized,
                    interpreted_question: normalized,
                    matched_service: "",
                    answer: capabilitiesMsg,
                    relevant_data: null,
                });
            }

            if (this.isTooVague(normalized)) {
                return new serviceResponse<AskResponse>(true, 200, "Need more details.", {
                    type: "clarification",
                    question: normalized,
                    interpreted_question: normalized,
                    matched_service: "",
                    message: `"${normalized}" is too vague — could you be more specific? For example:\n- "List all courses"\n- "Create a new batch for React course"\n- "Show enrollment stats"`,
                    missing_fields: [],
                    field_schema: [],
                    provided_params: {},
                    endpoint_key: "",
                    operation: "",
                });
            }

            if (this.needsUserTypeClarification(normalized)) {
                return new serviceResponse<AskResponse>(true, 200, "Clarification needed.", {
                    type: "clarification",
                    question: normalized,
                    interpreted_question: normalized,
                    matched_service: "",
                    message: "Should this change apply to a student or a trainer? Select the user type:",
                    missing_fields: ["User Type"],
                    field_schema: [
                        { label: "User Type", type: "select:student,trainer", placeholder: "Select user type" },
                    ],
                    provided_params: {},
                    endpoint_key: "",
                    operation: "update",
                });
            }

            let exact_match: MatchResult;
            let interpreted_question = normalized;

            if (formContext?.matched_service && formContext?.endpoint_key) {
                const catalog = await this.loadCatalog();
                const svc = catalog.services.find((s) => s.service_name === formContext.matched_service);
                if (svc) {
                    exact_match = {
                        service_name: svc.service_name,
                        description: svc.description,
                        confidence: 1,
                        reason: "Form continuation",
                        endpoints: svc.endpoints,
                    };
                } else {
                    const classifyRes = await this.classifyAdminQuestion(normalized);
                    if (!classifyRes.success || !classifyRes.data.exact_match) {
                        return new serviceResponse<AskResponse>(false, 422, "Could not determine the service.", {
                            type: "answer",
                            question: normalized,
                            interpreted_question: classifyRes.data.interpreted_question,
                            matched_service: "",
                            answer: "I couldn't understand what you're asking. Could you please rephrase?",
                            relevant_data: null,
                        });
                    }
                    exact_match = classifyRes.data.exact_match;
                    interpreted_question = classifyRes.data.interpreted_question;
                }
            } else {
                const classifyRes = await this.classifyAdminQuestion(normalized);
                if (!classifyRes.success || !classifyRes.data.exact_match) {
                    return new serviceResponse<AskResponse>(false, 422, "Could not determine the service.", {
                        type: "answer",
                        question: normalized,
                        interpreted_question: classifyRes.data.interpreted_question,
                        matched_service: "",
                        answer: "I couldn't understand what you're asking. Could you please rephrase?",
                        relevant_data: null,
                    });
                }
                exact_match = classifyRes.data.exact_match;
                interpreted_question = classifyRes.data.interpreted_question;
            }

            if (!exact_match.endpoints || Object.keys(exact_match.endpoints).length === 0) {
                return new serviceResponse<AskResponse>(true, 200, "Service matched but has no API endpoints.", {
                    type: "answer",
                    question: normalized,
                    interpreted_question,
                    matched_service: exact_match.service_name,
                    answer: `The "${exact_match.service_name}" service is not yet wired to API endpoints and cannot be controlled via AI. Please use the admin UI.`,
                    relevant_data: null,
                });
            }

            let extracted = await this.extractActionParameters(
                normalized,
                interpreted_question,
                exact_match,
            );

            if (formContext?.endpoint_key) extracted.endpoint_key = formContext.endpoint_key;
            if (formContext?.operation) extracted.operation = formContext.operation;

            extracted.params = this.mergeExtractedParams(
                extracted.params,
                this.parseDetailsFromQuestion(normalized),
                formContext?.provided_params,
            );

            this.evaluateEnrollmentEditClarification(extracted);

            if (extracted.clarification_needed) {
                const allFields = this.getRequiredFieldsForService(
                    exact_match.service_name,
                    extracted.endpoint_key,
                );

                const ALIAS_KEYS: Record<string, string[]> = {
                    student_name: ["student_email", "student_phone", "email"],
                    student_email: ["student_name", "student_phone", "email"],
                    trainer_name: ["trainer_email", "trainer_phone", "email"],
                    trainer_email: ["trainer_name", "trainer_phone", "email"],
                    course_name: ["course_title"],
                };

                const fieldSchema = allFields.map((f) => {
                    const paramKey = f.label.toLowerCase().replace(/[^a-z0-9]/g, "_");
                    let existingValue = extracted.params[paramKey]
                        ?? extracted.params[f.label]
                        ?? extracted.params[f.label.toLowerCase()];

                    if ((existingValue === undefined || existingValue === "") && ALIAS_KEYS[paramKey]) {
                        for (const alias of ALIAS_KEYS[paramKey]) {
                            if (extracted.params[alias] !== undefined && extracted.params[alias] !== "") {
                                existingValue = extracted.params[alias];
                                break;
                            }
                        }
                    }

                    return {
                        ...f,
                        value: existingValue !== undefined && existingValue !== "" ? String(existingValue) : undefined,
                    };
                });

                const isFieldVisible = (f: typeof fieldSchema[0]): boolean => {
                    if (!f.showWhen) return true;
                    const depField = fieldSchema.find((d) => d.label === f.showWhen!.field);
                    const depVal = depField?.value || "";
                    if (Array.isArray(f.showWhen.value)) return f.showWhen.value.includes(depVal);
                    return depVal === f.showWhen.value;
                };

                const missingRequired = fieldSchema.filter((f) => !f.value && !f.optional && isFieldVisible(f));
                const missingAll = fieldSchema.filter((f) => !f.value);
                const isEnrollmentEditCheck = extracted.endpoint_key === "updateEnrollment";

                if (missingRequired.length === 0) {
                    if (isEnrollmentEditCheck) {
                        if (
                            this.hasEnrollmentIdentifiers(extracted.params)
                            && this.hasEnrollmentUpdateFields(extracted.params)
                        ) {
                            extracted.clarification_needed = false;
                        }
                    } else {
                        extracted.clarification_needed = false;
                    }
                }

                if (extracted.clarification_needed) {
                    const visibleMissingLabels = isEnrollmentEditCheck
                        ? extracted.missing_required_fields
                        : missingRequired.map((f) => f.label);

                    let formMessage = `Please provide the missing fields: ${visibleMissingLabels.join(", ")}.`;
                    if (extracted.endpoint_key === "setScheduleDate") {
                        const matName = String(extracted.params.material_name || extracted.params.name || extracted.params.title || "");
                        if (matName) {
                            formMessage = `Set the visibility date for material "${matName}":`;
                        }
                    }
                    if (extracted.endpoint_key === "setMonthlyScheduleDate") {
                        const secName = String(extracted.params.section_name || "");
                        formMessage = secName
                            ? `Set the monthly schedule for a student in section "${secName}". Select a student and start date:`
                            : `Set the monthly schedule. Select a student and start date:`;
                    }
                    if (extracted.endpoint_key === "updateEnrollment") {
                        formMessage = "Update the enrollment below. Student and course identify which enrollment to edit:";
                    }

                    const isCreateOp = extracted.operation === "create" || extracted.endpoint_key.startsWith("create");
                    const isEnrollmentEdit = extracted.endpoint_key === "updateEnrollment";
                    const formFields = isCreateOp || isEnrollmentEdit ? fieldSchema : missingRequired;

                    return new serviceResponse<AskResponse>(true, 200, "Clarification needed.", {
                        type: "clarification",
                        question: normalized,
                        interpreted_question,
                        matched_service: exact_match.service_name,
                        message: formMessage,
                        missing_fields: visibleMissingLabels,
                        field_schema: formFields,
                        provided_params: extracted.params,
                        endpoint_key: extracted.endpoint_key,
                        operation: extracted.operation,
                    });
                }
            }

            const endpoint = exact_match.endpoints[extracted.endpoint_key];
            if (!endpoint) {
                const firstReadEndpoint = Object.entries(exact_match.endpoints).find(
                    ([, ep]) => this.isReadOperation(ep.method),
                );
                if (firstReadEndpoint) {
                    const execResult = await adminServiceExecutor.execute(
                        exact_match.service_name,
                        firstReadEndpoint[0],
                        extracted.params,
                        adminId,
                    );
                    const resp = await this.generateReadResponse(
                        normalized,
                        interpreted_question,
                        exact_match.service_name,
                        execResult.data,
                    );
                    return new serviceResponse<AskResponse>(true, 200, "Query resolved.", {
                        type: "answer",
                        question: normalized,
                        interpreted_question,
                        matched_service: exact_match.service_name,
                        answer: resp.answer,
                        relevant_data: resp.relevant_data,
                    });
                }
                return new serviceResponse<AskResponse>(false, 422, "Could not determine the endpoint.", {
                    type: "answer",
                    question: normalized,
                    interpreted_question,
                    matched_service: exact_match.service_name,
                    answer: "I matched the service but couldn't determine which operation to perform. Please be more specific.",
                    relevant_data: null,
                });
            }

            if (this.isReadOperation(endpoint.method)) {
                const execResult = await adminServiceExecutor.execute(
                    exact_match.service_name,
                    extracted.endpoint_key,
                    extracted.params,
                    adminId,
                );
                if (!execResult.success) {
                    return new serviceResponse<AskResponse>(true, 200, "Query resolved with error.", {
                        type: "answer",
                        question: normalized,
                        interpreted_question,
                        matched_service: exact_match.service_name,
                        answer: execResult.note || "Failed to retrieve the requested data.",
                        relevant_data: null,
                    });
                }
                const resp = await this.generateReadResponse(
                    normalized,
                    interpreted_question,
                    exact_match.service_name,
                    execResult.data,
                );
                return new serviceResponse<AskResponse>(true, 200, "Query resolved.", {
                    type: "answer",
                    question: normalized,
                    interpreted_question,
                    matched_service: exact_match.service_name,
                    answer: resp.answer,
                    relevant_data: resp.relevant_data,
                });
            }

            const actionId = crypto.randomUUID();
            const plan: ActionPlan = {
                actionId,
                adminId,
                serviceName: exact_match.service_name,
                operation: extracted.operation,
                endpoint,
                endpointKey: extracted.endpoint_key,
                params: extracted.params,
                description: this.generateActionDescription(
                    exact_match.service_name,
                    extracted.operation,
                    extracted.params,
                ),
                createdAt: new Date(),
            };
            this.storeActionPlan(plan);

            return new serviceResponse<AskResponse>(true, 200, "Action plan created.", {
                type: "action_plan",
                question: normalized,
                interpreted_question,
                matched_service: exact_match.service_name,
                action: {
                    actionId,
                    operation: extracted.operation,
                    endpoint,
                    params: extracted.params,
                    description: plan.description,
                },
            });
        } catch (error) {
            logger.error(`askAdmin failed: ${error}`);
            return new serviceResponse<AskResponse>(false, 500, "Failed to process admin query.", {
                type: "answer",
                question,
                interpreted_question: question,
                matched_service: "",
                answer: "Something went wrong. Please try again.",
                relevant_data: null,
            });
        }
    };

    executeAction = async (actionId: string, adminId: string) => {
        try {
            const plan = this.retrieveActionPlan(actionId, adminId);
            if (!plan) {
                return new serviceResponse<ExecutionResult>(false, 404, "Action plan not found or expired.", {
                    question: "",
                    matched_service: "",
                    operation: "",
                    answer: "This action has expired or was already executed. Please try again.",
                    relevant_data: null,
                });
            }

            this.consumeActionPlan(actionId);

            const execResult = await adminServiceExecutor.execute(
                plan.serviceName,
                plan.endpointKey,
                plan.params,
                adminId,
            );

            if (execResult.disambiguation) {
                const newActionId = crypto.randomUUID();
                const newPlan: ActionPlan = {
                    ...plan,
                    actionId: newActionId,
                    createdAt: new Date(),
                };
                this.storeActionPlan(newPlan);

                return new serviceResponse<ExecutionResult>(false, 300, "Disambiguation needed.", {
                    question: "",
                    matched_service: plan.serviceName,
                    operation: plan.operation,
                    answer: execResult.note || "Multiple matches found. Please select one:",
                    relevant_data: null,
                    disambiguation: {
                        field: execResult.disambiguation.field,
                        candidates: execResult.disambiguation.candidates,
                        actionId: newActionId,
                    },
                });
            }

            if (!execResult.success) {
                return new serviceResponse<ExecutionResult>(false, 500, "Action execution failed.", {
                    question: "",
                    matched_service: plan.serviceName,
                    operation: plan.operation,
                    answer: execResult.note || "The operation failed. Please try again or use the admin UI.",
                    relevant_data: null,
                });
            }

            const summary = this.generateExecutionSummary(
                plan.serviceName,
                plan.endpointKey,
                plan.params,
                execResult.data,
            );

            const nextSteps = this.getNextSteps(
                plan.serviceName,
                plan.endpointKey,
                plan.params,
                execResult.data,
            );

            let autoNextPrompt: string | undefined;
            const rd = execResult.data && typeof execResult.data === "object" ? execResult.data as Record<string, any> : {};

            if (plan.endpointKey === "setScheduleDate") {
                const pending: string[] = Array.isArray(rd.pending_materials) ? rd.pending_materials : [];
                if (pending.length > 0) {
                    const ctx = rd._ctx || {};
                    const secName = String(ctx.section_name || plan.params.section_name || "");
                    const courseName = String(ctx.course_name || plan.params.course_name || "");
                    const currName = String(ctx.curriculum_name || plan.params.curriculum_name || "");
                    const extraCtx = courseName && currName ? ` in course "${courseName}", curriculum "${currName}"` : "";
                    autoNextPrompt = `Set schedule date for material "${pending[0]}" in section "${secName}"${extraCtx}`;
                }
            }

            if (plan.endpointKey === "updateAutomation") {
                const autoType = String(rd.automation_type || plan.params.automation_type || "");
                if (autoType === "video_schedules_for_trainers") {
                    const materials: any[] = Array.isArray(rd.materials) ? rd.materials : [];
                    if (materials.length > 0) {
                        const firstMat = typeof materials[0] === "object" ? (materials[0].title || materials[0].name) : String(materials[0]);
                        if (firstMat) {
                            const secName = String(plan.params.section_name || rd.name || "");
                            const courseName = String(plan.params.course_name || "");
                            const currName = String(plan.params.curriculum_name || "");
                            const ctx = courseName && currName ? ` in course "${courseName}", curriculum "${currName}"` : "";
                            autoNextPrompt = `Set schedule date for material "${firstMat}" in section "${secName}"${ctx}`;
                        }
                    }
                }
                if (autoType === "monthly_schedule") {
                    const secName = String(plan.params.section_name || rd.name || "");
                    const courseName = String(plan.params.course_name || "");
                    const currName = String(plan.params.curriculum_name || "");
                    const ctx = courseName && currName ? ` in course "${courseName}", curriculum "${currName}"` : "";
                    if (secName) {
                        autoNextPrompt = `Set monthly schedule date in section "${secName}"${ctx}`;
                    }
                }
            }

            return new serviceResponse<ExecutionResult>(true, 200, "Action executed.", {
                question: "",
                matched_service: plan.serviceName,
                operation: plan.operation,
                answer: summary,
                relevant_data: execResult.data && typeof execResult.data === "object"
                    ? (execResult.data as Record<string, unknown>)
                    : null,
                next_steps: nextSteps.length > 0 ? nextSteps : undefined,
                auto_next_prompt: autoNextPrompt,
            });
        } catch (error) {
            logger.error(`executeAction failed: ${error}`);
            return new serviceResponse<ExecutionResult>(false, 500, "Execution failed.", {
                question: "",
                matched_service: "",
                operation: "",
                answer: "Something went wrong while executing. Please try again.",
                relevant_data: null,
            });
        }
    };

    disambiguateAndExecute = async (
        actionId: string,
        adminId: string,
        field: string,
        selectedId: string,
    ) => {
        const plan = this.retrieveActionPlan(actionId, adminId);
        if (!plan) {
            return new serviceResponse<ExecutionResult>(false, 404, "Action plan not found or expired.", {
                question: "",
                matched_service: "",
                operation: "",
                answer: "This action has expired. Please try again.",
                relevant_data: null,
            });
        }

        plan.params[field] = selectedId;

        this.consumeActionPlan(actionId);

        return this.executeAction(
            (() => {
                const newId = crypto.randomUUID();
                const newPlan: ActionPlan = { ...plan, actionId: newId, createdAt: new Date() };
                this.storeActionPlan(newPlan);
                return newId;
            })(),
            adminId,
        );
    };
}

export default new AdminAIService();
