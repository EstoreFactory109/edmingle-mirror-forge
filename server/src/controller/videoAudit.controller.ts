import asyncHandler from '@/utils/asynchandler';
import asyncResponse from '@/utils/asyncResponse';
import asyncError from '@/utils/asyncError';
import { Request, Response } from 'express';
import logger from '@/utils/logger';
import { runVideoAudit, type VideoAuditResult, type AuditProgress } from '@/services/VideoAudit/videoAudit.service';
import '@/Types/requests.d';

// Single in-memory job. The audit is admin-triggered and infrequent, so one run
// at a time on this instance is fine. (Multi-instance deployments would need a
// shared store, but this is a manual maintenance action.)
type JobStatus = 'idle' | 'running' | 'done' | 'error';
interface Job {
    status: JobStatus;
    startedAtIso: string | null;
    finishedAtIso: string | null;
    progress: AuditProgress;
    result: VideoAuditResult | null;
    error: string | null;
}

const job: Job = {
    status: 'idle',
    startedAtIso: null,
    finishedAtIso: null,
    progress: { phase: 'links', checked: 0, total: 0 },
    result: null,
    error: null,
};

class VideoAuditController {
    // POST /api/admin/video-audit/run  — start (or report already-running) job.
    run = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        if (job.status === 'running') {
            return res.status(200).json(new asyncResponse(200, 'Audit already running', { status: job.status, progress: job.progress }));
        }

        job.status = 'running';
        job.startedAtIso = new Date().toISOString();
        job.finishedAtIso = null;
        job.result = null;
        job.error = null;
        job.progress = { phase: 'links', checked: 0, total: 0 };

        const startedBy = req.User?.email ?? 'unknown';
        logger.info(`[video-audit] started by ${startedBy}`);

        // Fire-and-forget; the client polls /status.
        runVideoAudit((p) => { job.progress = p; })
            .then((result) => {
                job.result = result;
                job.status = 'done';
                job.finishedAtIso = new Date().toISOString();
                logger.info(`[video-audit] done: ${result.brokenItems.length}/${result.totalVideos} broken`);
            })
            .catch((err) => {
                job.status = 'error';
                job.error = err?.message ?? String(err);
                job.finishedAtIso = new Date().toISOString();
                logger.error(`[video-audit] failed: ${job.error}`);
            });

        return res.status(202).json(new asyncResponse(202, 'Audit started', { status: job.status, progress: job.progress }));
    });

    // GET /api/admin/video-audit/status — poll for progress / completion.
    status = asyncHandler(async (_req: Request, res: Response): Promise<Response> => {
        return res.status(200).json(new asyncResponse(200, 'Audit status', {
            status: job.status,
            progress: job.progress,
            startedAtIso: job.startedAtIso,
            finishedAtIso: job.finishedAtIso,
            error: job.error,
            summary: job.result
                ? {
                      totalVideos: job.result.totalVideos,
                      okCount: job.result.okCount,
                      brokenCount: job.result.brokenItems.length,
                  }
                : null,
        }));
    });

    // GET /api/admin/video-audit/result — full result (broken items + notes).
    result = asyncHandler(async (_req: Request, res: Response): Promise<Response> => {
        if (job.status !== 'done' || !job.result) {
            return res.status(409).json(new asyncError(409, 'No completed audit available yet', []));
        }
        return res.status(200).json(new asyncResponse(200, 'Audit result', {
            ...job.result,
            startedAtIso: job.startedAtIso,
            finishedAtIso: job.finishedAtIso,
        }));
    });
}

export default new VideoAuditController();
