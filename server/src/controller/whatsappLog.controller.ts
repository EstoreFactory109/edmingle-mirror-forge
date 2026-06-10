import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import { Request, Response } from "express";
import logger from "@/utils/logger";
import "@/Types/requests.d";
import WhatsappLog from "@/models/AuditLog/whatsappLog.model";
import Profile from "@/models/Profile/profile.model";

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
        const status = String(req.query.status || "").toLowerCase(); // "sent" | "failed" | ""

        const filter: Record<string, any> =
            status === "sent" ? { success: true } : status === "failed" ? { success: false } : {};

        const [logs, filteredCount, total, sent, failed] = await Promise.all([
            WhatsappLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            WhatsappLog.countDocuments(filter),
            WhatsappLog.countDocuments({}),
            WhatsappLog.countDocuments({ success: true }),
            WhatsappLog.countDocuments({ success: false })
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

        const enrichedLogs = logs.map((l: any) => {
            const u = phoneToUser.get(last10(l.phone));
            return { ...l, userName: u?.name || null, userEmail: u?.email || null };
        });

        return res.status(200).json(
            new asyncResponse(200, "WhatsApp logs fetched successfully", {
                logs: enrichedLogs,
                summary: { total, sent, failed },
                pagination: {
                    page,
                    limit,
                    totalItems: filteredCount,
                    totalPages: Math.max(1, Math.ceil(filteredCount / limit))
                }
            })
        );
    });
}

export default new WhatsappLogController();
