import {Request,Response} from "express";
import "@/Types/requests.d";
import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import logger from "@/utils/logger";
import PaymentsService from "@/services/Payments/payments.service";
import PaymentsRepository from "@/repository/Payments/payments.repository";


class PaymentsController{
    private repository = new PaymentsRepository();
    private service = new PaymentsService(this.repository);

    createOrder = asyncHandler(async(req:Request,res:Response)=>{

        const user_id = req.User?.userId;
        console.log(user_id);
        const { enrollment_id, student_id, amount, course_id, pricing_plan_id } = req.body;

        logger.info(`Payment order request received: ${JSON.stringify({
            user_id,
            enrollment_id,
            student_id,
            amount,
            course_id,
            pricing_plan_id
        }, null, 2)}`);

        if(!enrollment_id || !student_id || !user_id || !amount){
            logger.error("Missing required fields");
            return res.status(400).json(new asyncError(400,"Missing required fields",[]));
        }

        const orderService = await this.service.createOrder(enrollment_id, student_id, user_id, amount, course_id, pricing_plan_id);

        return res.status(orderService.status).json(new asyncResponse(orderService.status,orderService.message,orderService.data));
     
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
