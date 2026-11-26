import { Request, Response } from "express";
import "@/Types/requests.d";
import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import logger from "@/utils/logger";
import SubscriptionsService from "@/services/Payments/subscriptions.service";
import SubscriptionsRepository from "@/repository/Payments/subscriptions.repository";
import RazorpaySubscription from "@/models/Payments/subscription.model";

class SubscriptionsController {
    private service = new SubscriptionsService();
    private repository = new SubscriptionsRepository();

    /**
     * POST /api/payments/razorpay/subscription
     *
     * Creates the mandate. Note what the request does NOT contain: no amount,
     * no plan id, no mandate ceiling. Everything financial is resolved
     * server-side from the course and funnel, which is stricter than the
     * one-time order path (where the client sends an amount that is merely
     * checked).
     */
    createSubscription = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        const { course_id, funnel_slug, funnel_id, offer_key, batch_option_id, answers, discount_token } = req.body;
        if (!course_id) return res.status(400).json(new asyncError(400, "course_id is required", []));

        const result = await this.service.createFunnelSubscription(userId, {
            course_id: String(course_id),
            funnel_slug, funnel_id, offer_key, batch_option_id, answers,
            // An identifier, not an amount — resolved against the lead it was
            // issued to. Consistent with the rest of this endpoint: nothing
            // financial is taken from the client.
            discount_token: discount_token ? String(discount_token) : undefined
        });

        if (!result?.success) {
            // 409 bodies carry a machine-readable code so the client can show
            // the right message instead of a generic failure.
            return res.status(result.status).json(new asyncError(result.status, result.message, result.data ? [result.data] : []));
        }
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /**
     * POST /api/payments/razorpay/subscription/verify
     *
     * The client-return signature check. Advisory only: the webhook is
     * authoritative, and the 'paying' screen decides by polling. A failure here
     * is logged rather than surfaced, because the mandate may well have
     * succeeded anyway.
     */
    verifySubscription = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        const { razorpay_payment_id, razorpay_subscription_id, razorpay_signature } = req.body;
        const valid = this.service.verifySubscriptionSignature(
            razorpay_payment_id, razorpay_subscription_id, razorpay_signature
        );

        if (!valid) {
            logger.error(`Subscription signature mismatch for ${razorpay_subscription_id} (payment ${razorpay_payment_id})`);
            return res.status(400).json(new asyncError(400, "Signature verification failed", []));
        }
        return res.status(200).json(new asyncResponse(200, "Verified", { verified: true }));
    });

    /**
     * GET /api/payments/razorpay/subscription/:localId/status
     *
     * The poll target for the 'paying' screen. Reads our own state, so it is
     * correct however the browser behaved after handing off to the UPI app.
     */
    getStatus = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        const result = await this.service.getStatus(req.params.localId, userId);
        if (!result?.success) return res.status(result.status).json(new asyncError(result.status, result.message, []));
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /**
     * POST /api/payments/razorpay/subscription/:localId/tracked
     *
     * The browser reports that it fired the ₹99 purchase tags. Always 204, so
     * the client never has to care whether it was recorded.
     */
    markTracked = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        try {
            await this.service.markBrowserTracked(req.params.localId, userId, req.body ?? {});
        } catch (error: any) {
            logger.error(`markTracked failed for ${req.params.localId}: ${error?.message ?? error}`);
        }
        return res.status(204).end();
    });

    /** GET /api/payments/subscriptions/mine */
    getMine = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        const result = await this.service.getMine(userId);
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /** POST /api/payments/subscriptions/:localId/cancel */
    cancel = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        if (!userId) return res.status(401).json(new asyncError(401, "User not authenticated", []));

        // Defaults to end-of-cycle: she paid for this month and the copy
        // promises she keeps it.
        const atCycleEnd = req.body?.at_cycle_end !== false;
        const result = await this.service.cancel(req.params.localId, userId, atCycleEnd);

        if (!result?.success) return res.status(result.status).json(new asyncError(result.status, result.message, []));
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /** GET /api/payments/admin/subscriptions?state=&course_id=&channel=website|whatsapp */
    listForAdmin = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const result = await this.repository.listForAdmin({
            state: req.query.state ? String(req.query.state) : undefined,
            course_id: req.query.course_id ? String(req.query.course_id) : undefined,
            channel: req.query.channel ? String(req.query.channel) : undefined
        });
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    /**
     * GET /api/payments/admin/subscriptions/health
     *
     * The whole ops story in one number: if these counts are zero, recurring
     * billing is healthy.
     */
    health = asyncHandler(async (_req: Request, res: Response): Promise<Response> => {
        const RazorpayWebhookEvent = (await import("@/models/Payments/razorpay_webhook_event.model")).default;
        const [needsAttention, drifted, deadEvents] = await Promise.all([
            RazorpaySubscription.countDocuments({ state: { $in: ['pending', 'halted'] } }),
            RazorpaySubscription.countDocuments({ drift_detected_at: { $ne: null } }),
            RazorpayWebhookEvent.countDocuments({ status: 'dead' })
        ]);
        return res.status(200).json(new asyncResponse(200, "ok", { needsAttention, drifted, deadEvents }));
    });
}

export default new SubscriptionsController();
