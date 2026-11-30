import Funnel from "@/models/Funnel/funnel.model";
import Profile from "@/models/Profile/profile.model";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import { IFunnel, IFunnelWeekOneRow } from "@/Types/Models.Types";
import { env } from "@/config/configurations";
import { mintShareToken, slugCandidates, sourceFingerprint } from "@/services/Funnel/funnelSlug";
import { buildFunnelPayload, deriveBatchOptions, GenerateInput, mandateMaxNeedsAttention, resolveRecurringPaise, QuizSettingsInput } from "@/services/Funnel/funnelGenerator.service";
import mongoose from "mongoose";
import Course from "@/models/Courses/course.model";
import FunnelSourceRepository from "./funnelSource.repository";

/**
 * Funnel persistence.
 *
 * Role is re-checked here as well as in the route middleware, following the
 * house pattern (see category.repository): the middleware is the gate, this is
 * the belt, and a future internal caller that skips the router still cannot
 * mutate a funnel without an admin.
 */

export type PublishWarning =
    | 'testimonials_are_seed'
    | 'batch_options_are_placeholder'
    | 'modules_incomplete'
    | 'trainer_missing'
    | 'trainer_bio_missing'
    | 'trainer_photo_missing'
    | 'mandate_max_below_recurring';

class FunnelRepository {
    private source = new FunnelSourceRepository();

    private requireAdmin = async (userId: string) => {
        const profile = await Profile.findById(userId).select("role");
        if (!profile) {
            logger.error("Profile not found");
            return new serviceResponse<null>(false, 404, "Profile not found", null);
        }
        if (profile.role !== "admin") {
            logger.error("User is not an admin");
            return new serviceResponse<null>(false, 403, "User is not an admin", null);
        }
        return null;
    };

    /**
     * Things worth telling an admin before a funnel goes live.
     *
     * These WARN, they do not block. One-click generation is the whole point of
     * the feature, and a funnel that refuses to publish because a photo is
     * missing would defeat it. The seed-testimonial warning is the important
     * one: without it, invented-looking reviews reach a public page unnoticed.
     */
    collectWarnings = (funnel: IFunnel): PublishWarning[] => {
        const w: PublishWarning[] = [];
        if (funnel.content?.testimonials?.some((t) => t.is_seed)) w.push('testimonials_are_seed');
        if (funnel.content?.batch_options_are_placeholder) w.push('batch_options_are_placeholder');
        if (funnel.content?.modules_incomplete) w.push('modules_incomplete');
        if (!funnel.trainer?.name) w.push('trainer_missing');
        else {
            if (!funnel.trainer?.bio) w.push('trainer_bio_missing');
            if (!funnel.trainer?.photo_url) w.push('trainer_photo_missing');
        }
        // No book_photo warning: the template ships the product shot as its
        // default, so the page always shows a real photograph. Warning about a
        // photo the admin can plainly see on the page would be noise.
        if (funnel.offer && funnel.offer.mandate_max_amount < funnel.offer.recurring_amount) {
            w.push('mandate_max_below_recurring');
        }
        return w;
    };

    /**
     * Turns the admin's language rows (a label and a course each) into the
     * funnel's language options, with every option's batch times read from its
     * own course — the times on the plan screen and the batch joined after
     * payment both come from the language she picks.
     *
     * Refuses rather than saving a language that would break checkout: a
     * course with no class times yet, or no monthly price when the funnel does
     * not set one itself. One language alone is refused too, because the
     * language screen only appears for two or more.
     */
    private buildLanguageOptions = async (
        rows: { label: string; course_id: string }[],
        funnelRecurringPaise: number | null | undefined
    ): Promise<{ ok: true; options: NonNullable<IFunnel['language_options']> } | { ok: false; message: string }> => {
        if (rows.length === 0) return { ok: true, options: [] };
        if (rows.length === 1) return { ok: false, message: "Add at least two languages, or remove them all." };
        if (rows.length > 6) return { ok: false, message: "A funnel can offer at most 6 languages." };

        const options: NonNullable<IFunnel['language_options']> = [];
        const seenLabels = new Set<string>();
        const seenCourses = new Set<string>();
        const seenIds = new Set<string>();

        for (const row of rows) {
            const label = String(row?.label ?? '').trim().slice(0, 80);
            const courseId = String(row?.course_id ?? '').trim();
            if (!label) return { ok: false, message: "Every language needs a name, like Hindi." };
            if (!mongoose.isValidObjectId(courseId)) return { ok: false, message: `Pick a course for ${label}.` };
            if (seenLabels.has(label.toLowerCase())) return { ok: false, message: `${label} is listed twice.` };
            if (seenCourses.has(courseId)) return { ok: false, message: `${label} uses a course another language already uses.` };
            seenLabels.add(label.toLowerCase());
            seenCourses.add(courseId);

            const source = await this.source.loadSource(courseId);
            if (!source.success || !source.data) return { ok: false, message: `${label}: the course was not found.` };
            const { course, batches } = source.data;

            if (!funnelRecurringPaise && !resolveRecurringPaise(course as any, null).ok) {
                return { ok: false, message: `${label}: "${course.title}" has no monthly price, so checkout would refuse it.` };
            }

            const { options: batchOptions, isPlaceholder } = deriveBatchOptions(batches);
            if (isPlaceholder) {
                return { ok: false, message: `${label}: "${course.title}" has no batch with a class time yet.` };
            }

            const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36) || 'lang';
            let id = base;
            for (let n = 2; seenIds.has(id); n++) id = `${base}-${n}`;
            seenIds.add(id);

            options.push({ id, label, course_id: course._id, batch_options: batchOptions } as any);
        }

        return { ok: true, options };
    };

    /**
     * Generates a funnel for a course.
     *
     * Slug collisions are resolved by attempting the insert and catching the
     * unique-index violation, walking the candidate list. A findOne pre-check
     * races: two admins generating funnels for similarly-titled courses at the
     * same instant both see "free", and one insert then fails anyway.
     */
    generateFunnel = async (
        courseId: string,
        userId: string,
        overrides?: GenerateInput['overrides'] & { slug?: string | null }
    ) => {
        const denied = await this.requireAdmin(userId);
        if (denied) return denied;

        const source = await this.source.loadSource(courseId);
        if (!source.success || !source.data) {
            return new serviceResponse<null>(false, source.status, source.message, null);
        }

        const { course, batches, materials, materialTitles, trainer } = source.data;

        const built = buildFunnelPayload({
            course, batches, materials, materialTitles, trainer, overrides
        });

        if (!built.ok) {
            // A money page must never advertise a price nobody approved, so this
            // refuses instead of deriving one. The admin UI turns the code into a
            // prompt for the missing number.
            logger.error(`Funnel generate refused for course ${courseId}: ${built.code}`);
            const message = built.code === 'AMBIGUOUS_MONTHLY_PRICE'
                ? "This course has more than one 1-month price. Pick which one bills monthly, or set the funnel's price directly."
                : "This course has no 1-month price to bill monthly. Add one, or set the funnel's price directly.";
            return new serviceResponse<{ code: string }>(false, 409, message, { code: built.code });
        }

        const payload = built.payload;
        const fingerprint = sourceFingerprint({
            price: course?.price, recurring_price_id: course?.recurring_price_id,
            batches: batches.map((b: any) => ({ id: String(b._id), schedule: b.schedule })),
            materials: materialTitles, trainer: trainer ? String((trainer as any)._id) : null
        });

        const requestedSlug = overrides?.slug?.trim();
        const candidates = requestedSlug
            ? [requestedSlug]
            : [...(function* (title: string) { let i = 0; for (const c of slugCandidates(title)) { if (i++ >= 25) return; yield c; } })(payload.name)];

        let lastError: any = null;
        for (const slug of candidates) {
            try {
                const created = await Funnel.create({
                    course_id: courseId,
                    slug,
                    previous_slugs: [],
                    share_token: mintShareToken(),
                    template: 'p101_week1_v1',
                    status: 'draft',
                    name: payload.name,
                    created_by: userId,
                    source_synced_at: new Date(),
                    source_fingerprint: fingerprint,
                    demo_video_url: overrides?.demoVideoUrl?.trim() || "",
                    offer: payload.offer,
                    theme: payload.theme,
                    branding: payload.branding,
                    trainer: payload.trainer,
                    content: {
                        ...payload.content,
                        // The caption belongs to the book asset slot, which ships
                        // empty; keep the copy so the empty state still reads well.
                        assets: []
                    }
                });

                const warnings = this.collectWarnings(created);
                if (mandateMaxNeedsAttention(payload.offer.recurring_amount, env.funnelMandateMaxPaise)) {
                    logger.error(
                        `Funnel ${created.slug}: configured mandate ceiling (${env.funnelMandateMaxPaise} paise) is below the ` +
                        `recurring amount (${payload.offer.recurring_amount} paise). Raise the account-level UPI mandate cap ` +
                        `in the Razorpay dashboard, or the first recurring debit will be declined.`
                    );
                }

                logger.info(`Funnel generated: ${created.slug} for course ${courseId} (source=${built.recurringSource})`);
                return new serviceResponse<{ funnel: IFunnel; warnings: PublishWarning[] }>(
                    true, 201, "Funnel generated successfully", { funnel: created, warnings }
                );
            } catch (error: any) {
                if (error?.code === 11000) {
                    // A duplicate on `slug` is expected and retried. A duplicate on
                    // share_token means a 6-byte random collision, so retry too.
                    lastError = error;
                    continue;
                }
                if (error?.name === 'ValidationError') {
                    const first = Object.values(error.errors || {})[0] as any;
                    logger.error(`Funnel validation failed: ${first?.message || error.message}`);
                    return new serviceResponse<null>(false, 400, first?.message || "Funnel could not be created", null);
                }
                logger.error(`Funnel could not be created: ${error?.message ?? error}`);
                return new serviceResponse<null>(false, 500, "Funnel could not be created", null);
            }
        }

        // Only reachable when an explicitly requested slug is taken, or when 25
        // generated candidates all collided.
        if (requestedSlug) {
            return new serviceResponse<{ code: string }>(false, 409, "That link is already in use. Pick another.", { code: 'SLUG_TAKEN' });
        }
        logger.error(`Funnel slug generation exhausted for course ${courseId}: ${lastError?.message ?? 'unknown'}`);
        return new serviceResponse<null>(false, 500, "Could not allocate a funnel link", null);
    };

    /**
     * Resolves a public key: current slug, then a previous slug, then the opaque
     * share token. Renaming a live funnel therefore never 404s a link that is
     * already in an ad or a WhatsApp forward.
     */
    findByPublicKey = async (key: string, includeDrafts = false) => {
        const statusFilter = includeDrafts ? {} : { status: 'published' };
        const lowered = (key || "").trim().toLowerCase();

        let funnel = await Funnel.findOne({ slug: lowered, ...statusFilter });
        if (!funnel) funnel = await Funnel.findOne({ previous_slugs: lowered, ...statusFilter });
        // share_token is case-sensitive base64url, so it is matched on the raw key.
        if (!funnel) funnel = await Funnel.findOne({ share_token: (key || "").trim(), ...statusFilter });

        if (!funnel) {
            return new serviceResponse<null>(false, 404, "Funnel not found", null);
        }
        return new serviceResponse<{ funnel: IFunnel }>(true, 200, "Funnel fetched successfully", { funnel });
    };

    getFunnelById = async (id: string, userId: string) => {
        const denied = await this.requireAdmin(userId);
        if (denied) return denied;

        const funnel = await Funnel.findById(id);
        if (!funnel) return new serviceResponse<null>(false, 404, "Funnel not found", null);

        return new serviceResponse<{ funnel: IFunnel; warnings: PublishWarning[] }>(
            true, 200, "Funnel fetched successfully", { funnel, warnings: this.collectWarnings(funnel) }
        );
    };

    getAllFunnels = async (userId: string, courseId?: string, status?: string, q?: string) => {
        const denied = await this.requireAdmin(userId);
        if (denied) return denied;

        // Archived funnels are hidden by default but reachable with an explicit
        // status filter — archiving must not be a black hole.
        //
        // Deleted ones are different: they are tombstones kept only to hold
        // their slug, so they are excluded from EVERY view including an
        // explicit filter. Asking for them by name should return nothing.
        if (status === 'deleted') {
            return new serviceResponse<{ funnels: unknown[] }>(true, 200, "Funnels fetched successfully", { funnels: [] });
        }
        const query: Record<string, unknown> = status
            ? { status }
            : { status: { $nin: ['archived', 'deleted'] } };
        if (courseId) query.course_id = courseId;
        if (q?.trim()) {
            const safe = q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            query.$or = [
                { name: { $regex: safe, $options: "i" } },
                { slug: { $regex: safe, $options: "i" } }
            ];
        }

        const funnels = await Funnel.find(query)
            .select("_id course_id slug share_token status name whatsapp_label whatsapp_short_flow whatsapp_intro_videos view_count start_count checkout_count published_at source_synced_at createdAt updatedAt demo_video_url offer.recurring_amount offer.recurring_interval offer.first_period_amount")
            .populate({ path: "course_id", select: "_id title" })
            .sort({ createdAt: -1 })
            .lean();

        return new serviceResponse<{ funnels: unknown[] }>(true, 200, "Funnels fetched successfully", { funnels });
    };

    /**
     * Courses an admin can build a funnel from, searchable.
     *
     * A dedicated endpoint rather than reusing /course/all-course, which is
     * cursor-paginated ten at a time with no search and returns whole course
     * documents (populated trainers, categories, curriculums) — far too heavy to
     * fill a dropdown, and impossible to search without walking every page.
     *
     * It also reports `has_monthly_price` and `funnel_count`, so the picker can
     * warn BEFORE a course is chosen. Generation refuses a course with no single
     * 1-month price, and finding that out after picking is a worse experience
     * than being told up front.
     */
    listCourseOptions = async (userId: string, q?: string, limit = 25, courseIds?: string[]) => {
        const denied = await this.requireAdmin(userId);
        if (denied) return denied;

        const query: Record<string, unknown> = {};
        if (q?.trim()) {
            // Escaped so a stray "(" or "*" in the box cannot throw a regex error
            // or turn into an expensive pattern.
            const safe = q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            query.title = { $regex: safe, $options: "i" };
        }
        if (courseIds?.length) query._id = { $in: courseIds.filter((id) => mongoose.isValidObjectId(id)).slice(0, 50) };

        const courses = await Course.find(query)
            .select("_id title is_published hidden price recurring_price_id")
            .sort({ createdAt: -1 })
            .limit(Math.min(Math.max(limit, 1), 50))
            .lean();

        const ids = courses.map((c: any) => c._id);
        // One grouped count rather than a query per row.
        const counts = ids.length
            ? await Funnel.aggregate([
                { $match: { course_id: { $in: ids }, status: { $ne: 'archived' } } },
                { $group: { _id: "$course_id", n: { $sum: 1 } } }
            ])
            : [];
        const countByCourse = new Map(counts.map((c: any) => [String(c._id), c.n]));

        const options = courses.map((course: any) => {
            const resolved = resolveRecurringPaise(course, null);
            return {
                _id: String(course._id),
                title: course.title,
                is_published: !!course.is_published,
                hidden: !!course.hidden,
                has_monthly_price: resolved.ok,
                // Surfaced so the picker can explain WHY a course needs a price
                // typed in, rather than just refusing it.
                price_issue: resolved.ok ? null : resolved.code,
                monthly_amount: resolved.ok ? resolved.paise : null,
                funnel_count: countByCourse.get(String(course._id)) ?? 0
            };
        });

        return new serviceResponse<{ courses: unknown[] }>(true, 200, "Course options fetched", { courses: options });
    };

    /**
     * Edits a funnel's name, link and pricing.
     *
     * Renaming the slug PRESERVES the old one in previous_slugs, so a link
     * already sitting in an ad or a WhatsApp forward keeps resolving. That is
     * also why deletion archives rather than removes (see deleteFunnel).
     */
    updateFunnel = async (
        id: string,
        userId: string,
        patch: {
            name?: string;
            slug?: string;
            first_period_amount?: number | null;
            first_period_days?: number | null;
            recurring_amount?: number | null;
            /** Only affects NEW purchases: each existing mandate keeps its own plan. */
            recurring_interval?: 'weekly' | 'monthly';
            mandate_max_amount?: number | null;
                    demo_video_url?: string;
            /** WhatsApp menu name; '' clears it, undefined leaves it. */
            whatsapp_label?: string;
            whatsapp_short_flow?: boolean;
            /** '' clears it, undefined leaves it. */
            whatsapp_intro_videos?: string;
            /**
             * The first-week routine, written by hand.
             *
             * An array REPLACES the routine and pins it as manual, so resync
             * stops overwriting it. `null` releases it back to being derived
             * from the course on the next refresh.
             */
            week_one_rows?: IFunnelWeekOneRow[] | null;
            quiz_settings?: QuizSettingsInput;
            /** Replaces the language choices; [] removes them. undefined leaves them untouched. */
            language_options?: { label: string; course_id: string }[];
        }
    ) => {
        const denied = await this.requireAdmin(userId);
        if (denied) return denied;

        const funnel = await Funnel.findById(id);
        if (!funnel) return new serviceResponse<null>(false, 404, "Funnel not found", null);
        // A tombstone exists only to hold its slug. It must read as gone.
        if (funnel.status === 'deleted') return new serviceResponse<null>(false, 404, "Funnel not found", null);

        if (patch.name?.trim()) funnel.name = patch.name.trim();

        if (typeof patch.first_period_amount === 'number') funnel.offer.first_period_amount = patch.first_period_amount;
        if (typeof patch.first_period_days === 'number') funnel.offer.first_period_days = patch.first_period_days;
        if (typeof patch.recurring_amount === 'number') funnel.offer.recurring_amount = patch.recurring_amount;
        if (patch.recurring_interval === 'weekly' || patch.recurring_interval === 'monthly') {
            funnel.offer.recurring_interval = patch.recurring_interval;
        }
        if (typeof patch.mandate_max_amount === 'number') funnel.offer.mandate_max_amount = patch.mandate_max_amount;
        // Explicit undefined check: '' is a deliberate "remove the demo".
        if (patch.demo_video_url !== undefined) funnel.demo_video_url = patch.demo_video_url.trim();
        if (patch.whatsapp_label !== undefined) funnel.whatsapp_label = patch.whatsapp_label.trim().slice(0, 80);
        if (typeof patch.whatsapp_short_flow === 'boolean') funnel.whatsapp_short_flow = patch.whatsapp_short_flow;
        if (patch.whatsapp_intro_videos !== undefined) funnel.whatsapp_intro_videos = patch.whatsapp_intro_videos.trim().slice(0, 2000);

        if (patch.quiz_settings) {
            const quiz = funnel.content.quiz;
            const settings = patch.quiz_settings;
            if (typeof settings.show_due_date === 'boolean') quiz.show_due_date = settings.show_due_date;
            if (settings.welcome_text !== undefined) quiz.welcome_text = String(settings.welcome_text).trim();
            if (settings.name_label !== undefined) quiz.name_label = String(settings.name_label).trim();
            if (settings.last_name_label !== undefined) quiz.last_name_label = String(settings.last_name_label).trim();
            if (settings.due_date_label !== undefined) quiz.due_date_label = String(settings.due_date_label).trim();
            if (settings.continue_cta !== undefined) quiz.continue_cta = String(settings.continue_cta).trim();
            const firstQuestion = quiz.questions.find((question) => question.kind === 'name_date');
            if (firstQuestion) {
                if (settings.intro_text !== undefined) firstQuestion.intro = String(settings.intro_text).trim();
                if (settings.question_title !== undefined) firstQuestion.title = String(settings.question_title).trim();
                if (settings.question_subtitle !== undefined) firstQuestion.subtitle = String(settings.question_subtitle).trim();
            }
        }

        if (patch.week_one_rows !== undefined) {
            if (patch.week_one_rows === null) {
                // Hand it back to the course. Existing rows stay visible until
                // the next resync rather than blanking the section immediately.
                funnel.content.week_one.rows_source = 'derived';
            } else {
                const cleaned: IFunnelWeekOneRow[] = [];
                for (const row of patch.week_one_rows) {
                    const title = String(row?.session_title ?? '').trim();
                    // A row with no title is how the editor says "no session
                    // that day", so it is dropped rather than rejected.
                    if (!title) continue;
                    const day = Number(row?.day_of_week);
                    if (!Number.isInteger(day) || day < 0 || day > 6) {
                        return new serviceResponse<null>(false, 400, "Each routine row needs a day between Sunday and Saturday.", null);
                    }
                    const mode = row?.mode === 'recorded' || row?.mode === 'none' ? row.mode : 'live';
                    const mins = Number(row?.duration_minutes);

                    // The schema rejects a bad time too, but its message names
                    // the field rather than the day, which is no help to whoever
                    // is filling in seven rows.
                    const startTime = row?.fixed_start_time ? String(row.fixed_start_time).trim() : '';
                    if (startTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
                        return new serviceResponse<null>(
                            false, 400,
                            `"${title}" has an invalid start time. Use a 24-hour time like 06:30, or leave it empty to follow the visitor's batch time.`,
                            null
                        );
                    }

                    cleaned.push({
                        day_of_week: day,
                        session_title: title.slice(0, 200),
                        restricted_title: String(row?.restricted_title ?? '').trim().slice(0, 200),
                        // null means "follows the batch time the visitor picked",
                        // which is what a hand-written routine usually wants.
                        fixed_start_time: startTime || null,
                        duration_minutes: Number.isFinite(mins) && mins > 0 ? Math.round(mins) : null,
                        mode,
                        note: String(row?.note ?? '').trim().slice(0, 300)
                    } as IFunnelWeekOneRow);
                }
                funnel.content.week_one.rows = cleaned as typeof funnel.content.week_one.rows;
                funnel.content.week_one.rows_source = 'manual';
            }
        }

        if (patch.language_options !== undefined) {
            const built = await this.buildLanguageOptions(patch.language_options, funnel.offer?.recurring_amount);
            if (!built.ok) return new serviceResponse<null>(false, 400, built.message, null);
            funnel.language_options = built.options as typeof funnel.language_options;
        }

        const wantedSlug = patch.slug?.trim().toLowerCase();
        const slugChanged = !!wantedSlug && wantedSlug !== funnel.slug;
        if (slugChanged) {
            const previous = funnel.slug;
            funnel.slug = wantedSlug as string;
            // Keep every slug this funnel has ever had, so old links survive.
            if (!funnel.previous_slugs.includes(previous)) funnel.previous_slugs.push(previous);
        }

        try {
            await funnel.save();
        } catch (error: any) {
            if (error?.code === 11000) {
                return new serviceResponse<{ code: string }>(false, 409, "That link is already in use. Pick another.", { code: 'SLUG_TAKEN' });
            }
            if (error?.name === 'ValidationError') {
                const first = Object.values(error.errors || {})[0] as any;
                return new serviceResponse<null>(false, 400, first?.message || "Funnel could not be updated", null);
            }
            logger.error(`Funnel ${id} could not be updated: ${error?.message ?? error}`);
            return new serviceResponse<null>(false, 500, "Funnel could not be updated", null);
        }

        logger.info(`Funnel ${funnel.slug} updated by ${userId}${slugChanged ? ' (slug changed)' : ''}`);
        return new serviceResponse<{ funnel: IFunnel; warnings: PublishWarning[] }>(
            true, 200, "Funnel updated", { funnel, warnings: this.collectWarnings(funnel) }
        );
    };

    /**
     * The signed-in visitor's own quiz answers for this funnel.
     *
     * Exists because the funnel's quiz state is COMPONENT state: arriving from
     * a WhatsApp link is a fresh page load, so without this the plan screen
     * would render its defaults and tell someone in week 32 that they are in
     * week 24. A wrong week on a money page is worse than a generic one.
     *
     * Reads the newest lead for this funnel belonging to THIS user — never a
     * lead identified by anything in the request — and returns only what the
     * plan screen needs to render.
     */
    getMyAnswers = async (userId: string, key: string) => {
        const FunnelLead = (await import("@/models/Funnel/funnelLead.model")).default;

        const funnel = await Funnel.findOne({
            status: 'published',
            $or: [{ slug: key }, { previous_slugs: key }, { share_token: key }]
        }).select("_id slug previous_slugs");
        if (!funnel) return new serviceResponse<null>(false, 404, "Funnel not found", null);

        const slugs = [funnel.slug, ...(funnel.previous_slugs ?? [])];
        const lead = await FunnelLead.findOne({
            profile_id: userId,
            $or: [{ funnel_id: funnel._id }, { funnel_slug: { $in: slugs } }]
        }).sort({ createdAt: -1 }).select("answers week").lean();

        if (!lead) {
            // Not an error: a visitor can reach the plan screen without ever
            // having completed the quiz on this device.
            return new serviceResponse<{ answers: Record<string, string>; week: number | null; due_date: string | null }>(
                true, 200, "No saved answers", { answers: {}, week: null, due_date: null }
            );
        }

        const answers: Record<string, string> = {};
        let dueDate: string | null = null;
        for (const a of (lead as any).answers ?? []) {
            const key_ = String(a?.question_key ?? '');
            const value = String(a?.answer ?? '');
            if (!key_ || !value) continue;
            if (key_ === 'due_date' || key_ === 'dueDate') { dueDate = value; continue; }
            // `week` is numeric and travels in its own field.
            if (key_ === 'week') continue;
            answers[key_] = value;
        }

        return new serviceResponse<{ answers: Record<string, string>; week: number | null; due_date: string | null }>(
            true, 200, "Saved answers", {
                answers,
                week: typeof (lead as any).week === 'number' ? (lead as any).week : null,
                due_date: dueDate
            }
        );
    };

    /**
     * Re-reads the course and refreshes the funnel's snapshot in place.
     *
     * A funnel is a snapshot, which is what keeps a live ad's money page stable
     * while an admin edits a course. The cost is staleness: add a batch or move
     * a class time and the page keeps advertising what was true on the day it
     * was generated. Re-generating would fix the content but mint a NEW slug,
     * breaking every ad already pointing at the old one — so refreshing in place
     * is the only safe way to correct a live funnel.
     *
     * Deliberately refreshes CONTENT ONLY. `offer` is left exactly as it is,
     * because a course price edit must never silently change what a live page
     * charges; pricing moves through the explicit edit dialog, where an admin
     * types the number and sees it. Likewise slug, share_token, status and the
     * view/start/checkout counters all survive untouched.
     */
    resyncFunnel = async (id: string, userId: string) => {
        const denied = await this.requireAdmin(userId);
        if (denied) return denied;

        const funnel = await Funnel.findById(id);
        if (!funnel) return new serviceResponse<null>(false, 404, "Funnel not found", null);
        // A tombstone exists only to hold its slug. It must read as gone.
        if (funnel.status === 'deleted') return new serviceResponse<null>(false, 404, "Funnel not found", null);

        const source = await this.source.loadSource(String(funnel.course_id));
        if (!source.success || !source.data) {
            return new serviceResponse<null>(false, source.status, source.message, null);
        }

        const { course, batches, materials, materialTitles, trainer } = source.data;

        // The existing offer is passed back in as the override so price
        // resolution cannot refuse (or drift) on a funnel that is already live
        // and already selling at an agreed number.
        const built = buildFunnelPayload({
            course, batches, materials, materialTitles, trainer,
            overrides: {
                recurringAmountPaise: funnel.offer?.recurring_amount ?? null,
                recurringInterval: funnel.offer?.recurring_interval === 'weekly' ? 'weekly' : 'monthly'
            }
        });
        if (!built.ok) {
            logger.error(`Funnel resync refused for ${funnel.slug}: ${built.code}`);
            return new serviceResponse<{ code: string }>(false, 409, "This course's pricing needs attention before its funnel can be refreshed.", { code: built.code });
        }

        const before = funnel.content?.batch_options?.length ?? 0;

        // Authored fields have no source to re-derive from, so they are carried
        // over rather than reset to seed — a resync must not wipe a bio, a photo
        // or edited copy that someone wrote by hand.
        funnel.content.batch_options = built.payload.content.batch_options as typeof funnel.content.batch_options;
        funnel.content.batch_options_are_placeholder = built.payload.content.batch_options_are_placeholder;
        // A hand-written routine has no source to re-derive from, so refreshing
        // it would replace curated copy with raw batch-schedule class titles —
        // the exact thing the manual routine exists to avoid.
        if (funnel.content.week_one.rows_source !== 'manual') {
            funnel.content.week_one.rows = built.payload.content.week_one.rows as typeof funnel.content.week_one.rows;
        }
        funnel.content.modules = built.payload.content.modules as typeof funnel.content.modules;
        funnel.content.modules_incomplete = built.payload.content.modules_incomplete;
        funnel.content.bands = built.payload.content.bands as typeof funnel.content.bands;

        /**
         * Seeded COPY, refreshed from the current seed.
         *
         * A funnel is a snapshot, so every copy correction shipped after it
         * was generated was invisible on it forever — the only way to pick one
         * up was to regenerate, which mints a new slug and breaks any live ad.
         * Refreshing copy here is what makes a copy fix deployable.
         *
         * The list is an explicit ALLOWLIST of copy fields rather than a
         * spread of built.payload.offer, because that object also carries the
         * AMOUNTS. Copying those would silently reprice a live funnel from the
         * course on every refresh, which is exactly what this method has
         * always promised not to do.
         */
        const offerCopyFields = [
            'first_period_label', 'offer_label', 'disclosure', 'includes', 'order_rows',
            'mandate_facts', 'cta_primary', 'cta_sticky_title', 'cta_sticky_sub',
            'cta_sticky_button', 'footnote', 'pay_footnote', 'consent_text',
            'partner_bonus_text'
        ] as const;
        for (const field of offerCopyFields) {
            (funnel.offer as unknown as Record<string, unknown>)[field] =
                (built.payload.offer as unknown as Record<string, unknown>)[field];
        }

        funnel.content.hero = built.payload.content.hero as typeof funnel.content.hero;
        funnel.content.quiz = built.payload.content.quiz as typeof funnel.content.quiz;
        funnel.content.concerns = built.payload.content.concerns as typeof funnel.content.concerns;
        funnel.content.restriction_note = built.payload.content.restriction_note;
        funnel.content.week_one.heading = built.payload.content.week_one.heading;
        funnel.content.week_one.note = built.payload.content.week_one.note;
        funnel.content.week_one.note_restricted = built.payload.content.week_one.note_restricted;
        funnel.content.band_labels = built.payload.content.band_labels as typeof funnel.content.band_labels;
        funnel.content.testimonials_heading = built.payload.content.testimonials_heading;
        funnel.content.faq = built.payload.content.faq as typeof funnel.content.faq;
        funnel.content.faq_heading = built.payload.content.faq_heading;
        funnel.content.book_caption = built.payload.content.book_caption;
        funnel.content.thanks = built.payload.content.thanks as typeof funnel.content.thanks;
        funnel.content.exit_intent = built.payload.content.exit_intent as typeof funnel.content.exit_intent;
        // Testimonials and assets are NOT refreshed: those are the two things an
        // admin replaces by hand, and resetting real reviews back to the seeded
        // examples would put invented-looking quotes on a live page.

        if (built.payload.trainer) {
            funnel.trainer = {
                ...built.payload.trainer,
                bio: funnel.trainer?.bio || built.payload.trainer.bio,
                photo_url: funnel.trainer?.photo_url || built.payload.trainer.photo_url
            } as typeof funnel.trainer;
        }

        // Each language's batch times are re-read from its own course too. One
        // that no longer builds (its course lost its batches) is kept as it was
        // rather than dropped from a live page; the edit dialog says why.
        if (funnel.language_options?.length) {
            const rebuilt = await this.buildLanguageOptions(
                funnel.language_options.map((o: any) => ({ label: o.label, course_id: String(o.course_id) })),
                funnel.offer?.recurring_amount
            );
            if (rebuilt.ok) {
                const idByCourse = new Map(funnel.language_options.map((o: any) => [String(o.course_id), o.id]));
                // Ids kept, so a visitor mid-checkout keeps her choice.
                funnel.language_options = rebuilt.options.map((o: any) => ({
                    ...o, id: idByCourse.get(String(o.course_id)) ?? o.id
                })) as typeof funnel.language_options;
            } else {
                logger.warn(`Funnel resync for ${funnel.slug}: language options kept as they were (${rebuilt.message})`);
            }
        }

        funnel.source_synced_at = new Date();
        funnel.source_fingerprint = sourceFingerprint({
            price: course?.price, recurring_price_id: course?.recurring_price_id,
            batches: batches.map((b: any) => ({ id: String(b._id), schedule: b.schedule })),
            materials: materialTitles, trainer: trainer ? String((trainer as any)._id) : null
        });

        await funnel.save();

        const after = funnel.content.batch_options.length;
        logger.info(`Funnel ${funnel.slug} resynced by ${userId} (batch options ${before} -> ${after})`);
        return new serviceResponse<{ funnel: IFunnel; warnings: PublishWarning[]; batch_options_before: number; batch_options_after: number }>(
            true, 200,
            `Refreshed from the course. ${after} batch time${after === 1 ? '' : 's'} now offered.`,
            { funnel, warnings: this.collectWarnings(funnel), batch_options_before: before, batch_options_after: after }
        );
    };

    /**
     * Whether a funnel can be removed outright rather than archived.
     *
     * Permanent deletion is safe only when nothing can still point at the
     * funnel. Three things can, and each maps to one blocker:
     *
     *   - `was_published`: the slug may be in a paid ad, a WhatsApp forward or
     *     someone's screenshot. Freeing it lets a later funnel claim the same
     *     link (slug allocation walks base, -2, -3) and serve that traffic a
     *     different course at a different price — silently, with no error.
     *   - `has_leads`: FunnelLead is keyed by slug, so reusing the slug would
     *     merge two unrelated campaigns' leads under one name.
     *   - `has_subscriptions`: a live UPI mandate names the funnel it was sold
     *     through. Deleting it orphans the audit trail for money still moving.
     *
     * Leads are matched on the current slug AND every previous slug, because a
     * rename does not rewrite the leads already recorded under the old one.
     */
    assessDeletion = async (funnel: IFunnel) => {
        const FunnelLead = (await import("@/models/Funnel/funnelLead.model")).default;
        const RazorpaySubscription = (await import("@/models/Payments/subscription.model")).default;

        const slugs = [funnel.slug, ...(funnel.previous_slugs ?? [])];
        const [leadCount, subscriptionCount] = await Promise.all([
            FunnelLead.countDocuments({
                $or: [{ funnel_id: funnel._id }, { funnel_slug: { $in: slugs } }]
            }),
            /**
             * Only mandates that represent a real billing relationship.
             *
             * The point of this block is the audit trail for money — so it is
             * about mandates that are billing, could still bill, or ever did.
             * A row in `created` (an abandoned checkout, never authorised) or
             * `expired` (the auth window closed) never became anything, and
             * counting those made a funnel undeletable because somebody once
             * opened the payment sheet and walked away.
             */
            RazorpaySubscription.countDocuments({
                funnel_id: funnel._id,
                $or: [
                    { state: { $in: ['authenticated', 'active', 'pending', 'halted', 'paused', 'completed'] } },
                    { paid_count: { $gt: 0 } }
                ]
            })
        ]);

        const wasPublished = funnel.status === 'published' || !!funnel.published_at;

        const blockers: ('was_published' | 'has_leads' | 'has_subscriptions')[] = [];
        if (wasPublished) blockers.push('was_published');
        if (leadCount > 0) blockers.push('has_leads');
        if (subscriptionCount > 0) blockers.push('has_subscriptions');

        return {
            can_hard_delete: blockers.length === 0,
            /**
             * Whether the admin may override the block by typing the slug.
             *
             * Everything is overridable EXCEPT money. A published slug and a
             * lead list are recoverable concerns — the tombstone below keeps the
             * slug reserved and the leads still name it — but a mandate is an
             * active billing relationship, and deleting the funnel it was sold
             * through breaks the audit trail for a charge that is still
             * happening every month. No typed confirmation makes that safe.
             */
            can_force_delete: subscriptionCount === 0,
            blockers,
            was_published: wasPublished,
            lead_count: leadCount,
            subscription_count: subscriptionCount
        };
    };

    /** Read-only version of the above, for the confirm dialog. */
    deleteCheck = async (id: string, userId: string) => {
        const denied = await this.requireAdmin(userId);
        if (denied) return denied;

        const funnel = await Funnel.findById(id);
        if (!funnel) return new serviceResponse<null>(false, 404, "Funnel not found", null);

        const assessment = await this.assessDeletion(funnel);
        return new serviceResponse<typeof assessment>(true, 200, "Deletion check complete", assessment);
    };

    /**
     * Permanently removes a funnel, refusing whenever anything could still
     * point at it.
     *
     * The assessment is re-run here rather than trusted from the dialog's
     * earlier check: a lead can arrive in the seconds between the admin opening
     * the confirm and clicking through, and that lead is exactly the thing the
     * gate exists to protect.
     */
    purgeFunnel = async (id: string, userId: string, confirmSlug?: string) => {
        const denied = await this.requireAdmin(userId);
        if (denied) return denied;

        const funnel = await Funnel.findById(id);
        if (!funnel) return new serviceResponse<null>(false, 404, "Funnel not found", null);

        const assessment = await this.assessDeletion(funnel);

        // Clean case: nothing can point at it, so the row really goes.
        if (assessment.can_hard_delete) {
            const { slug, name } = funnel;
            await Funnel.deleteOne({ _id: funnel._id });
            logger.info(`Funnel ${slug} PERMANENTLY DELETED by ${userId} (never published, no leads, no mandates)`);
            return new serviceResponse<{ slug: string; tombstoned: boolean }>(
                true, 200, `"${name}" deleted permanently.`, { slug, tombstoned: false }
            );
        }

        // Money is never overridable.
        if (!assessment.can_force_delete) {
            logger.error(`Funnel purge refused for ${funnel.slug}: ${assessment.subscription_count} mandate(s) reference it`);
            return new serviceResponse<typeof assessment>(
                false, 409,
                "Customers bought through this funnel and their mandates reference it. It cannot be deleted — archive it instead so the billing record stays traceable.",
                assessment
            );
        }

        // Everything else needs the admin to type the slug, so it cannot be a
        // misclick. The comparison is exact: a near-miss is a wrong funnel.
        if (!confirmSlug || confirmSlug.trim() !== funnel.slug) {
            return new serviceResponse<typeof assessment>(
                false, 400,
                `This funnel has been published, so deleting it needs confirmation. Type "${funnel.slug}" to confirm.`,
                assessment
            );
        }

        /**
         * Reduced to a tombstone rather than removed.
         *
         * The row survives for exactly one reason: its slug. Deleting it would
         * free the URL, and slug allocation walks base, -2, -3 — so the next
         * funnel generated from a similarly-named course would silently inherit
         * this one's link and serve an old ad's traffic a different offer at a
         * different price. Keeping a stripped row costs a few hundred bytes and
         * makes that impossible.
         *
         * Content is cleared because none of it should outlive the decision to
         * delete; what remains is the slug, its history, and the audit fields.
         */
        const { slug, name } = funnel;
        await Funnel.updateOne(
            { _id: funnel._id },
            {
                $set: {
                    status: 'deleted',
                    purged_at: new Date(),
                    name: `[deleted] ${name}`.slice(0, 200),
                    'content.testimonials': [],
                    'content.faq': [],
                    'content.modules': [],
                    'content.bands': [],
                    'content.batch_options': [],
                    'content.assets': [],
                    'content.week_one.rows': [],
                    trainer: null
                }
            }
        );

        logger.info(
            `Funnel ${slug} FORCE-DELETED by ${userId} (was_published, ${assessment.lead_count} lead(s)) — ` +
            `kept as a tombstone so the slug can never be reclaimed.`
        );
        return new serviceResponse<{ slug: string; tombstoned: boolean }>(
            true, 200,
            `"${name}" deleted. Its link stays reserved so no future funnel can reuse it.`,
            { slug, tombstoned: true }
        );
    };

    /**
     * "Deletes" a funnel by ARCHIVING it.
     *
     * Not a hard delete, for a specific reason: the slug must stay reserved.
     * A funnel's link may already be live in a paid ad, and if the slug were
     * freed, a later funnel could claim it — sending that ad's traffic to a
     * different course's offer at a different price. Archiving takes the page
     * offline (the public read only serves published funnels) while keeping the
     * slug spoken for, and it is reversible.
     */
    deleteFunnel = async (id: string, userId: string) => {
        const denied = await this.requireAdmin(userId);
        if (denied) return denied;

        const funnel = await Funnel.findById(id);
        if (!funnel) return new serviceResponse<null>(false, 404, "Funnel not found", null);
        // A tombstone exists only to hold its slug. It must read as gone.
        if (funnel.status === 'deleted') return new serviceResponse<null>(false, 404, "Funnel not found", null);

        const wasPublished = funnel.status === 'published';
        funnel.status = 'archived';
        await funnel.save();

        logger.info(`Funnel ${funnel.slug} archived by ${userId}${wasPublished ? ' (was live)' : ''}`);
        return new serviceResponse<{ slug: string; wasPublished: boolean }>(
            true, 200,
            wasPublished
                ? "Funnel archived. Its link no longer opens the page."
                : "Funnel archived.",
            { slug: funnel.slug, wasPublished }
        );
    };

    setStatus = async (id: string, userId: string, status: 'draft' | 'published' | 'archived') => {
        const denied = await this.requireAdmin(userId);
        if (denied) return denied;

        const funnel = await Funnel.findById(id);
        if (!funnel) return new serviceResponse<null>(false, 404, "Funnel not found", null);
        // A tombstone exists only to hold its slug. It must read as gone.
        if (funnel.status === 'deleted') return new serviceResponse<null>(false, 404, "Funnel not found", null);

        funnel.status = status;
        // published_at records the FIRST publish, so unpublishing and republishing
        // does not make a long-running funnel look new.
        if (status === 'published' && !funnel.published_at) funnel.published_at = new Date();
        await funnel.save();

        logger.info(`Funnel ${funnel.slug} status set to ${status} by ${userId}`);
        return new serviceResponse<{ funnel: IFunnel; warnings: PublishWarning[] }>(
            true, 200, `Funnel ${status === 'published' ? 'published' : status}`, { funnel, warnings: this.collectWarnings(funnel) }
        );
    };

    /**
     * Public, unauthenticated counter bump. Whitelisted event names only, written
     * with $inc so concurrent visitors cannot lose each other's counts, and it
     * reveals nothing about whether the key exists.
     */
    trackEvent = async (key: string, event: 'view' | 'start' | 'checkout') => {
        const field = event === 'view' ? 'view_count' : event === 'start' ? 'start_count' : 'checkout_count';
        const lowered = (key || "").trim().toLowerCase();
        await Funnel.updateOne(
            { $or: [{ slug: lowered }, { previous_slugs: lowered }, { share_token: (key || "").trim() }], status: 'published' },
            { $inc: { [field]: 1 }, $set: { last_viewed_at: new Date() } }
        );
        return new serviceResponse<null>(true, 204, "ok", null);
    };
}

export default FunnelRepository;
