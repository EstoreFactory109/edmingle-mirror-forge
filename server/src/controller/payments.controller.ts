import {Request,Response} from "express";
import crypto from "crypto";
import "@/Types/requests.d";
import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import logger from "@/utils/logger";
import {env} from "@/config/configurations";
import PaymentsService from "@/services/Payments/payments.service";
import PaymentsRepository from "@/repository/Payments/payments.repository";
import RazorpayWebhookEvent from "@/models/Payments/razorpay_webhook_event.model";
import { processWebhookEvent } from "@/services/Payments/webhookProcessor.service";

// Express Request augmented with raw body buffer for webhook signature verification.
// express.json() in api/server.ts stashes the raw body via its verify callback.
interface RawBodyRequest extends Request {
    rawBody?: Buffer;
}


class PaymentsController{
    private repository = new PaymentsRepository();
    private service = new PaymentsService(this.repository);

    createOrder = asyncHandler(async(req:Request,res:Response)=>{

        const user_id = req.User?.userId;
        const { enrollment_id, student_id, amount, course_id, pricing_plan_id, pricing_duration, pricing_duration_type } = req.body;

        logger.info(`Payment order request received: ${JSON.stringify({
            user_id,
            enrollment_id,
            student_id,
            amount,
            course_id,
            pricing_plan_id,
            pricing_duration,
            pricing_duration_type
        }, null, 2)}`);

        if(!enrollment_id || !student_id || !user_id || !amount){
            logger.error("Missing required fields");
            return res.status(400).json(new asyncError(400,"Missing required fields",[]));
        }

        const orderService = await this.service.createOrder(
            enrollment_id,
            student_id,
            user_id,
            amount,
            course_id,
            pricing_plan_id,
            pricing_duration,
            pricing_duration_type
        );

        return res.status(orderService.status).json(new asyncResponse(orderService.status,orderService.message,orderService.data));
     
    })

    // Razorpay webhook handler. Captures successful payments where the client-side
    // /verify call never ran (e.g., user closed the tab during payment). Razorpay
    // retries this for ~24h on non-2xx, so we ACK fast and never throw.
    razorpayWebhook = asyncHandler(async(req:Request,res:Response): Promise<Response>=>{
        const secret = env.razorpayWebhookSecret;
        if (!secret) {
            logger.error("RAZORPAY_WEBHOOK_SECRET not set; rejecting webhook.");
            return res.status(500).json({ error: "Webhook misconfigured." });
        }

        // This route has its own express.raw() mount in api/server.ts, so req.body
        // is normally the untouched Buffer. req.rawBody (stashed by the global
        // express.json() verify callback) is kept as a fallback so signature
        // verification survives regardless of which parser handled the request.
        const reqRaw = req as RawBodyRequest;
        const rawBody = Buffer.isBuffer(req.body) ? req.body : reqRaw.rawBody;
        const signature = req.header("x-razorpay-signature");

        if (!rawBody || !signature) {
            logger.warn("Razorpay webhook missing rawBody or signature header.");
            return res.status(400).json({ error: "Missing signature." });
        }

        // HMAC-SHA256 of raw body using webhook secret. Compared in constant time.
        const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
        const expectedBuf = Buffer.from(expected, "hex");
        const providedBuf = Buffer.from(signature, "hex");
        if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
            logger.warn("Razorpay webhook signature mismatch.");
            return res.status(401).json({ error: "Invalid signature." });
        }

        // The signature is verified against raw bytes, so the JSON is parsed here
        // rather than by a body parser.
        let payload: any;
        try {
            payload = JSON.parse(rawBody.toString("utf8"));
        } catch (err: any) {
            logger.error(`Razorpay webhook body is not valid JSON: ${err?.message ?? err}`);
            return res.status(400).json({ error: "Malformed payload." });
        }

        const event: string = payload?.event ?? '';
        const paymentEntity = payload?.payload?.payment?.entity;
        const subscriptionEntity = payload?.payload?.subscription?.entity;

        /**
         * Subscription events go through the durable store-and-forward path.
         *
         * They must not touch checkValidAndUpdate: that function is keyed on an
         * order id (a mandate authorisation has none), its idempotency guard
         * assumes one payment per order rather than N over N months, and its
         * date arithmetic double-extends on replay.
         */
        const isSubscriptionEvent = event.startsWith('subscription.')
            || !!subscriptionEntity?.id
            || !!paymentEntity?.subscription_id
            || event === 'refund.processed';

        if (isSubscriptionEvent) {
            // x-razorpay-event-id is the documented idempotency key. The body
            // hash is a fallback, and is safe because a Razorpay retry resends
            // byte-identical content.
            const eventId = req.header("x-razorpay-event-id")
                || `sha:${crypto.createHash("sha256").update(rawBody).digest("hex")}`;

            let stored;
            try {
                stored = await RazorpayWebhookEvent.create({
                    event_id: eventId,
                    event,
                    account_id: payload?.account_id ?? "",
                    raw_body: rawBody.toString("utf8"),
                    signature,
                    razorpay_subscription_id: subscriptionEntity?.id ?? paymentEntity?.subscription_id ?? null,
                    razorpay_payment_id: paymentEntity?.id ?? null,
                    razorpay_order_id: paymentEntity?.order_id ?? null,
                    event_created_at: payload?.created_at ? new Date(payload.created_at * 1000) : null
                });
            } catch (err: any) {
                if (err?.code === 11000) {
                    // Already seen. Razorpay retries are expected, not an error.
                    return res.status(200).json({ received: true, duplicate: true });
                }
                // The ONLY 5xx we ever return: we could not even write it down,
                // which is exactly when Razorpay SHOULD retry.
                logger.error(`Webhook PERSIST FAILED (${eventId}); returning 500 so Razorpay retries: ${err?.message ?? err}`);
                return res.status(500).json({ error: "storage failure" });
            }

            // Durable, so it is safe to acknowledge.
            res.status(200).json({ received: true });

            // Inline for latency — the 'paying' screen is polling and a 2-minute
            // cron delay would time out the checkout. A failure here just leaves
            // the row for the retry cron; nothing is lost.
            processWebhookEvent(String(stored._id)).catch((err) =>
                logger.error(`Inline webhook processing failed for ${eventId}: ${err?.message ?? err}`)
            );

            return res;
        }

        // ---- one-time orders: unchanged ------------------------------------
        // ACK immediately. Process async — Razorpay will retry on non-2xx, so we
        // never want a slow downstream call to push us past their timeout.
        res.status(200).json({ received: true });

        try {
            if (event === "payment.captured" && paymentEntity?.id && paymentEntity?.order_id) {
                const notes = paymentEntity.notes || {};
                const userIdFromNotes = typeof notes.user_id === 'string' ? notes.user_id : '';
                if (!userIdFromNotes) {
                    logger.warn(`Razorpay webhook payment.captured for order ${paymentEntity.order_id} has no user_id in notes; skipping.`);
                    return res;
                }
                // Re-run verification path. checkValidAndUpdate is now idempotent —
                // if the client already verified, this is a no-op return.
                const result = await this.repository.checkValidAndUpdate(
                    paymentEntity.order_id,
                    paymentEntity.id,
                    true,
                    userIdFromNotes
                );
                logger.info(`Razorpay webhook processed payment.captured: order=${paymentEntity.order_id}, ok=${result.success}`);
            } else {
                logger.info(`Razorpay webhook event ignored: ${event}`);
            }
        } catch (err: any) {
            logger.error(`Razorpay webhook async processing threw: ${err?.message ?? err}`);
        }

        return res;
    })

    verifyPayment = asyncHandler(async(req:Request,res:Response)=>{
        const user_id = req.User?.userId;
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

        if(!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !user_id){
            logger.error("Missing required fields");
            return res.status(400).json(new asyncError(400,"Missing required fields",[]));
        }

        const verifyPaymentService = await this.service.verifyPayment(razorpay_order_id, razorpay_payment_id, razorpay_signature, user_id);

        return res.status(verifyPaymentService.status).json(new asyncResponse(verifyPaymentService.status,verifyPaymentService.message,[verifyPaymentService.data]));
        
    })

    // Get all payments for admin dashboard
    getAllPayments = asyncHandler(async(req:Request,res:Response)=>{
        console.log('getAllPayments called with query:', req.query);
        console.log('User:', req.User);
        
        const { page = 1, limit = 50, startDate, endDate, studentId } = req.query;

        const paymentsService = await this.service.getAllPayments(
            Number(page), 
            Number(limit), 
            startDate as string, 
            endDate as string,
            studentId as string
        );

        console.log('Payments service result:', paymentsService);
        return res.status(paymentsService.status).json(new asyncResponse(paymentsService.status, paymentsService.message, paymentsService.data));
    })

    // Get all payments without date filtering (for testing)
    getAllPaymentsNoFilter = asyncHandler(async(req:Request,res:Response)=>{
        console.log('getAllPaymentsNoFilter called');
        
        const paymentsService = await this.service.getAllPaymentsNoFilter();

        console.log('All payments service result:', paymentsService);
        return res.status(paymentsService.status).json(new asyncResponse(paymentsService.status, paymentsService.message, paymentsService.data));
    })

    // Get payment statistics for admin dashboard
    getPaymentStats = asyncHandler(async(req:Request,res:Response)=>{
        const { startDate, endDate } = req.query;

        const statsService = await this.service.getPaymentStats(
            startDate as string, 
            endDate as string
        );

        return res.status(statsService.status).json(new asyncResponse(statsService.status, statsService.message, statsService.data));
    })

    // Get payment chart data for admin dashboard
    getPaymentChartData = asyncHandler(async(req:Request,res:Response)=>{
        const { startDate, endDate, groupBy = 'day' } = req.query;

        if (!startDate || !endDate) {
            logger.error("Missing required date parameters");
            return res.status(400).json(new asyncError(400, "Start date and end date are required", []));
        }

        const chartService = await this.service.getPaymentChartData(
            startDate as string, 
            endDate as string, 
            groupBy as string
        );

        return res.status(chartService.status).json(new asyncResponse(chartService.status, chartService.message, chartService.data));
    })
}

export default new PaymentsController();
