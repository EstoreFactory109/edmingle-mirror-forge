import { IFunnelWeekOneRow } from "@/Types/Models.Types";
import FunnelRepository from "@/repository/Funnel/funnel.repository";
import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import { GenerateInput } from "./funnelGenerator.service";
import { PublicFunnel, toPublicFunnel } from "./funnelPublic";

class FunnelService {
    private repository: FunnelRepository;

    constructor(repository: FunnelRepository) {
        this.repository = repository;
    }

    generateFunnelService = async (
        courseId: string,
        userId: string,
        overrides?: GenerateInput['overrides'] & { slug?: string | null }
    ) => {
        return await this.repository.generateFunnel(courseId, userId, overrides);
    };

    getAllFunnelsService = async (userId: string, courseId?: string, status?: string, q?: string) => {
        return await this.repository.getAllFunnels(userId, courseId, status, q);
    };

    listCourseOptionsService = async (userId: string, q?: string, limit?: number) => {
        return await this.repository.listCourseOptions(userId, q, limit);
    };

    updateFunnelService = async (
        id: string,
        userId: string,
        patch: {
            name?: string;
            slug?: string;
            first_period_amount?: number | null;
            first_period_days?: number | null;
            recurring_amount?: number | null;
            mandate_max_amount?: number | null;
            demo_video_url?: string;
            week_one_rows?: IFunnelWeekOneRow[] | null;
        }
    ) => {
        return await this.repository.updateFunnel(id, userId, patch);
    };

    deleteFunnelService = async (id: string, userId: string) => {
        return await this.repository.deleteFunnel(id, userId);
    };

    getMyAnswersService = async (userId: string, key: string) => {
        return await this.repository.getMyAnswers(userId, key);
    };

    resyncFunnelService = async (id: string, userId: string) => {
        return await this.repository.resyncFunnel(id, userId);
    };

    deleteCheckService = async (id: string, userId: string) => {
        return await this.repository.deleteCheck(id, userId);
    };

    purgeFunnelService = async (id: string, userId: string, confirmSlug?: string) => {
        return await this.repository.purgeFunnel(id, userId, confirmSlug);
    };

    getFunnelByIdService = async (id: string, userId: string) => {
        return await this.repository.getFunnelById(id, userId);
    };

    setStatusService = async (id: string, userId: string, status: 'draft' | 'published' | 'archived') => {
        return await this.repository.setStatus(id, userId, status);
    };

    trackEventService = async (key: string, event: 'view' | 'start' | 'checkout') => {
        return await this.repository.trackEvent(key, event);
    };

    /**
     * The public read.
     *
     * `includeDrafts` is only ever true on the admin preview path, so the same
     * mapper and therefore the same render path is exercised for a draft as for
     * a live page — a preview that renders through different code is a preview
     * that lies.
     */
    getPublicFunnelService = async (
        key: string,
        viewerUserId?: string | null,
        viewerFirstName?: string | null,
        includeDrafts = false
    ) => {
        const found = await this.repository.findByPublicKey(key, includeDrafts);
        if (!found.success || !found.data) {
            return new serviceResponse<null>(false, found.status, found.message, null);
        }

        const funnel = found.data.funnel;

        // A visitor who already bought should not be sold to again. Best-effort:
        // a failure here must not take the money page down, so it degrades to
        // "not enrolled" rather than erroring.
        let alreadyEnrolled = false;
        if (viewerUserId) {
            try {
                const existing = await Enrollment.findOne({
                    student_id: viewerUserId,
                    course_id: funnel.course_id,
                    status: 'active'
                }).select("_id").lean();
                alreadyEnrolled = !!existing;
            } catch (error: any) {
                logger.error(`Funnel viewer enrollment check failed: ${error?.message ?? error}`);
            }
        }

        const payload = toPublicFunnel(funnel, {
            is_authenticated: !!viewerUserId,
            first_name: viewerFirstName || undefined,
            already_enrolled: alreadyEnrolled
        });

        return new serviceResponse<PublicFunnel>(true, 200, "Funnel fetched successfully", payload);
    };
}

export default FunnelService;
