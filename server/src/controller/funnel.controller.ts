import { Request, Response } from "express";
import "@/Types/requests.d";
import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import logger from "@/utils/logger";
import FunnelRepository from "@/repository/Funnel/funnel.repository";
import FunnelService from "@/services/Funnel/funnel.service";
import FunnelDemoService from "@/services/Funnel/funnelDemo.service";
import Profile from "@/models/Profile/profile.model";

const TRACKABLE_EVENTS = new Set(['view', 'start', 'checkout']);

class FunnelController {
    private repository = new FunnelRepository();
    private service = new FunnelService(this.repository);
    private demoService = new FunnelDemoService();

    /**
     * POST /api/funnel/generate-funnel
     *
     * The whole feature in one call: pick a course, get a working funnel.
     * Amounts arrive in RUPEES from the admin form (that is what the admin types)
     * and are converted to paise here, at the boundary, exactly once.
     */
    generateFunnel = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        const {
            course_id, slug, name, first_period_amount, first_period_days,
            recurring_amount, recurring_interval, mandate_max_amount, demo_video_url, quiz_questions, quiz_settings
        } = req.body;

        if (!userId) {
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }
        if (!course_id) {
            return res.status(400).json(new asyncError(400, "course_id is required", []));
        }

        if (quiz_questions !== undefined) {
            const validQuiz = Array.isArray(quiz_questions)
                && quiz_questions.length > 0
                && quiz_questions.every((question: any) => (
                    question && typeof question.title === 'string'
                    && question.title.trim().length > 0
                    && question.title.trim().length <= 200
                    && (!question.subtitle || (typeof question.subtitle === 'string' && question.subtitle.length <= 300))
                    && Array.isArray(question.options)
                    && question.options.length >= 2
                    && question.options.length <= 8
                    && question.options.every((option: any) => (
                        option && typeof option.label === 'string'
                        && option.label.trim().length > 0
                        && option.label.trim().length <= 160
                    ))
                ));
            if (!validQuiz) {
                return res.status(400).json(new asyncError(
                    400,
                    "Custom quiz questions need a title and 2-8 non-empty options.",
                    []
                ));
            }
        }

        const toPaise = (rupees: unknown): number | null => {
            if (rupees === undefined || rupees === null || rupees === "") return null;
            const n = Number(rupees);
            if (!Number.isFinite(n) || n < 0) return null;
            return Math.round(n * 100);
        };

        const result = await this.service.generateFunnelService(String(course_id), userId, {
            slug: slug ? String(slug) : null,
            name: name ? String(name) : null,
            firstPeriodAmountPaise: toPaise(first_period_amount),
            firstPeriodDays: first_period_days ? Number(first_period_days) : null,
            recurringAmountPaise: toPaise(recurring_amount),
            recurringInterval: recurring_interval === 'weekly' ? 'weekly' : recurring_interval === 'monthly' ? 'monthly' : null,
            mandateMaxPaise: toPaise(mandate_max_amount),
            demoVideoUrl: demo_video_url ? String(demo_video_url) : null,
            quizSettings: quiz_settings && typeof quiz_settings === 'object' ? quiz_settings : undefined,
            customQuizQuestions: quiz_questions === undefined
                ? undefined
                : (Array.isArray(quiz_questions) ? quiz_questions : null)
        });

        if (!result?.success) {
            // The 409 bodies carry a machine-readable `code` so the admin UI can
            // reopen the generate dialog on the offending field instead of
            // showing a dead-end toast.
            return res.status(result.status).json(new asyncError(result.status, result.message, result.data ? [result.data] : []));
        }
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /** GET /api/funnel/all-funnels?course_id=&status=&q= */
    getAllFunnels = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        const courseId = req.query.course_id ? String(req.query.course_id) : undefined;
        const status = req.query.status ? String(req.query.status) : undefined;
        const q = req.query.q ? String(req.query.q) : undefined;
        const result = await this.service.getAllFunnelsService(userId, courseId, status, q);

        if (!result?.success) return res.status(result.status).json(new asyncError(result.status, result.message, []));
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /** GET /api/funnel/funnel-by-id/:id */
    getFunnelById = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        const result = await this.service.getFunnelByIdService(req.params.id, userId);
        if (!result?.success) return res.status(result.status).json(new asyncError(result.status, result.message, []));
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /**
     * POST /api/funnel/publish-funnel/:id
     * POST /api/funnel/unpublish-funnel/:id
     *
     * Publishing returns warnings rather than refusing on them — see
     * collectWarnings in the repository for why.
     */
    publishFunnel = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        const result = await this.service.setStatusService(req.params.id, userId, 'published');
        if (!result?.success) return res.status(result.status).json(new asyncError(result.status, result.message, []));
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    unpublishFunnel = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        const result = await this.service.setStatusService(req.params.id, userId, 'draft');
        if (!result?.success) return res.status(result.status).json(new asyncError(result.status, result.message, []));
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /**
     * GET /api/funnel/course-options?q=&limit=
     *
     * Feeds the "which course?" picker. Reports whether each course can actually
     * produce a funnel, so the admin is warned before choosing rather than after.
     */
    getCourseOptions = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        const q = req.query.q ? String(req.query.q) : undefined;
        const limit = req.query.limit ? Number(req.query.limit) : 25;
        // ?ids=a,b looks up exact courses, e.g. the ones a funnel's languages already use.
        const ids = req.query.ids ? String(req.query.ids).split(',').map((s) => s.trim()).filter(Boolean) : undefined;
        const result = await this.service.listCourseOptionsService(userId, q, Number.isFinite(limit) ? limit : 25, ids);

        if (!result?.success) return res.status(result.status).json(new asyncError(result.status, result.message, []));
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /**
     * PUT /api/funnel/update-funnel/:id
     *
     * Name, link and pricing. Amounts arrive in RUPEES from the admin form and
     * are converted to paise here, at the boundary, exactly once.
     */
    updateFunnel = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        const { name, slug, first_period_amount, first_period_days, recurring_amount, recurring_interval, mandate_max_amount, demo_video_url, week_one_rows, quiz_settings, language_options, whatsapp_label, whatsapp_short_flow, whatsapp_intro_videos } = req.body;

        const toPaise = (rupees: unknown): number | null => {
            if (rupees === undefined || rupees === null || rupees === "") return null;
            const n = Number(rupees);
            if (!Number.isFinite(n) || n < 0) return null;
            return Math.round(n * 100);
        };

        const result = await this.service.updateFunnelService(req.params.id, userId, {
            name: name ? String(name) : undefined,
            slug: slug ? String(slug) : undefined,
            first_period_amount: toPaise(first_period_amount),
            first_period_days: first_period_days ? Number(first_period_days) : null,
            recurring_amount: toPaise(recurring_amount),
            // Only affects NEW purchases: each existing mandate keeps its own plan.
            recurring_interval: recurring_interval === 'weekly' || recurring_interval === 'monthly'
                ? recurring_interval
                : undefined,
            mandate_max_amount: toPaise(mandate_max_amount),
            // undefined leaves it untouched; an empty string clears it.
            demo_video_url: demo_video_url === undefined ? undefined : String(demo_video_url),
            whatsapp_label: whatsapp_label === undefined ? undefined : String(whatsapp_label),
            whatsapp_short_flow: typeof whatsapp_short_flow === 'boolean' ? whatsapp_short_flow : undefined,
            whatsapp_intro_videos: whatsapp_intro_videos === undefined ? undefined : String(whatsapp_intro_videos),
            // An array pins a hand-written routine; null releases it back to
            // being derived from the course. undefined leaves it untouched.
            week_one_rows: week_one_rows === undefined
                ? undefined
                : (Array.isArray(week_one_rows) ? week_one_rows : null),
            quiz_settings: quiz_settings && typeof quiz_settings === 'object' ? quiz_settings : undefined,
            // An array replaces the language choices ([] removes them);
            // undefined leaves them untouched.
            language_options: Array.isArray(language_options)
                ? language_options.map((o: any) => ({ label: String(o?.label ?? ''), course_id: String(o?.course_id ?? '') }))
                : undefined
        });

        if (!result?.success) {
            return res.status(result.status).json(new asyncError(result.status, result.message, result.data ? [result.data] : []));
        }
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /**
     * DELETE /api/funnel/delete-funnel/:id
     *
     * Archives rather than removes — see deleteFunnel in the repository for why
     * the slug has to stay reserved.
     */
    deleteFunnel = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        const result = await this.service.deleteFunnelService(req.params.id, userId);
        if (!result?.success) return res.status(result.status).json(new asyncError(result.status, result.message, []));
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /**
     * POST /api/funnel/resync-funnel/:id
     *
     * Refreshes the snapshot from the course, keeping the same link. Content
     * only — pricing is never changed behind an admin's back.
     */
    resyncFunnel = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        const result = await this.service.resyncFunnelService(req.params.id, userId);
        if (!result?.success) {
            return res.status(result.status).json(new asyncError(result.status, result.message, result.data ? [result.data] : []));
        }
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /**
     * GET /api/funnel/delete-check/:id
     *
     * Whether this funnel can be removed outright, and what blocks it if not.
     * Lets the confirm dialog offer permanent deletion only when it is safe,
     * rather than offering it and then refusing.
     */
    deleteCheck = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        const result = await this.service.deleteCheckService(req.params.id, userId);
        if (!result?.success) return res.status(result.status).json(new asyncError(result.status, result.message, []));
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /**
     * DELETE /api/funnel/purge-funnel/:id
     *
     * Permanent removal. Refuses with 409 whenever anything could still point
     * at the funnel — see assessDeletion in the repository.
     */
    purgeFunnel = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        // Typed confirmation for a funnel that was published or has leads; see
        // purgeFunnel. Accepted from the body so it never lands in a server log
        // or a browser history entry the way a query string would.
        const confirmSlug = req.body?.confirm_slug ? String(req.body.confirm_slug) : undefined;
        const result = await this.service.purgeFunnelService(req.params.id, userId, confirmSlug);
        if (!result?.success) {
            return res.status(result.status).json(new asyncError(result.status, result.message, result.data ? [result.data] : []));
        }
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /**
     * GET /api/funnel/my-answers/:key  (authenticated)
     *
     * The visitor's own saved quiz answers, so a deep link into the plan
     * screen renders THEIR plan instead of the template's defaults.
     */
    getMyAnswers = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        const result = await this.service.getMyAnswersService(userId, req.params.key);
        if (!result?.success) return res.status(result.status).json(new asyncError(result.status, result.message, []));
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /**
     * POST /api/funnel/request-demo/:key  (authenticated)
     *
     * Sends the free demo class to the logged-in visitor's WhatsApp. Fired by
     * the exit-intent popup, so it must be authenticated — the number comes
     * from the session, never from the request.
     */
    requestDemo = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        const result = await this.demoService.requestDemo(userId, req.params.key);
        if (!result?.success) return res.status(result.status).json(new asyncError(result.status, result.message, []));
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /**
     * GET /api/funnel/public-funnel/:key
     *
     * The funnel itself. Public, but optionalAuthenticate means a logged-in
     * visitor gets their name and enrollment state in the same round trip.
     */
    getPublicFunnel = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId ?? null;

        // Only to greet them by name. A failure must not break the page, so it
        // falls back to the anonymous greeting.
        let firstName: string | null = null;
        if (userId) {
            try {
                const profile = await Profile.findById(userId).select("first_name");
                firstName = profile?.first_name ?? null;
            } catch (error: any) {
                logger.error(`Funnel viewer name lookup failed: ${error?.message ?? error}`);
            }
        }

        const result = await this.service.getPublicFunnelService(req.params.key, userId, firstName, false);
        if (!result?.success) return res.status(result.status).json(new asyncError(result.status, result.message, []));
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /**
     * GET /api/funnel/preview-funnel/:id
     *
     * Same payload shape as the public read, but resolves drafts and is
     * admin-only, so the preview exercises the real render path.
     */
    previewFunnel = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        // Reuses the admin-gated fetch so the role check is not duplicated here.
        const owned = await this.service.getFunnelByIdService(req.params.id, userId);
        if (!owned?.success || !owned.data) {
            return res.status(owned.status).json(new asyncError(owned.status, owned.message, []));
        }

        const funnel = (owned.data as { funnel: { slug: string } }).funnel;
        const result = await this.service.getPublicFunnelService(funnel.slug, userId, null, true);
        if (!result?.success) return res.status(result.status).json(new asyncError(result.status, result.message, []));
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /**
     * POST /api/funnel/track-event/:key
     *
     * Unauthenticated counter bump. Returns 204 whether or not the key exists,
     * so it cannot be used to enumerate funnels, and it never blocks the page.
     */
    trackEvent = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const event = String(req.body?.event ?? '');
        if (!TRACKABLE_EVENTS.has(event)) {
            // Still 204: a bad event name is a client bug, not something worth
            // surfacing on a page whose job is to convert.
            return res.status(204).send();
        }
        await this.service.trackEventService(req.params.key, event as 'view' | 'start' | 'checkout');
        return res.status(204).send();
    });
}

export default new FunnelController();
