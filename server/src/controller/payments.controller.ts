import {Request,Response} from "express";
import crypto from "crypto";
import "@/Types/requests.d";
import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import logger from "@/utils/logger";
import PaymentsService from "@/services/Payments/payments.service";
import PaymentsRepository from "@/repository/Payments/payments.repository";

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
        const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
        if (!secret) {
            logger.error("RAZORPAY_WEBHOOK_SECRET not set; rejecting webhook.");
            return res.status(500).json({ error: "Webhook misconfigured." });
        }

        const reqRaw = req as RawBodyRequest;
        const rawBody = reqRaw.rawBody;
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

        // ACK immediately. Process async — Razorpay will retry on non-2xx, so we
        // never want a slow downstream call to push us past their timeout.
        res.status(200).json({ received: true });

        try {
            const event = req.body?.event;
            const paymentEntity = req.body?.payload?.payment?.entity;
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
