import bcrypt from "bcryptjs";
import Course from "@/models/Courses/course.model";
import Profile from "@/models/Profile/profile.model";
import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
import Payment from "@/models/Payments/payments.model";
import DashboardRepository from "@/repository/Dashboard/dashboard.repository";
import CategoryRepository from "@/repository/Course/category.repository";
import CourseRepository from "@/repository/Course/course.repository";
import CurriculumRepository from "@/repository/Curriculum/curriculum.repository";
import SectionRepository from "@/repository/Curriculum/curriculum_section.repository";
import MaterialRepository from "@/repository/Curriculum/curriculum_material.repository";
import batchRepo from "@/repository/batch/batch.repository";
import subBatchRepo from "@/repository/batch/subBatch.repository";
import extraClassRepo from "@/repository/extraClass/extraClass.repository";
import EnrollmentRepository from "@/repository/Enrollment/enrollment.repository";
import RecordingRepository from "@/repository/Recording/recording.repository";
import {
    resolveCourse, resolveBatch, resolveCategory,
    resolveCurriculum, resolveSection, resolveMaterial,
    resolveUser, resolveSchedule,
    type ResolveResult,
} from "./nameResolver";
import logger from "@/utils/logger";
import { parseScheduleDate } from "@/utils/istDateUtils";
import { Types } from "mongoose";

export type ExecutionResult = {
    success: boolean;
    data: unknown;
    note?: string;
    disambiguation?: { field: string; candidates: { id: string; label: string }[] };
};

const dashboardRepo = new DashboardRepository();
const categoryRepo = new CategoryRepository();
const courseRepo = new CourseRepository();
const curriculumRepo = new CurriculumRepository();
const sectionRepo = new SectionRepository();
const materialRepo = new MaterialRepository();
const enrollmentRepo = new EnrollmentRepository();
const recordingRepo = new RecordingRepository();

class AdminServiceExecutor {

    private normalizeParams(params: Record<string, unknown>): Record<string, unknown> {
        const normalized: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(params)) {
            const snakeKey = key
                .replace(/([a-z])([A-Z])/g, "$1_$2")
                .replace(/[^a-zA-Z0-9]/g, "_")
                .replace(/_+/g, "_")
                .replace(/^_|_$/g, "")
                .toLowerCase();
            normalized[snakeKey] = value;
            const lowerKey = key.toLowerCase();
            if (lowerKey !== snakeKey) normalized[lowerKey] = value;
        }
        return normalized;
    }

    private static readonly RESOLVE_RULES: Record<string, {
        field: string;
        nameKeys: string[];
        resolver: (name: string, scopeId?: string) => Promise<ResolveResult>;
        scopeField?: string;
    }[]> = {
        "Course Management::getById":    [{ field: "id", nameKeys: ["course_name", "course_title", "name", "title"], resolver: resolveCourse }],
        "Course Management::update":     [{ field: "id", nameKeys: ["course_name", "course_title", "name", "title"], resolver: resolveCourse }],
        "Course Management::delete":     [{ field: "id", nameKeys: ["course_name", "course_title", "name", "title"], resolver: resolveCourse }],
        "Course Management::create":     [{ field: "category", nameKeys: ["category_name", "category_title"], resolver: resolveCategory }],

        "Category Management::update":   [{ field: "id", nameKeys: ["category_name"], resolver: resolveCategory }],
        "Category Management::delete":   [{ field: "id", nameKeys: ["category_name"], resolver: resolveCategory }],

        "Curriculum Management::getByCourse": [{ field: "course_id", nameKeys: ["course_name", "course_title"], resolver: resolveCourse }],
        "Curriculum Management::create": [{ field: "course_id", nameKeys: ["course_name", "course_title"], resolver: resolveCourse }],
        "Curriculum Management::update": [
            { field: "id", nameKeys: ["curriculum_name", "name"], resolver: resolveCurriculum, scopeField: "course_id" },
            { field: "course_id", nameKeys: ["course_name", "course_title"], resolver: resolveCourse },
        ],
        "Curriculum Management::delete": [{ field: "id", nameKeys: ["curriculum_name", "name"], resolver: resolveCurriculum }],

        "Section Management::create":   [
            { field: "course_id", nameKeys: ["course_name", "course_title"], resolver: resolveCourse },
            { field: "curriculum_id", nameKeys: ["curriculum_name"], resolver: resolveCurriculum, scopeField: "course_id" },
        ],
        "Section Management::update":   [{ field: "id", nameKeys: ["section_name", "name"], resolver: resolveSection }],
        "Section Management::delete":   [{ field: "id", nameKeys: ["section_name", "name"], resolver: resolveSection }],

        "Section Automation and Drip::updateAutomation": [
            { field: "course_id", nameKeys: ["course_name", "course_title"], resolver: resolveCourse },
            { field: "curriculum_id", nameKeys: ["curriculum_name"], resolver: resolveCurriculum, scopeField: "course_id" },
            { field: "id", nameKeys: ["section_name", "name"], resolver: resolveSection, scopeField: "curriculum_id" },
        ],
        "Section Automation and Drip::disableAutomation": [
            { field: "course_id", nameKeys: ["course_name", "course_title"], resolver: resolveCourse },
            { field: "curriculum_id", nameKeys: ["curriculum_name"], resolver: resolveCurriculum, scopeField: "course_id" },
            { field: "id", nameKeys: ["section_name", "name"], resolver: resolveSection, scopeField: "curriculum_id" },
        ],

        "Material Management::create":  [
            { field: "course_id", nameKeys: ["course_name", "course_title"], resolver: resolveCourse },
            { field: "curriculum_id", nameKeys: ["curriculum_name"], resolver: resolveCurriculum, scopeField: "course_id" },
            { field: "section_id", nameKeys: ["section_name"], resolver: resolveSection, scopeField: "curriculum_id" },
        ],
        "Material Management::update":  [
            { field: "course_id", nameKeys: ["course_name", "course_title"], resolver: resolveCourse },
            { field: "curriculum_id", nameKeys: ["curriculum_name"], resolver: resolveCurriculum, scopeField: "course_id" },
            { field: "section_id", nameKeys: ["section_name"], resolver: resolveSection, scopeField: "curriculum_id" },
            { field: "id", nameKeys: ["material_name", "material_title", "name", "title"], resolver: resolveMaterial, scopeField: "section_id" },
        ],
        "Material Management::setScheduleDate":  [
            { field: "course_id", nameKeys: ["course_name", "course_title"], resolver: resolveCourse },
            { field: "curriculum_id", nameKeys: ["curriculum_name"], resolver: resolveCurriculum, scopeField: "course_id" },
            { field: "section_id", nameKeys: ["section_name"], resolver: resolveSection, scopeField: "curriculum_id" },
            { field: "id", nameKeys: ["material_name", "material_title", "name", "title"], resolver: resolveMaterial, scopeField: "section_id" },
        ],
        "Material Management::setMonthlyScheduleDate":  [
            { field: "course_id", nameKeys: ["course_name", "course_title"], resolver: resolveCourse },
            { field: "curriculum_id", nameKeys: ["curriculum_name"], resolver: resolveCurriculum, scopeField: "course_id" },
            { field: "section_id", nameKeys: ["section_name"], resolver: resolveSection, scopeField: "curriculum_id" },
            { field: "student_id", nameKeys: ["student_name", "student_email"], resolver: (n) => resolveUser(n, "student") },
        ],
        "Material Management::delete":  [{ field: "id", nameKeys: ["material_name", "material_title", "name", "title"], resolver: resolveMaterial }],

        "Batch Management::byCourse":   [{ field: "course_id", nameKeys: ["course_name", "course_title"], resolver: resolveCourse }],
        "Batch Management::create":     [{ field: "course_id", nameKeys: ["course_name", "course_title"], resolver: resolveCourse }],
        "Batch Management::update":     [{ field: "id", nameKeys: ["batch_name", "batch_title", "name", "title"], resolver: resolveBatch }],
        "Batch Management::delete":     [{ field: "id", nameKeys: ["batch_name", "batch_title", "name", "title"], resolver: resolveBatch }],

        "Batch Student Assignment::availableStudents": [{ field: "course_id", nameKeys: ["course_name", "course_title"], resolver: resolveCourse }],
        "Batch Student Assignment::addOrRemoveStudents": [{ field: "id", nameKeys: ["batch_name", "batch_title"], resolver: resolveBatch }],

        "Batch Schedule Management::byBatch": [{ field: "batch_id", nameKeys: ["batch_name", "batch_title"], resolver: resolveBatch }],
        "Batch Schedule Management::create":  [{ field: "batch_id", nameKeys: ["batch_name", "batch_title"], resolver: resolveBatch }],
        "Batch Schedule Management::update":  [{ field: "id", nameKeys: ["schedule_name"], resolver: (n) => resolveSchedule(n) }],
        "Batch Schedule Management::delete":  [{ field: "id", nameKeys: ["schedule_name"], resolver: (n) => resolveSchedule(n) }],

        "Sub-Batch Management::byBatch": [{ field: "batch_id", nameKeys: ["batch_name", "batch_title"], resolver: resolveBatch }],
        "Sub-Batch Management::create":  [{ field: "batch_id", nameKeys: ["batch_name", "batch_title"], resolver: resolveBatch }],
        "Sub-Batch Management::update":  [{ field: "id", nameKeys: ["sub_batch_name", "name", "title"], resolver: resolveBatch }],
        "Sub-Batch Management::delete":  [{ field: "id", nameKeys: ["sub_batch_name", "name", "title"], resolver: resolveBatch }],

        "Manual Enrollment::createEnrollment": [
            { field: "course_id", nameKeys: ["course_name", "course_title"], resolver: resolveCourse },
            { field: "student_id", nameKeys: ["student_name", "student_email", "student_phone"], resolver: (n) => resolveUser(n, "student") },
        ],

        "Enrollment Lifecycle Management::updateEnrollment": [
            { field: "student_id", nameKeys: ["student_name", "student_email", "student_phone"], resolver: (n) => resolveUser(n, "student") },
            { field: "course_id", nameKeys: ["course_name", "course_title"], resolver: resolveCourse },
        ],

        "Learner and User Management::updateStudent": [{ field: "id", nameKeys: ["student_name", "student_email", "student_phone", "name", "email"], resolver: (n) => resolveUser(n, "student") }],
        "Learner and User Management::deleteStudent": [{ field: "id", nameKeys: ["student_name", "student_email", "student_phone", "name", "email"], resolver: (n) => resolveUser(n, "student") }],
        "Trainer and Admin User Management::updateTrainer": [{ field: "id", nameKeys: ["trainer_name", "trainer_email", "trainer_phone", "name", "email"], resolver: (n) => resolveUser(n, "trainer") }],
        "Trainer and Admin User Management::changeTrainerPassword": [{ field: "id", nameKeys: ["trainer_name", "trainer_email", "trainer_phone", "name", "email"], resolver: (n) => resolveUser(n, "trainer") }],
        "Trainer and Admin User Management::deleteTrainer": [{ field: "id", nameKeys: ["trainer_name", "trainer_email", "trainer_phone", "name", "email"], resolver: (n) => resolveUser(n, "trainer") }],
    };

    private static getDaysFromDayRange(startDay: string, endDay: string): string[] {
        const daysOfWeek = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
        const startIndex = daysOfWeek.indexOf(startDay);
        const endIndex = daysOfWeek.indexOf(endDay);
        if (startIndex === -1 || endIndex === -1) return [];
        if (startIndex <= endIndex) {
            return daysOfWeek.slice(startIndex, endIndex + 1);
        }
        return [...daysOfWeek.slice(startIndex), ...daysOfWeek.slice(0, endIndex + 1)];
    }

    private static getMonthsFromDateRange(start: Date, end: Date): Date[] {
        const months: Date[] = [];
        const current = new Date(start.getFullYear(), start.getMonth(), 1);
        const endMonth = new Date(end.getFullYear(), end.getMonth(), 1);
        while (current <= endMonth) {
            months.push(new Date(current));
            current.setMonth(current.getMonth() + 1);
        }
        return months;
    }

    private async resolveParams(
        serviceName: string,
        endpointKey: string,
        params: Record<string, unknown>,
    ): Promise<{ params: Record<string, unknown>; error?: ExecutionResult }> {
        const key = `${serviceName}::${endpointKey}`;
        const rules = AdminServiceExecutor.RESOLVE_RULES[key];
        if (!rules) return { params };

        const resolved = { ...params };

        for (const rule of rules) {
            const existingVal = resolved[rule.field] || resolved[`${rule.field}_id`];
            if (existingVal && Types.ObjectId.isValid(String(existingVal))) continue;

            let nameVal: string | undefined;
            for (const nk of rule.nameKeys) {
                if (resolved[nk] && typeof resolved[nk] === "string" && String(resolved[nk]).trim()) {
                    nameVal = String(resolved[nk]).trim();
                    break;
                }
            }

            if (!nameVal && existingVal && typeof existingVal === "string" && !Types.ObjectId.isValid(existingVal)) {
                nameVal = existingVal.trim();
            }

            if (!nameVal) continue;

            const scopeId = rule.scopeField ? String(resolved[rule.scopeField] || "") : undefined;
            const result = await rule.resolver(nameVal, scopeId);

            if (result.resolved) {
                resolved[rule.field] = result.id;
                logger.info(`Resolved "${nameVal}" → ${result.id} (${result.label}) for field ${rule.field}`);
            } else if (result.reason === "ambiguous") {
                const entityLabel =
                    rule.field === "course_id" ? "courses"
                    : rule.field === "student_id" ? "students"
                    : rule.field === "id" ? "records"
                    : "matches";
                const note =
                    rule.field === "course_id"
                        ? `Multiple courses match "${nameVal}". Please pick the correct course:`
                        : rule.field === "student_id"
                            ? `Multiple students match "${nameVal}". Please pick one:`
                            : `Multiple ${entityLabel} found for "${nameVal}". Please pick one:`;
                return {
                    params: resolved,
                    error: {
                        success: false,
                        data: null,
                        note,
                        disambiguation: { field: rule.field, candidates: result.candidates },
                    },
                };
            } else {
                const note =
                    rule.field === "course_id" && result.message.includes("not found")
                        ? `No course matched "${nameVal}". Pick the closest course below or rephrase with the exact title:`
                        : result.message;
                return {
                    params: resolved,
                    error: { success: false, data: null, note },
                };
            }
        }

        return { params: resolved };
    }

    async execute(
        serviceName: string,
        endpointKey: string,
        params: Record<string, unknown>,
        adminId: string,
    ): Promise<ExecutionResult> {
        try {
            const handler = this.getHandler(serviceName, endpointKey);
            if (!handler) {
                return { success: false, data: null, note: `No handler for ${serviceName} / ${endpointKey}.` };
            }
            const normalizedParams = this.normalizeParams(params);
            logger.info(`[Executor] ${serviceName}::${endpointKey} normalized params: ${JSON.stringify(normalizedParams)}`);

            const { params: resolvedParams, error } = await this.resolveParams(serviceName, endpointKey, normalizedParams);
            if (error) {
                logger.warn(`[Executor] resolveParams returned error: ${error.note}`);
                return error;
            }
            logger.info(`[Executor] ${serviceName}::${endpointKey} resolved params: ${JSON.stringify(resolvedParams)}`);

            return await handler(resolvedParams, adminId);
        } catch (error) {
            logger.error(`AdminServiceExecutor.execute failed for ${serviceName}/${endpointKey}: ${error}`);
            return { success: false, data: null, note: `Execution failed: ${error instanceof Error ? error.message : String(error)}` };
        }
    }

    private getHandler(
        serviceName: string,
        endpointKey: string,
    ): ((params: Record<string, unknown>, adminId: string) => Promise<ExecutionResult>) | null {
        const key = `${serviceName}::${endpointKey}`;

        const handlers: Record<string, (p: Record<string, unknown>, aid: string) => Promise<ExecutionResult>> = {

            // ── Dashboard ──────────────────────────────────────────────────
            "Admin Dashboard::stats": async () => {
                const res = await dashboardRepo.getDashboardStats();
                return { success: res.success, data: res.data };
            },
            "Admin Dashboard::recentActivity": async () => {
                const res = await dashboardRepo.getRecentActivity();
                return { success: res.success, data: res.data };
            },

            // ── Categories ─────────────────────────────────────────────────
            "Category Management::list": async () => {
                const res = await categoryRepo.getAllCategories(undefined);
                return { success: res.success, data: res.data };
            },
            "Category Management::create": async (p, aid) => {
                const name = String(p.name || "");
                const description = String(p.description || "");
                if (!name) return { success: false, data: null, note: "Category name is required." };
                const res = await categoryRepo.createCategory(name, description, aid);
                return { success: res.success, data: res.data, note: res.message };
            },
            "Category Management::update": async (p, aid) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Category ID is required." };
                const res = await categoryRepo.updateCategory(id, aid, String(p.name || ""), String(p.description || ""));
                return { success: res.success, data: res.data, note: res.message };
            },
            "Category Management::delete": async (p, aid) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Category ID is required." };
                const res = await categoryRepo.deleteCategory(id, aid);
                return { success: res.success, data: res.data, note: res.message };
            },

            // ── Courses ────────────────────────────────────────────────────
            "Course Management::list": async () => {
                const courses = await Course.find().sort({ _id: -1 }).limit(50).populate("category", "name").lean();
                return { success: true, data: { courses, count: courses.length } };
            },
            "Course Management::getById": async (p) => {
                const id = String(p.id || p._id || p.courseId || "");
                if (!id) return { success: false, data: null, note: "Course ID is required." };
                const course = await Course.findById(id).populate("category", "name").lean();
                return course ? { success: true, data: { course } } : { success: false, data: null, note: "Course not found." };
            },
            "Course Management::create": async (p, aid) => {
                const title = String(p.title || "");
                if (!title) return { success: false, data: null, note: "Course title is required." };

                const description = String(p.description || "");
                if (!description) return { success: false, data: null, note: "Course description is required." };
                const durationHours = Number(p.duration_hours || p.duration__hours_) || 1;
                let resolvedCategory = String(p.category || p.category_id || "");
                if (!resolvedCategory || !Types.ObjectId.isValid(resolvedCategory)) {
                    const firstCat = await (await import("@/models/Courses/categories.model")).default
                        .findOne().sort({ _id: 1 }).select("_id").lean();
                    if (firstCat) resolvedCategory = firstCat._id.toString();
                }
                if (!resolvedCategory) {
                    return { success: false, data: null, note: "No categories exist yet. Please create a category first." };
                }

                const statusVal = String(p.status || "").toLowerCase();
                const isPublished = statusVal === "published" || p.is_published === true;
                const courseType = (String(p.type || p.types || "live").toLowerCase()) as "live" | "video";

                const res = await courseRepo.createCourse(
                    aid, title, description, String(p.image_url || ""),
                    durationHours, aid, resolvedCategory,
                    isPublished, courseType === "video" ? "video" : "live",
                    Array.isArray(p.trainers) ? p.trainers as string[] : undefined,
                    undefined,
                    String(p.who_is_suitable_for || ""),
                    String(p.program_structure || ""),
                    p.hidden === true,
                );
                return { success: res.success, data: res.data, note: res.message };
            },
            "Course Management::update": async (p, aid) => {
                const id = String(p.id || p._id || p.courseId || "");
                if (!id) return { success: false, data: null, note: "Course ID is required." };
                const res = await courseRepo.updateCourse(
                    id, aid,
                    p.title !== undefined ? String(p.title) : undefined,
                    p.description !== undefined ? String(p.description) : undefined,
                    p.image_url !== undefined ? String(p.image_url) : undefined,
                    p.duration_hours !== undefined ? Number(p.duration_hours) : undefined,
                    p.is_published !== undefined ? Boolean(p.is_published) : undefined,
                    p.types !== undefined ? (p.types as "live" | "video") : undefined,
                    Array.isArray(p.trainers) ? p.trainers as string[] : undefined,
                    undefined,
                    p.who_is_suitable_for !== undefined ? String(p.who_is_suitable_for) : undefined,
                    p.program_structure !== undefined ? String(p.program_structure) : undefined,
                    p.hidden !== undefined ? Boolean(p.hidden) : undefined,
                );
                return { success: res.success, data: res.data, note: res.message };
            },
            "Course Management::delete": async (p, aid) => {
                const id = String(p.id || p._id || p.courseId || "");
                if (!id) return { success: false, data: null, note: "Course ID is required." };
                const res = await courseRepo.deleteCourse(id, aid);
                return { success: res.success, data: res.data, note: res.message };
            },

            // ── Curriculum ─────────────────────────────────────────────────
            "Curriculum Management::getByCourse": async (p) => {
                const courseId = String(p.course_id || p.courseId || "");
                if (!courseId) return { success: false, data: null, note: "Course ID is required." };
                const res = await curriculumRepo.getCurriculumsByCourseId(courseId);
                return { success: res.success, data: res.data };
            },
            "Curriculum Management::create": async (p, aid) => {
                const courseId = String(p.course_id || p.courseId || "");
                const name = String(p.name || "");
                if (!courseId || !name) return { success: false, data: null, note: "course_id and name are required." };
                const res = await curriculumRepo.createCurriculum(courseId, name, aid);
                return { success: res.success, data: res.data, note: res.message };
            },
            "Curriculum Management::update": async (p, aid) => {
                const id = String(p.id || p._id || "");
                const courseId = String(p.course_id || p.courseId || "");
                const name = String(p.name || "");
                if (!id) return { success: false, data: null, note: "Curriculum ID is required." };
                const res = await curriculumRepo.updateCurriculum(id, aid, courseId, name, Number(p.sections_count || 0), p.display as any);
                return { success: res.success, data: res.data, note: res.message };
            },
            "Curriculum Management::delete": async (p) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Curriculum ID is required." };
                const res = await curriculumRepo.deleteCurriculum(id);
                return { success: res.success, data: res.data, note: res.message };
            },

            // ── Sections ───────────────────────────────────────────────────
            "Section Management::create": async (p, aid) => {
                const curriculumId = String(p.curriculum_id || p.curriculumId || "");
                const title = String(p.title || p.name || "");
                if (!curriculumId || !title) return { success: false, data: null, note: "curriculum_id and title are required." };
                const res = await sectionRepo.createSection(aid, curriculumId, title, String(p.description || ""));
                return { success: res.success, data: res.data, note: res.message };
            },
            "Section Management::update": async (p, aid) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Section ID is required." };
                const updateData: Record<string, unknown> = {};
                for (const [k, v] of Object.entries(p)) {
                    if (!["id", "_id"].includes(k) && v !== undefined) updateData[k] = v;
                }
                const res = await sectionRepo.updateSection(id, aid, updateData);
                return { success: res.success, data: res.data, note: res.message };
            },
            "Section Management::delete": async (p) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Section ID is required." };
                const res = await sectionRepo.deleteSection(id);
                return { success: res.success, data: res.data, note: res.message };
            },

            // ── Section Automation ─────────────────────────────────────────
            "Section Automation and Drip::updateAutomation": async (p, aid) => {
                const id = String(p.id || p._id || p.section_id || "");
                if (!id) return { success: false, data: null, note: "Section ID is required." };

                const automationType = String(p.automation_type || "");
                if (!automationType) return { success: false, data: null, note: "Automation Type is required." };

                const validTypes = ["automatic_suggestions", "video_schedules_for_trainers", "monthly_schedule"];
                if (!validTypes.includes(automationType)) {
                    return { success: false, data: null, note: `Invalid automation type. Must be one of: ${validTypes.join(", ")}` };
                }

                const automationData: Record<string, unknown> = {
                    automation: true,
                    automation_type: automationType,
                };

                if (automationType === "automatic_suggestions") {
                    const period = String(p.period || p.automation_period || "");
                    if (!period || !["days", "months"].includes(period)) {
                        return { success: false, data: null, note: "For Automatic Suggestions, please provide the period (days or months)." };
                    }
                    automationData.automation_period = period;

                    if (period === "days") {
                        const startDay = String(p.start_day || p.automation_start_day || "");
                        const endDay = String(p.end_day || p.automation_end_day || "");
                        if (!startDay || !endDay) {
                            return { success: false, data: null, note: "For day-based automation, please provide Start Day and End Day." };
                        }
                        automationData.automation_start_day = startDay;
                        automationData.automation_end_day = endDay;
                        automationData.automation_days = AdminServiceExecutor.getDaysFromDayRange(startDay, endDay);
                    } else {
                        const startDate = p.start_date || p.automation_start_date;
                        const endDate = p.end_date || p.automation_end_date;
                        if (!startDate || !endDate) {
                            return { success: false, data: null, note: "For month-based automation, please provide Start Date and End Date." };
                        }
                        const start = new Date(String(startDate));
                        const end = new Date(String(endDate));
                        if (isNaN(start.getTime()) || isNaN(end.getTime())) {
                            return { success: false, data: null, note: "Invalid date format. Please use YYYY-MM-DD." };
                        }
                        automationData.automation_start_date = start.toISOString();
                        automationData.automation_end_date = end.toISOString();
                        automationData.automation_months = AdminServiceExecutor.getMonthsFromDateRange(start, end).map(d => d.toISOString());
                    }
                }

                const res = await sectionRepo.updateSectionAutomation(id, aid, automationData);
                return { success: res.success, data: res.data, note: res.message };
            },

            "Section Automation and Drip::disableAutomation": async (p, aid) => {
                const id = String(p.id || p._id || p.section_id || "");
                if (!id) return { success: false, data: null, note: "Section ID is required." };
                const res = await sectionRepo.updateSectionAutomation(id, aid, { automation: false });
                return { success: res.success, data: res.data, note: res.message };
            },

            // ── Materials ──────────────────────────────────────────────────
            "Material Management::create": async (p, aid) => {
                const sectionId = String(p.section_id || p.sectionId || "");
                const title = String(p.title || p.name || "");
                const type = String(p.type || "video");
                if (!sectionId || !title) return { success: false, data: null, note: "section_id and title are required." };

                const isRequiredRaw = String(p.is_required || "").toLowerCase();
                const isRequired = isRequiredRaw === "yes" || isRequiredRaw === "true" || p.is_required === true;
                const display = String(p.display || "all").toLowerCase() as "all" | "trainer" | "student" | "none";

                let automate: boolean | undefined;
                let scheduleDate: Date | undefined;
                if (p.schedule_date) {
                    const d = parseScheduleDate(String(p.schedule_date));
                    if (d) {
                        scheduleDate = d;
                        automate = true;
                    }
                }

                const res = await materialRepo.createMaterial(
                    aid, sectionId, title, type,
                    String(p.description || ""),
                    String(p.url || p.content_url || ""),
                    String(p.content || ""),
                    isRequired,
                    Number(p.material_order || 0),
                    ["all", "trainer", "student", "none"].includes(display) ? display : "all",
                    automate,
                    scheduleDate,
                );
                return { success: res.success, data: res.data, note: res.message };
            },
            "Material Management::update": async (p, aid) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Material ID is required." };
                const skipKeys = new Set(["id", "_id", "material_name", "material_title", "course_name", "course_title", "curriculum_name", "section_name", "course_id", "curriculum_id"]);
                const updateData: Record<string, unknown> = {};
                for (const [k, v] of Object.entries(p)) {
                    if (!skipKeys.has(k) && v !== undefined) updateData[k] = v;
                }
                if (updateData.schedule_date) {
                    const d = parseScheduleDate(String(updateData.schedule_date));
                    if (!d) {
                        return { success: false, data: null, note: "Invalid schedule date format. Use YYYY-MM-DD." };
                    }
                    updateData.schedule_date = d;
                    updateData.automate = true;
                }
                const res = await materialRepo.updateMaterial(id, aid, updateData);
                return { success: res.success, data: res.data, note: res.message };
            },
            "Material Management::setScheduleDate": async (p, aid) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Material ID is required." };
                const scheduleDate = String(p.schedule_date || "");
                if (!scheduleDate) return { success: false, data: null, note: "Schedule Date is required." };
                const d = parseScheduleDate(scheduleDate);
                if (!d) {
                    return { success: false, data: null, note: "Invalid schedule date format. Use YYYY-MM-DD." };
                }
                const res = await materialRepo.updateMaterial(id, aid, { schedule_date: d, automate: true });
                if (!res.success) return { success: false, data: res.data, note: res.message };

                const sectionId = String(p.section_id || "");
                let pendingMaterials: string[] = [];
                if (sectionId) {
                    try {
                        const allMats = await materialRepo.getMaterialsBySectionId(sectionId);
                        if (allMats.success && Array.isArray(allMats.data)) {
                            pendingMaterials = allMats.data
                                .filter((m: any) => {
                                    if (m._id.toString() === id) return false;
                                    if (!m.schedule_date) return true;
                                    return new Date(m.schedule_date).getTime() > new Date("2030-01-01").getTime();
                                })
                                .map((m: any) => m.title);
                        }
                    } catch (e) {
                        logger.warn(`[setScheduleDate] Failed to fetch pending materials: ${e}`);
                    }
                }

                const title = res.data && typeof res.data === "object" ? (res.data as any).title : "";
                return {
                    success: true,
                    data: {
                        title,
                        schedule_date: d.toISOString(),
                        pending_materials: pendingMaterials,
                        _ctx: {
                            section_name: String(p.section_name || ""),
                            course_name: String(p.course_name || ""),
                            curriculum_name: String(p.curriculum_name || ""),
                        },
                    },
                    note: res.message,
                };
            },
            "Material Management::setMonthlyScheduleDate": async (p, aid) => {
                const sectionId = String(p.section_id || "");
                const studentId = String(p.student_id || "");
                const displayDateStr = String(p.display_date || "");

                if (!sectionId) return { success: false, data: null, note: "Section ID is required." };
                if (!studentId) return { success: false, data: null, note: "Student is required." };
                if (!displayDateStr) return { success: false, data: null, note: "Display Date is required." };

                // parseScheduleDate anchors date-only strings to IST midnight
                const displayDate = parseScheduleDate(displayDateStr);
                if (!displayDate) {
                    return { success: false, data: null, note: "Invalid date format. Use YYYY-MM-DD." };
                }

                const CurriculumMaterial = (await import("@/models/Curriculum/curriculum_materials.model")).default;
                const allMats = await CurriculumMaterial.find({ section_id: new Types.ObjectId(sectionId) })
                    .sort({ material_order: 1 })
                    .lean();

                if (!allMats || allMats.length === 0) {
                    return { success: false, data: null, note: "No materials found in this section." };
                }

                const firstMat = allMats[0];
                const firstMatId = firstMat._id.toString();

                const currentUDD = Array.isArray(firstMat.user_display_dates) ? firstMat.user_display_dates : [];
                const existingIdx = currentUDD.findIndex(
                    (e: any) => e.user_id && e.user_id.toString() === studentId,
                );

                const newEntry = { user_id: new Types.ObjectId(studentId), display_date: displayDate };

                if (existingIdx >= 0) {
                    currentUDD[existingIdx] = newEntry as any;
                } else {
                    currentUDD.push(newEntry as any);
                }

                const placeholderDate = new Date();
                placeholderDate.setFullYear(placeholderDate.getFullYear() + 10);

                await CurriculumMaterial.findByIdAndUpdate(firstMatId, {
                    $set: { user_display_dates: currentUDD, automate: true, schedule_date: placeholderDate },
                });

                try {
                    const { adjustSubsequentMaterials } = await import("@/services/Enrollment/monthlyScheduleAutomation.service");
                    await adjustSubsequentMaterials(firstMatId, studentId, displayDate);
                } catch (e: any) {
                    logger.warn(`[setMonthlyScheduleDate] cascade failed: ${e.message}`);
                }

                const studentDoc = await Profile.findById(studentId).select("first_name last_name email").lean();
                const studentLabel = studentDoc
                    ? `${(studentDoc as any).first_name} ${(studentDoc as any).last_name}`
                    : studentId;

                const studentsAlreadySet = new Set<string>();
                for (const mat of allMats) {
                    const udd = Array.isArray(mat.user_display_dates) ? mat.user_display_dates : [];
                    for (const e of udd as any[]) {
                        if (e.user_id) studentsAlreadySet.add(e.user_id.toString());
                    }
                }
                studentsAlreadySet.add(studentId);

                return {
                    success: true,
                    data: {
                        student_name: studentLabel,
                        first_material: (firstMat as any).title,
                        display_date: displayDate.toISOString(),
                        total_materials: allMats.length,
                        _ctx: {
                            section_name: String(p.section_name || ""),
                            course_name: String(p.course_name || ""),
                            curriculum_name: String(p.curriculum_name || ""),
                        },
                    },
                    note: `Monthly schedule set for ${studentLabel} starting ${displayDate.toISOString().split("T")[0]}. All ${allMats.length} material(s) scheduled automatically.`,
                };
            },

            "Material Management::delete": async (p) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Material ID is required." };
                const res = await materialRepo.deleteMaterial(id);
                return { success: res.success, data: res.data, note: res.message };
            },

            // ── Batches ────────────────────────────────────────────────────
            "Batch Management::list": async () => {
                const res = await batchRepo.getAllBatches();
                return { success: res.success, data: res.data };
            },
            "Batch Management::byCourse": async (p) => {
                const courseId = String(p.courseId || p.course_id || "");
                if (!courseId) return { success: false, data: null, note: "Course ID is required." };
                const res = await batchRepo.getAllBatchesByCourseId(courseId);
                return { success: res.success, data: res.data };
            },
            "Batch Management::create": async (p, aid) => {
                const title = String(p.title || "");
                const courseId = String(p.course_id || p.courseId || p.course_id_lower || "");
                if (!title || !courseId) return { success: false, data: null, note: "title and course_id are required." };
                const res = await batchRepo.createBatch(aid, {
                    title,
                    course_id: courseId,
                    start_date: p.start_date ? new Date(String(p.start_date)) : new Date(),
                    end_date: p.end_date ? new Date(String(p.end_date)) : new Date(Date.now() + 90 * 86400000),
                    max_students: Number(p.max_students || 50),
                    trainer_id: p.trainer_id ? String(p.trainer_id) : undefined,
                    description: String(p.description || ""),
                } as any);
                return { success: res.success, data: res.data, note: res.message };
            },
            "Batch Management::update": async (p) => {
                const id = String(p.id || p._id || p.batchId || "");
                if (!id) return { success: false, data: null, note: "Batch ID is required." };
                const updateData: Record<string, unknown> = {};
                for (const [k, v] of Object.entries(p)) {
                    if (!["id", "_id", "batchId"].includes(k) && v !== undefined) updateData[k] = v;
                }
                const res = await batchRepo.updateBatch(id, updateData as any);
                return { success: res.success, data: res.data, note: res.message };
            },
            "Batch Management::delete": async (p) => {
                const id = String(p.id || p._id || p.batchId || "");
                if (!id) return { success: false, data: null, note: "Batch ID is required." };
                const res = await batchRepo.deleteBatch(id);
                return { success: res.success, data: res.data, note: res.message };
            },

            // ── Batch Student Assignment ───────────────────────────────────
            "Batch Student Assignment::availableStudents": async (p) => {
                const courseId = String(p.courseId || p.course_id || "");
                if (!courseId) return { success: false, data: null, note: "Course ID is required." };
                const res = await batchRepo.getAvailableStudentsForCourse(courseId);
                return { success: res.success, data: res.data };
            },
            "Batch Student Assignment::addOrRemoveStudents": async (p) => {
                const id = String(p.id || p._id || p.batchId || "");
                const students = Array.isArray(p.students) ? p.students as string[] : [];
                if (!id) return { success: false, data: null, note: "Batch ID is required." };
                const res = await batchRepo.updateBatch(id, { students } as any);
                return { success: res.success, data: res.data, note: res.message };
            },

            // ── Batch Schedules ────────────────────────────────────────────
            "Batch Schedule Management::byBatch": async (p) => {
                const batchId = String(p.batchId || p.batch_id || "");
                if (!batchId) return { success: false, data: null, note: "Batch ID is required." };
                const res = await batchRepo.getAllBatchSchedulesByBatchId(batchId);
                return { success: res.success, data: res.data };
            },
            "Batch Schedule Management::create": async (p, aid) => {
                const batchId = String(p.batch_id || p.batchId || "");
                if (!batchId) return { success: false, data: null, note: "batch_id is required." };
                const res = await batchRepo.createBatchSchedule(aid, {
                    batch_id: batchId,
                    day_of_week: Number(p.day_of_week ?? 0),
                    start_time: String(p.start_time || "09:00"),
                    end_time: String(p.end_time || "10:00"),
                } as any);
                return { success: res.success, data: res.data, note: res.message };
            },
            "Batch Schedule Management::update": async (p) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Schedule ID is required." };
                const updateData: Record<string, unknown> = {};
                for (const [k, v] of Object.entries(p)) {
                    if (!["id", "_id"].includes(k) && v !== undefined) updateData[k] = v;
                }
                const res = await batchRepo.updateBatchSchedule(id, updateData as any);
                return { success: res.success, data: res.data, note: res.message };
            },
            "Batch Schedule Management::delete": async (p) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Schedule ID is required." };
                const res = await batchRepo.deleteBatchSchedule(id);
                return { success: res.success, data: res.data, note: res.message };
            },

            // ── Sub-Batches ────────────────────────────────────────────────
            "Sub-Batch Management::byBatch": async (p) => {
                const batchId = String(p.batchId || p.batch_id || "");
                if (!batchId) return { success: false, data: null, note: "Batch ID is required." };
                const res = await subBatchRepo.getSubBatchesByBatchId(batchId);
                return { success: res.success, data: res.data };
            },
            "Sub-Batch Management::create": async (p, aid) => {
                const batchId = String(p.batch_id || p.batchId || "");
                const title = String(p.title || p.name || "");
                if (!batchId || !title) return { success: false, data: null, note: "batch_id and title are required." };
                const res = await subBatchRepo.createSubBatch(aid, p as any);
                return { success: res.success, data: res.data, note: res.message };
            },
            "Sub-Batch Management::update": async (p) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Sub-batch ID is required." };
                const updateData: Record<string, unknown> = {};
                for (const [k, v] of Object.entries(p)) {
                    if (!["id", "_id"].includes(k) && v !== undefined) updateData[k] = v;
                }
                const res = await subBatchRepo.updateSubBatch(id, updateData as any);
                return { success: res.success, data: res.data, note: res.message };
            },
            "Sub-Batch Management::delete": async (p) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Sub-batch ID is required." };
                const res = await subBatchRepo.deleteSubBatch(id);
                return { success: res.success, data: res.data, note: res.message };
            },

            // ── Batch Zoom Automation ──────────────────────────────────────
            "Batch Zoom and Meeting Automation::todaySchedules": async () => {
                const res = await batchRepo.getTodaySchedules();
                return { success: res.success, data: res.data };
            },
            "Batch Zoom and Meeting Automation::triggerAutomation": async () => {
                const { ZoomAutomationService } = await import("@/services/BackgroundAutomation/zoomAutomations.service");
                const zoomService = ZoomAutomationService.getInstance();
                await zoomService.manualTriggerMeetingCreation();
                return { success: true, data: null, note: "Zoom meeting creation automation triggered." };
            },
            "Batch Zoom and Meeting Automation::triggerClearZoomLinks": async () => {
                const { ZoomAutomationService } = await import("@/services/BackgroundAutomation/zoomAutomations.service");
                const zoomService = ZoomAutomationService.getInstance();
                await zoomService.manualTriggerClearZoomLinks();
                return { success: true, data: null, note: "Zoom links cleared." };
            },

            // ── Manual Recording Fetch ─────────────────────────────────────
            "Manual Recording Fetch::finishedMeetings": async () => {
                const res = await batchRepo.getFinishedMeetingsWithoutRecordings();
                return { success: res.success, data: res.data };
            },
            "Manual Recording Fetch::fetchRecording": async () => {
                const { ZoomAutomationService } = await import("@/services/BackgroundAutomation/zoomAutomations.service");
                const zoomService = ZoomAutomationService.getInstance();
                await zoomService.manualTriggerRecordingFetch();
                return { success: true, data: null, note: "Recording fetch triggered." };
            },

            // ── Extra / Supplementary Classes ──────────────────────────────
            "Supplementary and Extra Classes::create": async (p, aid) => {
                const res = await extraClassRepo.createExtraClass(aid, p as any);
                return { success: res.success, data: res.data, note: res.message };
            },
            "Supplementary and Extra Classes::update": async (p) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Extra class ID is required." };
                const updateData: Record<string, unknown> = {};
                for (const [k, v] of Object.entries(p)) {
                    if (!["id", "_id"].includes(k) && v !== undefined) updateData[k] = v;
                }
                const res = await extraClassRepo.updateExtraClass(id, updateData as any);
                return { success: res.success, data: res.data, note: res.message };
            },
            "Supplementary and Extra Classes::delete": async (p) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Extra class ID is required." };
                const res = await extraClassRepo.deleteExtraClass(id);
                return { success: res.success, data: res.data, note: res.message };
            },

            // ── Learner Management ─────────────────────────────────────────
            "Learner and User Management::createStudent": async (p) => {
                const firstName = String(p.first_name || "");
                const lastName = String(p.last_name || "");
                const email = String(p.email || "");
                const phone = String(p.phone || "");
                const password = String(p.password || "Temp@1234");
                if (!firstName || !email) return { success: false, data: null, note: "first_name and email are required." };
                const student = await Profile.create({
                    first_name: firstName, last_name: lastName, email, phone,
                    role: "student", password, pregnancy_stage: "none",
                });
                return student
                    ? { success: true, data: { student: { _id: student._id, first_name: firstName, last_name: lastName, email } } }
                    : { success: false, data: null, note: "Could not create student." };
            },
            "Learner and User Management::updateStudent": async (p) => {
                const id = String(p.id || p._id || p.studentId || "");
                if (!id) return { success: false, data: null, note: "Student ID is required." };

                const updateData: Record<string, string> = {};
                if (p.first_name) updateData.first_name = String(p.first_name);
                if (p.last_name) updateData.last_name = String(p.last_name);
                if (p.new_email) updateData.email = String(p.new_email);
                if (p.phone) updateData.phone = String(p.phone);

                if (Object.keys(updateData).length === 0) {
                    return { success: false, data: null, note: "No fields to update. Provide at least one of: First Name, Last Name, New Email, Phone." };
                }

                if (updateData.email) {
                    const existing = await Profile.findOne({ email: updateData.email, _id: { $ne: id } });
                    if (existing) return { success: false, data: null, note: `Email "${updateData.email}" is already in use by another account.` };
                }

                const updated = await Profile.findOneAndUpdate(
                    { _id: id, role: "student" },
                    { $set: updateData },
                    { new: true, runValidators: true },
                ).select("first_name last_name email phone").lean();

                return updated
                    ? { success: true, data: { student: updated }, note: `Student profile updated successfully.` }
                    : { success: false, data: null, note: "Student not found." };
            },
            "Learner and User Management::deleteStudent": async (p) => {
                const id = String(p.id || p._id || p.studentId || "");
                if (!id) return { success: false, data: null, note: "Student ID is required." };
                const deleted = await Profile.findByIdAndDelete(id);
                return deleted
                    ? { success: true, data: null, note: "Student deleted." }
                    : { success: false, data: null, note: "Student not found." };
            },

            // ── Trainer / Admin User Management ────────────────────────────
            "Trainer and Admin User Management::createTrainer": async (p) => {
                const firstName = String(p.first_name || "");
                const lastName = String(p.last_name || "");
                const email = String(p.email || "");
                const phone = String(p.phone || "");
                const password = String(p.password || "Temp@1234");
                if (!firstName || !email) return { success: false, data: null, note: "first_name and email are required." };
                const trainer = await Profile.create({
                    first_name: firstName, last_name: lastName, email, phone,
                    role: "trainer", password,
                });
                return trainer
                    ? { success: true, data: { trainer: { _id: trainer._id, first_name: firstName, last_name: lastName, email } } }
                    : { success: false, data: null, note: "Could not create trainer." };
            },
            "Trainer and Admin User Management::updateTrainer": async (p) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Trainer ID is required." };

                const updateData: Record<string, string> = {};
                if (p.first_name) updateData.first_name = String(p.first_name);
                if (p.last_name) updateData.last_name = String(p.last_name);
                if (p.new_email) updateData.email = String(p.new_email);
                if (p.phone) updateData.phone = String(p.phone);

                const rawPassword = p.new_password ? String(p.new_password) : "";
                if (rawPassword) {
                    if (rawPassword.length < 8) return { success: false, data: null, note: "Password must be at least 8 characters long." };
                    updateData.password = await bcrypt.hash(rawPassword, 10);
                }

                if (Object.keys(updateData).length === 0) {
                    return { success: false, data: null, note: "No fields to update. Provide at least one of: First Name, Last Name, New Email, Phone, New Password." };
                }

                if (updateData.email) {
                    const existing = await Profile.findOne({ email: updateData.email, _id: { $ne: id } });
                    if (existing) return { success: false, data: null, note: `Email "${updateData.email}" is already in use by another account.` };
                }

                const updated = await Profile.findOneAndUpdate(
                    { _id: id, role: "trainer" },
                    { $set: updateData },
                    { new: true, runValidators: true },
                ).select("first_name last_name email phone").lean();

                return updated
                    ? { success: true, data: { trainer: updated }, note: `Trainer profile updated successfully.` }
                    : { success: false, data: null, note: "Trainer not found." };
            },
            "Trainer and Admin User Management::changeTrainerPassword": async (p) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Trainer ID is required." };

                const newPassword = String(p.new_password || p.password || "");
                if (!newPassword) return { success: false, data: null, note: "New Password is required." };
                if (newPassword.length < 8) return { success: false, data: null, note: "Password must be at least 8 characters long." };

                const hashedPassword = await bcrypt.hash(newPassword, 10);
                const updated = await Profile.findOneAndUpdate(
                    { _id: id, role: "trainer" },
                    { $set: { password: hashedPassword } },
                    { new: true },
                ).select("first_name last_name email").lean();

                return updated
                    ? { success: true, data: { trainer: updated }, note: `Password changed for trainer ${(updated as any).first_name} ${(updated as any).last_name}.` }
                    : { success: false, data: null, note: "Trainer not found." };
            },
            "Trainer and Admin User Management::deleteTrainer": async (p) => {
                const id = String(p.id || p._id || "");
                if (!id) return { success: false, data: null, note: "Trainer ID is required." };
                const deleted = await Profile.findOneAndDelete({ _id: id, role: "trainer" });
                return deleted
                    ? { success: true, data: null, note: "Trainer deleted." }
                    : { success: false, data: null, note: "Trainer not found." };
            },
            "Trainer and Admin User Management::createAdmin": async (p) => {
                const firstName = String(p.first_name || "");
                const lastName = String(p.last_name || "");
                const email = String(p.email || "");
                const phone = String(p.phone || "");
                const password = String(p.password || "Admin@1234");
                if (!firstName || !email || !password) return { success: false, data: null, note: "first_name, email and password are required." };
                const admin = await Profile.create({
                    first_name: firstName, last_name: lastName, email, phone,
                    role: "admin", password,
                });
                return admin
                    ? { success: true, data: { admin: { _id: admin._id, first_name: firstName, last_name: lastName, email } } }
                    : { success: false, data: null, note: "Could not create admin." };
            },

            // ── Manual Enrollment ──────────────────────────────────────────
            "Manual Enrollment::createEnrollment": async (p) => {
                const studentId = String(p.student_id || p.studentId || "");
                const courseId = String(p.course_id || p.courseId || "");
                if (!studentId || !courseId) return { success: false, data: null, note: "studentId and courseId are required." };
                const enrollmentData: Record<string, unknown> = {
                    student_id: new Types.ObjectId(studentId),
                    course_id: new Types.ObjectId(courseId),
                    status: String(p.status || "active"),
                    payment_status: String(p.payment_status || "paid"),
                };
                if (p.pricing_plan_id) enrollmentData.pricing_plan_id = new Types.ObjectId(String(p.pricing_plan_id));
                if (p.expire_date) enrollmentData.expire_date = new Date(String(p.expire_date));
                const enrollment = await Enrollment.create(enrollmentData);
                if (enrollment) {
                    await Profile.findByIdAndUpdate(studentId, { $addToSet: { courses: courseId }, status: "Enrolled" });
                }
                return enrollment
                    ? { success: true, data: { enrollment }, note: "Enrollment created." }
                    : { success: false, data: null, note: "Failed to create enrollment." };
            },

            // ── Enrollment Lifecycle ───────────────────────────────────────
            "Enrollment Lifecycle Management::list": async () => {
                const enrollments = await Enrollment.find()
                    .sort({ _id: -1 }).limit(50)
                    .populate("student_id", "first_name last_name email")
                    .populate("course_id", "title")
                    .lean();
                return { success: true, data: { enrollments, count: enrollments.length } };
            },
            "Enrollment Lifecycle Management::stats": async () => {
                const res = await enrollmentRepo.getEnrollmentStats();
                return { success: res.success, data: res.data };
            },
            "Enrollment Lifecycle Management::updateEnrollment": async (p) => {
                const status = p.status ? String(p.status) : "";
                const paymentStatus = p.payment_status ? String(p.payment_status) : "";
                const expireDate = p.expire_date ? String(p.expire_date) : "";

                if (!status && !paymentStatus && !expireDate) {
                    return {
                        success: false,
                        data: null,
                        note: "Provide at least one field to update: Status, Payment Status, or Expire Date.",
                    };
                }

                let enrollmentId = String(p.id || "");
                if (!enrollmentId) {
                    const studentId = String(p.student_id || "");
                    const courseId = String(p.course_id || "");
                    if (!studentId || !courseId) {
                        return { success: false, data: null, note: "Student and course are required to identify the enrollment." };
                    }

                    const enrollments = await Enrollment.find({
                        student_id: new Types.ObjectId(studentId),
                        course_id: new Types.ObjectId(courseId),
                    })
                        .sort({ createdAt: -1 })
                        .lean();

                    if (!enrollments.length) {
                        return {
                            success: false,
                            data: null,
                            note: "No enrollment found for this student in the selected course.",
                        };
                    }

                    if (enrollments.length > 1) {
                        const studentDoc = await Profile.findById(studentId).select("first_name last_name email").lean();
                        const courseDoc = await Course.findById(courseId).select("title").lean();
                        const studentLabel = studentDoc
                            ? `${(studentDoc as any).first_name} ${(studentDoc as any).last_name}`
                            : studentId;
                        const courseLabel = courseDoc ? (courseDoc as any).title : courseId;

                        return {
                            success: false,
                            data: null,
                            note: `Multiple enrollments found for ${studentLabel} in "${courseLabel}". Please pick one:`,
                            disambiguation: {
                                field: "id",
                                candidates: enrollments.map((e: any) => ({
                                    id: e._id.toString(),
                                    label: `${studentLabel} — ${courseLabel}`,
                                    meta: `Status: ${e.status}, Payment: ${e.payment_status}, Created: ${e.createdAt ? new Date(e.createdAt).toISOString().split("T")[0] : "N/A"}`,
                                })),
                            },
                        };
                    }

                    enrollmentId = enrollments[0]._id.toString();
                }

                if (status) {
                    const res = await enrollmentRepo.updateEnrollmentStatus(enrollmentId, status);
                    if (!res.success) {
                        return { success: false, data: null, note: res.message || "Failed to update status." };
                    }
                }
                if (paymentStatus) {
                    const res = await enrollmentRepo.updatePaymentStatus(enrollmentId, paymentStatus);
                    if (!res.success) {
                        return { success: false, data: null, note: res.message || "Failed to update payment status." };
                    }
                }
                if (expireDate) {
                    const res = await enrollmentRepo.updateExpireDate(enrollmentId, expireDate);
                    if (!res.success) {
                        return { success: false, data: null, note: res.message || "Failed to update expire date." };
                    }
                }

                const updated = await Enrollment.findById(enrollmentId)
                    .populate("student_id", "first_name last_name email")
                    .populate("course_id", "title")
                    .lean();

                return {
                    success: true,
                    data: { enrollment: updated },
                    note: "Enrollment updated successfully.",
                };
            },
            "Enrollment Lifecycle Management::updateStatus": async (p) => {
                const id = String(p.id || p._id || p.enrollmentId || "");
                const status = String(p.status || "");
                if (!id || !status) return { success: false, data: null, note: "ID and status are required." };
                const updated = await Enrollment.findByIdAndUpdate(id, { status }, { new: true });
                return updated
                    ? { success: true, data: { enrollment: updated } }
                    : { success: false, data: null, note: "Enrollment not found." };
            },
            "Enrollment Lifecycle Management::updatePaymentStatus": async (p) => {
                const id = String(p.id || p._id || p.enrollmentId || "");
                const paymentStatus = String(p.payment_status || "");
                if (!id || !paymentStatus) return { success: false, data: null, note: "ID and payment_status are required." };
                const updated = await Enrollment.findByIdAndUpdate(id, { payment_status: paymentStatus }, { new: true });
                return updated
                    ? { success: true, data: { enrollment: updated } }
                    : { success: false, data: null, note: "Enrollment not found." };
            },
            "Enrollment Lifecycle Management::expire": async (p) => {
                const id = String(p.id || p._id || p.enrollmentId || "");
                if (!id) return { success: false, data: null, note: "Enrollment ID is required." };
                const updated = await Enrollment.findByIdAndUpdate(id, { status: "expired" }, { new: true });
                return updated
                    ? { success: true, data: { enrollment: updated } }
                    : { success: false, data: null, note: "Enrollment not found." };
            },
            "Enrollment Lifecycle Management::delete": async (p) => {
                const id = String(p.id || p._id || p.enrollmentId || "");
                if (!id) return { success: false, data: null, note: "Enrollment ID is required." };
                const deleted = await Enrollment.findByIdAndDelete(id);
                return deleted
                    ? { success: true, data: null, note: "Enrollment deleted." }
                    : { success: false, data: null, note: "Enrollment not found." };
            },

            // ── Payments (read-only) ───────────────────────────────────────
            "Payments Admin and Razorpay::listPayments": async () => {
                const payments = await Payment.find().sort({ _id: -1 }).limit(50).lean();
                return { success: true, data: { payments, count: payments.length } };
            },
            "Payments Admin and Razorpay::paymentStats": async () => {
                const PaymentsRepository = (await import("@/repository/Payments/payments.repository")).default;
                const repo = new PaymentsRepository();
                const stats = await repo.getPaymentStats();
                return { success: stats.success, data: stats.data };
            },

            // ── Recordings (read-only) ─────────────────────────────────────
            "Recordings Admin::listAll": async () => {
                const res = await recordingRepo.getAllRecordings();
                return { success: res.success, data: res.data };
            },

            // ── Admin Profile ──────────────────────────────────────────────
            "Admin Profile and Password::getProfile": async (_, aid) => {
                const profile = await Profile.findById(aid).select("-password").lean();
                return profile
                    ? { success: true, data: { profile } }
                    : { success: false, data: null, note: "Profile not found." };
            },
            "Admin Profile and Password::updateProfile": async (p, aid) => {
                const updateData: Record<string, unknown> = {};
                for (const [k, v] of Object.entries(p)) {
                    if (!["password", "role"].includes(k) && v !== undefined) updateData[k] = v;
                }
                const updated = await Profile.findByIdAndUpdate(aid, { $set: updateData }, { new: true }).select("-password").lean();
                return updated
                    ? { success: true, data: { profile: updated } }
                    : { success: false, data: null, note: "Profile not found." };
            },

            // ── Mandatory Info ─────────────────────────────────────────────
            "Mandatory Info Configuration::update": async (p) => {
                const MandatoryInfoRepository = (await import("@/repository/Users/mandatoryInfo.repository")).default;
                const repo = new MandatoryInfoRepository();
                const res = await repo.updateMandatoryInfo(
                    String(p.email || ""),
                    String(p.phone || ""),
                    String(p.pregnancy_stage || ""),
                    p.trimester ? String(p.trimester) : undefined,
                );
                return { success: res.success, data: res.data, note: res.message };
            },
        };

        return handlers[key] || null;
    }
}

export default new AdminServiceExecutor();
