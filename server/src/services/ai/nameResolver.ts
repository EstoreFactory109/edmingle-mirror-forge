import { Types } from "mongoose";
import Course from "@/models/Courses/course.model";
import Batch from "@/models/Courses/batches.model";
import BatchSchedule from "@/models/Courses/batch_schedules";
import Category from "@/models/Courses/categories.model";
import Curriculum from "@/models/Curriculum/curriculum.model";
import CurriculumSection from "@/models/Curriculum/curriculum_sections.model";
import CurriculumMaterial from "@/models/Curriculum/curriculum_materials.model";
import Profile from "@/models/Profile/profile.model";
import logger from "@/utils/logger";

export type ResolveResult =
    | { resolved: true; id: string; label: string }
    | { resolved: false; reason: "not_found"; message: string }
    | { resolved: false; reason: "ambiguous"; candidates: { id: string; label: string }[] };

function escapeRegex(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function findByTitle(
    model: any,
    titleField: string,
    query: string,
    scopeFilter: Record<string, unknown> = {},
    populateField?: string,
    extraSelectFields?: string,
): Promise<ResolveResult> {
    const escaped = escapeRegex(query.trim());

    let selectFields = populateField
        ? `_id ${titleField} ${populateField}`
        : `_id ${titleField}`;
    if (extraSelectFields) selectFields += ` ${extraSelectFields}`;
    const populateOpts = populateField
        ? { path: populateField, select: "title name" }
        : undefined;

    const exactFilter = { ...scopeFilter, [titleField]: { $regex: `^${escaped}$`, $options: "i" } };
    let q = model.find(exactFilter).select(selectFields).limit(10);
    if (populateOpts) q = q.populate(populateOpts);
    const exactMatches = await q.lean();

    if (exactMatches.length === 1) {
        return { resolved: true, id: exactMatches[0]._id.toString(), label: buildLabel(exactMatches[0], titleField, populateField) };
    }

    if (exactMatches.length > 1) {
        return {
            resolved: false,
            reason: "ambiguous",
            candidates: exactMatches.map((m: any) => ({
                id: m._id.toString(),
                label: buildLabel(m, titleField, populateField),
            })),
        };
    }

    const containsFilter = { ...scopeFilter, [titleField]: { $regex: escaped, $options: "i" } };
    let q2 = model.find(containsFilter).select(selectFields).limit(10);
    if (populateOpts) q2 = q2.populate(populateOpts);
    const partialMatches = await q2.lean();

    if (partialMatches.length === 0) {
        return { resolved: false, reason: "not_found", message: `No ${titleField} matching "${query}" was found.` };
    }

    if (partialMatches.length === 1) {
        return { resolved: true, id: partialMatches[0]._id.toString(), label: partialMatches[0][titleField] };
    }

    return {
        resolved: false,
        reason: "ambiguous",
        candidates: partialMatches.map((m: any) => ({
            id: m._id.toString(),
            label: buildLabel(m, titleField, populateField),
        })),
    };
}

const PARENT_LABELS: Record<string, string> = {
    course_id: "Course",
    curriculum_id: "Curriculum",
    section_id: "Section",
    batch_id: "Batch",
};

function buildLabel(doc: any, titleField: string, populateField?: string): string {
    let label = doc[titleField] || doc._id.toString();
    const extras: string[] = [];

    if (populateField && doc[populateField] && typeof doc[populateField] === "object") {
        const parent = doc[populateField];
        const parentName = parent.title || parent.name || "";
        const parentLabel = PARENT_LABELS[populateField] || "Parent";
        if (parentName) extras.push(`${parentLabel}: ${parentName}`);
    }

    if (doc.start_date) {
        const d = new Date(doc.start_date);
        extras.push(`Starts: ${d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`);
    }

    if (extras.length > 0) label += ` (${extras.join(", ")})`;
    return label;
}

export async function resolveCourse(nameOrId: string): Promise<ResolveResult> {
    if (Types.ObjectId.isValid(nameOrId)) {
        const doc = await Course.findById(nameOrId).select("_id title").lean();
        if (doc) return { resolved: true, id: doc._id.toString(), label: doc.title };
        return { resolved: false, reason: "not_found", message: `No course found with ID "${nameOrId}".` };
    }
    return findByTitle(Course, "title", nameOrId);
}

export async function resolveBatch(nameOrId: string, courseId?: string): Promise<ResolveResult> {
    if (Types.ObjectId.isValid(nameOrId)) {
        const doc = await Batch.findById(nameOrId).select("_id title start_date").populate({ path: "course_id", select: "title" }).lean();
        if (doc) return { resolved: true, id: doc._id.toString(), label: buildLabel(doc as any, "title", "course_id") };
        return { resolved: false, reason: "not_found", message: `No batch found with ID "${nameOrId}".` };
    }
    const scope: Record<string, unknown> = {};
    if (courseId && Types.ObjectId.isValid(courseId)) scope.course_id = courseId;
    return findByTitle(Batch, "title", nameOrId, scope, "course_id", "start_date");
}

export async function resolveCategory(nameOrId: string): Promise<ResolveResult> {
    if (Types.ObjectId.isValid(nameOrId)) {
        const doc = await Category.findById(nameOrId).select("_id name").lean();
        if (doc) return { resolved: true, id: doc._id.toString(), label: (doc as any).name };
        return { resolved: false, reason: "not_found", message: `No category found with ID "${nameOrId}".` };
    }
    return findByTitle(Category, "name", nameOrId);
}

export async function resolveCurriculum(nameOrId: string, courseId?: string): Promise<ResolveResult> {
    if (Types.ObjectId.isValid(nameOrId)) {
        const doc = await Curriculum.findById(nameOrId).select("_id name").lean();
        if (doc) return { resolved: true, id: doc._id.toString(), label: (doc as any).name };
        return { resolved: false, reason: "not_found", message: `No curriculum found with ID "${nameOrId}".` };
    }
    const scope: Record<string, unknown> = {};
    if (courseId && Types.ObjectId.isValid(courseId)) scope.course_id = courseId;
    return findByTitle(Curriculum, "name", nameOrId, scope, "course_id");
}

export async function resolveSection(nameOrId: string, curriculumId?: string): Promise<ResolveResult> {
    if (Types.ObjectId.isValid(nameOrId)) {
        const doc = await CurriculumSection.findById(nameOrId).select("_id name").lean();
        if (doc) return { resolved: true, id: doc._id.toString(), label: (doc as any).name };
        return { resolved: false, reason: "not_found", message: `No section found with ID "${nameOrId}".` };
    }
    const scope: Record<string, unknown> = {};
    if (curriculumId && Types.ObjectId.isValid(curriculumId)) scope.curriculum_id = curriculumId;
    return findByTitle(CurriculumSection, "name", nameOrId, scope, "curriculum_id");
}

export async function resolveMaterial(nameOrId: string, sectionId?: string): Promise<ResolveResult> {
    if (Types.ObjectId.isValid(nameOrId)) {
        const doc = await CurriculumMaterial.findById(nameOrId).select("_id title").lean();
        if (doc) return { resolved: true, id: doc._id.toString(), label: (doc as any).title };
        return { resolved: false, reason: "not_found", message: `No material found with ID "${nameOrId}".` };
    }
    const scope: Record<string, unknown> = {};
    if (sectionId && Types.ObjectId.isValid(sectionId)) scope.section_id = sectionId;
    return findByTitle(CurriculumMaterial, "title", nameOrId, scope, "section_id");
}

export async function resolveUser(nameOrEmail: string, role?: "student" | "trainer" | "admin"): Promise<ResolveResult> {
    if (Types.ObjectId.isValid(nameOrEmail)) {
        const filter: any = { _id: nameOrEmail };
        if (role) filter.role = role;
        const doc = await Profile.findOne(filter).select("_id first_name last_name email").lean();
        if (doc) return { resolved: true, id: doc._id.toString(), label: `${(doc as any).first_name} ${(doc as any).last_name} (${(doc as any).email})` };
        return { resolved: false, reason: "not_found", message: `No ${role || "user"} found with ID "${nameOrEmail}".` };
    }

    const trimmed = nameOrEmail.trim();
    const roleFilter: Record<string, unknown> = role ? { role } : {};

    if (trimmed.includes("@")) {
        const doc = await Profile.findOne({ ...roleFilter, email: { $regex: `^${escapeRegex(trimmed)}$`, $options: "i" } })
            .select("_id first_name last_name email").lean();
        if (doc) return { resolved: true, id: doc._id.toString(), label: `${(doc as any).first_name} ${(doc as any).last_name} (${(doc as any).email})` };
        return { resolved: false, reason: "not_found", message: `No ${role || "user"} found with email "${trimmed}".` };
    }

    if (/^\+?\d[\d\s\-()]{5,}$/.test(trimmed)) {
        const digits = trimmed.replace(/\D/g, "");
        const doc = await Profile.findOne({ ...roleFilter, phone: { $regex: digits, $options: "i" } })
            .select("_id first_name last_name email phone").lean();
        if (doc) return { resolved: true, id: doc._id.toString(), label: `${(doc as any).first_name} ${(doc as any).last_name} (${(doc as any).phone})` };
        return { resolved: false, reason: "not_found", message: `No ${role || "user"} found with phone "${trimmed}".` };
    }

    const nameParts = trimmed.split(/\s+/);
    let nameFilter: Record<string, unknown>;
    if (nameParts.length >= 2) {
        nameFilter = {
            ...roleFilter,
            first_name: { $regex: escapeRegex(nameParts[0]), $options: "i" },
            last_name: { $regex: escapeRegex(nameParts.slice(1).join(" ")), $options: "i" },
        };
    } else {
        nameFilter = {
            ...roleFilter,
            $or: [
                { first_name: { $regex: escapeRegex(trimmed), $options: "i" } },
                { last_name: { $regex: escapeRegex(trimmed), $options: "i" } },
            ],
        };
    }

    const matches = await Profile.find(nameFilter).select("_id first_name last_name email").limit(10).lean();

    if (matches.length === 0) {
        return { resolved: false, reason: "not_found", message: `No ${role || "user"} found matching "${trimmed}".` };
    }
    if (matches.length === 1) {
        const m = matches[0] as any;
        return { resolved: true, id: m._id.toString(), label: `${m.first_name} ${m.last_name} (${m.email})` };
    }
    return {
        resolved: false,
        reason: "ambiguous",
        candidates: matches.map((m: any) => ({
            id: m._id.toString(),
            label: `${m.first_name} ${m.last_name} (${m.email})`,
        })),
    };
}

export async function resolveSchedule(
    batchNameOrId: string,
    dayOfWeek?: number,
    startTime?: string,
): Promise<ResolveResult> {
    const batchResult = await resolveBatch(batchNameOrId);
    if (!batchResult.resolved) return batchResult;

    const filter: Record<string, unknown> = { batch_id: batchResult.id };
    if (dayOfWeek !== undefined) filter.day_of_week = dayOfWeek;
    if (startTime) filter.start_time = startTime;

    const schedules = await BatchSchedule.find(filter).select("_id day_of_week start_time end_time").lean();

    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

    if (schedules.length === 0) {
        return { resolved: false, reason: "not_found", message: `No schedule found for batch "${batchResult.label}" with the given criteria.` };
    }
    if (schedules.length === 1) {
        const s = schedules[0] as any;
        return { resolved: true, id: s._id.toString(), label: `${dayNames[s.day_of_week]} ${s.start_time}–${s.end_time}` };
    }
    return {
        resolved: false,
        reason: "ambiguous",
        candidates: schedules.map((s: any) => ({
            id: s._id.toString(),
            label: `${dayNames[s.day_of_week]} ${s.start_time}–${s.end_time}`,
        })),
    };
}

export type EntityType = "course" | "batch" | "category" | "curriculum" | "section" | "material" | "student" | "trainer" | "admin" | "schedule";

export async function resolveEntity(
    entityType: EntityType,
    nameOrId: string,
    scopeId?: string,
    extra?: { dayOfWeek?: number; startTime?: string },
): Promise<ResolveResult> {
    switch (entityType) {
        case "course": return resolveCourse(nameOrId);
        case "batch": return resolveBatch(nameOrId, scopeId);
        case "category": return resolveCategory(nameOrId);
        case "curriculum": return resolveCurriculum(nameOrId, scopeId);
        case "section": return resolveSection(nameOrId, scopeId);
        case "material": return resolveMaterial(nameOrId, scopeId);
        case "student": return resolveUser(nameOrId, "student");
        case "trainer": return resolveUser(nameOrId, "trainer");
        case "admin": return resolveUser(nameOrId, "admin");
        case "schedule": return resolveSchedule(nameOrId, extra?.dayOfWeek, extra?.startTime);
        default:
            logger.warn(`Unknown entity type for resolution: ${entityType}`);
            return { resolved: false, reason: "not_found", message: `Unknown entity type "${entityType}".` };
    }
}
