import { generateReceiptId } from "@/utils/generateReceiptId";
import { razorpayConfig } from "@/config/configurations";
import razorpay from "razorpay";
import PaymentsRepository from "@/repository/Payments/payments.repository";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";
import crypto from "crypto";
import mongoose from "mongoose";
import Course from "@/models/Courses/course.model";
import PricingPlan from "@/models/Payments/pricing_plans.model";
import { env } from "@/config/configurations";

class PaymentsService {
    private repository: PaymentsRepository;
    private razorpay = new razorpay(razorpayConfig);

    constructor(repository: PaymentsRepository) {
        this.repository = repository;
    }

    // Resolve the authoritative price (in rupees) from the database for the
    // requested course/plan, so we never trust a client-supplied amount.
    // Returns null when no price can be resolved (caller then fails open and
    // logs, to avoid blocking unusual/legacy configurations).
    private resolveExpectedAmount = async (
        course_id?: string,
        pricing_plan_id?: string,
        pricing_duration?: number | string,
        pricing_duration_type?: string
    ): Promise<number | null> => {
        try {
            // 1) pricing_plan_id may reference a PricingPlan document.
            if (pricing_plan_id && mongoose.Types.ObjectId.isValid(pricing_plan_id)) {
                const plan = await PricingPlan.findById(pricing_plan_id);
                if (plan && typeof plan.price === 'number') {
                    return plan.price;
                }
            }

            if (course_id && mongoose.Types.ObjectId.isValid(course_id)) {
                const course = await Course.findById(course_id);
                if (course && Array.isArray(course.price) && course.price.length > 0) {
                    // 2) pricing_plan_id may reference a course.price[] subdocument _id.
                    if (pricing_plan_id) {
                        const byId = course.price.find((p: any) => p._id?.toString() === pricing_plan_id);
                        if (byId && typeof byId.amount === 'number') {
                            return byId.amount;
                        }
                    }

                    // 3) match by the selected duration + durationType.
                    if (pricing_duration !== undefined && pricing_duration !== null && pricing_duration !== '') {
                        const dur = Number(pricing_duration);
                        const byDuration = course.price.find((p: any) =>
                            Number(p.duration) === dur &&
                            (!pricing_duration_type || p.durationType === pricing_duration_type)
                        );
                        if (byDuration && typeof byDuration.amount === 'number') {
                            return byDuration.amount;
                        }
                    }

                    // 4) single-price course: unambiguous.
                    if (course.price.length === 1 && typeof course.price[0].amount === 'number') {
                        return course.price[0].amount;
                    }
                }
            }
        } catch (error) {
            logger.error(`resolveExpectedAmount failed: ${error instanceof Error ? error.message : String(error)}`);
        }
        return null;
    }

    createOrder = async (
        enrollment_id: string,
        student_id: string,
        user_id: string,
        amount: number,
        course_id?: string,
        pricing_plan_id?: string,
        pricing_duration?: number | string,
        pricing_duration_type?: string
    ) => {
        logger.info(`Creating Razorpay order with data: ${JSON.stringify({
            enrollment_id,
            student_id,
            user_id,
            amount,
            course_id,
            pricing_plan_id,
            pricing_duration,
            pricing_duration_type
        }, null, 2)}`);

        // Never trust the client-supplied amount. Resolve the real price from the
        // database; if it resolves and disagrees with what the client sent, reject.
        // If it can't be resolved, fall open (log) so unusual configs aren't blocked.
        const expectedAmount = await this.resolveExpectedAmount(course_id, pricing_plan_id, pricing_duration, pricing_duration_type);
        let chargeAmount = Number(amount);
        if (expectedAmount !== null) {
            if (!Number.isFinite(chargeAmount) || Math.abs(chargeAmount - expectedAmount) > 0.01) {
                logger.error(`Amount mismatch on createOrder: client sent ${amount}, DB price is ${expectedAmount} (course=${course_id}, plan=${pricing_plan_id}). Rejecting.`);
                return new serviceResponse(false, 400, "Payment amount does not match the course price. Please refresh the page and try again.", null);
            }
            // Use the authoritative DB price for the actual charge.
            chargeAmount = expectedAmount;
        } else {
            logger.warn(`Could not resolve expected price for amount validation (course=${course_id}, plan=${pricing_plan_id}); proceeding with client amount ${amount}.`);
        }

        if (!Number.isFinite(chargeAmount) || chargeAmount <= 0) {
            logger.error(`Invalid charge amount ${chargeAmount} for order (course=${course_id}, plan=${pricing_plan_id}).`);
            return new serviceResponse(false, 400, "Invalid payment amount.", null);
        }

        const receiptId = generateReceiptId();
        const order = await this.razorpay.orders.create({
            amount: Math.round(chargeAmount * 100),
            currency: 'INR',
            receipt: receiptId,
            notes: {
                enrollment_id,
                student_id,
                user_id,
                course_id: course_id || '',
                pricing_plan_id: pricing_plan_id || '',
                // The user-selected option from course.price[]. Backend uses these to
                // compute the correct expire_date instead of always using course.price[0].
                pricing_duration: pricing_duration !== undefined && pricing_duration !== null ? String(pricing_duration) : '',
                pricing_duration_type: pricing_duration_type || ''
            }
        });
        
        logger.info(`Razorpay order created with ID: ${order.id}`);

        const paymentDetails = await this.repository.createPayment(enrollment_id, student_id, chargeAmount, "INR", "razorpay", "pending", order.id, user_id);
        if (paymentDetails.success === false) {
            logger.error("Failed to create payment");
            return new serviceResponse(false, 500, "Failed to create payment", null);
        }

        return new serviceResponse(true, 200, "Payment created successfully", {
            keyId: env.razorpayKeyId, // Add Razorpay key ID here
            orderId: order.id,
            amount: order.amount, // paise
            currency: order.currency,
            paymentDbId: paymentDetails.data?.payment._id,
            txnDbId: paymentDetails.data?.txn._id,
        });
    }

    verifyPayment = async(razorpay_order_id:string, razorpay_payment_id:string, razorpay_signature:string, user_id:string)=>{
        const hmac = crypto.createHmac('sha256', env.razorpayKeySecret as string);
        hmac.update(`${razorpay_order_id}|${razorpay_payment_id}`);
        const expected = hmac.digest('hex');

        // Constant-time comparison to avoid leaking signature info via timing.
        let isValid = false;
        try {
            const expectedBuf = Buffer.from(expected, 'hex');
            const providedBuf = Buffer.from(razorpay_signature, 'hex');
            isValid = expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
        } catch {
            isValid = false;
        }

        const checkValidAndUpdate = await this.repository.checkValidAndUpdate(razorpay_order_id,razorpay_payment_id,isValid,user_id);

        if(checkValidAndUpdate.success === false){
            logger.error("Failed to verify payment");
            return new serviceResponse(checkValidAndUpdate.success, checkValidAndUpdate.status, checkValidAndUpdate.message, { verified: false });
        }

        // Get the payment ID from the response
        const paymentId = checkValidAndUpdate.data?.paymentId || checkValidAndUpdate.data?.enrollmentId || null;

        return new serviceResponse(true, 200, checkValidAndUpdate.message, {
            verified: true,
            manualReview: checkValidAndUpdate.data?.manualReview || false,
            paymentId: paymentId || razorpay_payment_id,
            enrollmentId: checkValidAndUpdate.data?.enrollmentId || null
        });
    }

    // Get all payments for admin dashboard
    getAllPayments = async (page: number = 1, limit: number = 50, startDate?: string, endDate?: string, studentId?: string) => {
        return await this.repository.getAllPayments(page, limit, startDate, endDate, studentId);
    }

    // Get all payments without date filtering (for testing)
    getAllPaymentsNoFilter = async () => {
        return await this.repository.getAllPaymentsNoFilter();
    }

    // Get payment statistics for admin dashboard
    getPaymentStats = async (startDate?: string, endDate?: string) => {
        return await this.repository.getPaymentStats(startDate, endDate);
    }

    // Get payment chart data for admin dashboard
    getPaymentChartData = async (startDate: string, endDate: string, groupBy: string = 'day') => {
        return await this.repository.getPaymentChartData(startDate, endDate, groupBy);
    }
}

export default PaymentsService;