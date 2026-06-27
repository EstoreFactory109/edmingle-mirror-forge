import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "@/config/configurations";
import { AuthTokens, TokenPayload } from "@/utils/tokens";
import Profile from "@/models/Profile/profile.model";
import ImpersonationLog from "@/models/Impersonation/impersonationLog.model";
import logger from "@/utils/logger";
import "@/Types/requests.d";

// Cookie flags must match how the login flow sets `accessToken`, otherwise the
// browser will keep two different cookies and clearing/overwriting won't work.
const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    // Match the login flow's 30d cookie lifetime. The impersonation token itself
    // is short-lived (30m), so the cookie may outlive it — that's fine: the
    // middleware rejects the expired token and "exit" overwrites this cookie.
    maxAge: 30 * 24 * 60 * 60 * 1000,
};

class ImpersonationController {
    // POST /api/admin/impersonation/start/:userId   (admin only)
    // Mints a short-lived impersonation token for the target user and installs it
    // as the active session (cookie + body), so the admin "becomes" that user.
    start = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const admin = req.User;
        if (!admin) {
            return res.status(401).json(new asyncError(401, "Authentication required", []));
        }

        const targetUserId = req.params.userId;
        if (!targetUserId || !targetUserId.match(/^[0-9a-fA-F]{24}$/)) {
            return res.status(400).json(new asyncError(400, "A valid user id is required", []));
        }

        // Don't let an admin impersonate themselves (pointless) — and, more importantly,
        // never let one admin impersonate another (privilege-preserving lateral move).
        if (targetUserId === admin.userId) {
            return res.status(400).json(new asyncError(400, "You cannot impersonate your own account", []));
        }

        const target = await Profile.findById(targetUserId).select('first_name last_name email role phone');
        if (!target) {
            return res.status(404).json(new asyncError(404, "User not found", []));
        }
        if (target.role === 'admin') {
            logger.error(`IMPERSONATION BLOCKED: admin ${admin.email} attempted to impersonate admin ${target.email}`);
            return res.status(403).json(new asyncError(403, "Admin accounts cannot be impersonated", []));
        }

        const token = new AuthTokens({ userId: String(target._id), email: target.email })
            .generateImpersonationToken(admin.userId);
        if (!token) {
            return res.status(500).json(new asyncError(500, "Could not generate impersonation token", []));
        }

        // Audit before handing over the session. Fire-and-forget must NOT swallow
        // failures silently for a security-sensitive action, so we await it.
        await ImpersonationLog.create({
            admin_id: admin.userId,
            admin_email: admin.email,
            target_user_id: target._id,
            target_email: target.email,
            target_role: target.role,
            ip: req.ip,
            user_agent: req.headers['user-agent'] || '',
            started_at: new Date(),
        });
        logger.info(`IMPERSONATION START: admin ${admin.email} (${admin.userId}) -> ${target.email} (${target._id}) role=${target.role}`);

        const userPayload = {
            userId: String(target._id),
            email: target.email,
            first_name: (target as any).first_name,
            last_name: (target as any).last_name,
            role: target.role,
            phone: (target as any).phone,
            accessToken: token,
            impersonated: true,
        };

        return res.status(200)
            .cookie("accessToken", token, cookieOptions)
            .json(new asyncResponse(200, "Impersonation session started", userPayload));
    });

    // POST /api/admin/impersonation/exit
    // Ends an active impersonation session and restores the original admin session.
    // Authority comes from the `act` claim INSIDE the impersonation token, so only a
    // genuine impersonation session can exit back to the admin who started it.
    exit = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        // Read the token actually presented on this request (cookie first, then Bearer),
        // mirroring the authenticate middleware's precedence.
        let raw: string | undefined = req.cookies?.accessToken;
        const authHeader = req.headers.authorization;
        if (!raw && authHeader && authHeader.startsWith('Bearer ')) {
            raw = authHeader.substring(7);
        }
        if (!raw) {
            return res.status(401).json(new asyncError(401, "Authentication required", []));
        }

        let decoded: TokenPayload;
        try {
            decoded = jwt.verify(raw, env.jwtSecret as string) as TokenPayload;
        } catch {
            return res.status(401).json(new asyncError(401, "Invalid or expired session", []));
        }

        if (!decoded?.imp || !decoded?.act) {
            return res.status(400).json(new asyncError(400, "This is not an impersonation session", []));
        }

        const adminProfile = await Profile.findById(decoded.act).select('first_name last_name email role phone');
        if (!adminProfile || adminProfile.role !== 'admin') {
            return res.status(403).json(new asyncError(403, "The original admin account is no longer valid", []));
        }

        const adminToken = new AuthTokens({ userId: String(adminProfile._id), email: adminProfile.email })
            .generateAccessToken();
        if (!adminToken) {
            return res.status(500).json(new asyncError(500, "Could not restore the admin session", []));
        }

        // Close the matching open audit row (most recent for this admin->target pair).
        await ImpersonationLog.findOneAndUpdate(
            { admin_id: adminProfile._id, target_user_id: decoded.userId, ended_at: null },
            { ended_at: new Date() },
            { sort: { started_at: -1 } }
        );
        logger.info(`IMPERSONATION EXIT: admin ${adminProfile.email} (${adminProfile._id}) exited impersonation of ${decoded.email} (${decoded.userId})`);

        const adminPayload = {
            userId: String(adminProfile._id),
            email: adminProfile.email,
            first_name: (adminProfile as any).first_name,
            last_name: (adminProfile as any).last_name,
            role: adminProfile.role,
            phone: (adminProfile as any).phone,
            accessToken: adminToken,
        };

        return res.status(200)
            .cookie("accessToken", adminToken, cookieOptions)
            .json(new asyncResponse(200, "Impersonation session ended", adminPayload));
    });
}

export default new ImpersonationController();
