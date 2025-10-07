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
}

export default new PaymentsController();