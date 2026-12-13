import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import { Request, Response } from "express";
import logger from "@/utils/logger";
import "@/Types/requests.d";
import WhatsappLog from "@/models/AuditLog/whatsappLog.model";
import { env } from "@/config/configurations";
import Profile from "@/models/Profile/profile.model";
import { canRetryManually, retryManually, toSimpleReason } from "@/services/Msg91/classLinkFailure";

/**
 * The real outcome comes from MSG91's delivery reports. A row without a report
 * yet (or written before reports were wired) is only "accepted" by MSG91.
 */
const FAILED = { $or: [{ status: "failed" }, { success: false }] };
const DELIVERED = { status: { $in: ["delivered", "read"] } };
const PENDING = { success: true, status: { $in: [null, "accepted", "sent"] } };
const FILTERS: Record<string, Record<string, any>> = {
    delivered: DELIVERED,
    pending: PENDING,
    failed: FAILED,
    // Older links to this page: "sent" meant "MSG91 accepted it".
    sent: { success: true }
};

// Digits-only last-10 of a phone number, used to match logs against Profile
// records regardless of formatting (+91, spaces, country code, etc.).
const last10 = (p: string): string => {
    const d = (p || "").replace(/\D/g, "");
    return d.length >= 10 ? d.slice(-10) : d;
};

class WhatsappLogController {
    // Admin-only: paginated WhatsApp send audit log with summary counts.
    getWhatsappLogs = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        if (req.User?.role !== "admin") {
            logger.error("Non-admin attempted to access WhatsApp logs");
            return res.status(403).json(new asyncError(403, "Admin access required", []));
        }

        const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
        const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit || "50"), 10) || 50));
        const status = String(req.query.status || "").toLowerCase(); // delivered | pending | failed | ""
        const filter: Record<string, any> = FILTERS[status] ?? {};

        const [logs, filteredCount, total, delivered, pending, failed] = await Promise.all([
            WhatsappLog.find(filter).select({ "payload.options": 0 }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            WhatsappLog.countDocuments(filter),
            WhatsappLog.countDocuments({}),
            WhatsappLog.countDocuments(DELIVERED),
            WhatsappLog.countDocuments(PENDING),
            WhatsappLog.countDocuments(FAILED)
        ]);

        // Resolve the user (name/email) for each phone on this page. Phone formats
        // vary in both collections, so we match on digits-only last-10. Profiles are
        // matched in-memory to handle spaced/+91 formats a DB regex can't.
        const wantedLast10 = new Set(logs.map(l => last10(l.phone)).filter(d => d.length === 10));
        const phoneToUser = new Map<string, { name: string; email: string }>();
        if (wantedLast10.size > 0) {
            const profiles = await Profile.find({}, "first_name last_name email phone").lean();
            for (const p of profiles as any[]) {
                const key = last10(p.phone);
                if (key.length === 10 && wantedLast10.has(key) && !phoneToUser.has(key)) {
                    phoneToUser.set(key, {
                        name: `${p.first_name || ""} ${p.last_name || ""}`.trim(),
                        email: p.email || ""
                    });
                }
            }
        }

        const supportKey = last10(env.supportAlertWhatsapp);
        const enrichedLogs = logs.map((l: any) => {
            const u = phoneToUser.get(last10(l.phone));
            const isFailed = l.status === "failed" || l.success === false;
            const { payload, ...rest } = l;
            return {
                ...rest,
                canRetry: canRetryManually(l),
                status: isFailed ? "failed" : (l.status || "accepted"),
                failureSimple: isFailed ? toSimpleReason(l.failure_code, l.failure_reason ?? l.error) : null,
                // Her profile name first; a class link also carries the name it was sent
                // with; the support number is ours, not a student's.
                userName: u?.name || l.context?.student_name || (last10(l.phone) === supportKey ? "Support team" : null),
                userEmail: u?.email || null
            };
        });

        return res.status(200).json(
            new asyncResponse(200, "WhatsApp logs fetched successfully", {
                logs: enrichedLogs,
                summary: { total, delivered, pending, failed, sent: delivered + pending },
                pagination: {
                    page,
                    limit,
                    totalItems: filteredCount,
                    totalPages: Math.max(1, Math.ceil(filteredCount / limit))
                }
            })
        );
    });

    // Admin-only: re-send a failed class link now, from the logs page.
    retryLog = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        if (req.User?.role !== "admin") {
            return res.status(403).json(new asyncError(403, "Admin access required", []));
        }
        const id = String(req.params.id || "");
        if (!/^[a-f0-9]{24}$/i.test(id)) {
            return res.status(400).json(new asyncError(400, "Invalid log id", []));
        }
        const result = await retryManually(id);
        logger.info(`Admin ${req.User?.email ?? ""} retried WhatsApp log ${id}: ${result.message}`);
        return result.ok
            ? res.status(200).json(new asyncResponse(200, result.message, null))
            : res.status(409).json(new asyncError(409, result.message, []));
    });
}

export default new WhatsappLogController();
