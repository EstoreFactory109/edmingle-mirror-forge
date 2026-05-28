import { generateReceiptId } from "@/utils/generateReceiptId";
import { razorpayConfig } from "@/config/configurations";
import razorpay from "razorpay";
import PaymentsRepository from "@/repository/Payments/payments.repository";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";
import crypto from "crypto";
import { env } from "@/config/configurations";

class PaymentsService {
    private repository: PaymentsRepository;
    private razorpay = new razorpay(razorpayConfig);

    constructor(repository: PaymentsRepository) {
        this.repository = repository;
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

        const receiptId = generateReceiptId();
        const order = await this.razorpay.orders.create({
            amount: Math.round(Number(amount) * 100),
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

        const paymentDetails = await this.repository.createPayment(enrollment_id, student_id, Number(amount), "INR", "razorpay", "pending", order.id, user_id);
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
        const isValid = expected === razorpay_signature;

        const checkValidAndUpdate = await this.repository.checkValidAndUpdate(razorpay_order_id,razorpay_payment_id,isValid,user_id);

        if(checkValidAndUpdate.success === false){
            logger.error("Failed to verify payment");
            return new serviceResponse(false, 500, "Failed to verify payment", { verified: false });
        }

        // Get the payment ID from the response
        const paymentId = checkValidAndUpdate.data?.paymentId || checkValidAndUpdate.data?.enrollmentId || null;
        
        return new serviceResponse(true, 200, "Payment verified successfully", { 
            verified: true,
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