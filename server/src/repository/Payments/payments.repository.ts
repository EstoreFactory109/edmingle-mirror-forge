import serviceResponse from "@/utils/serviceResponse";
import Payment from "@/models/Payments/payments.model";
import PaymentTransaction from "@/models/Payments/payment_transactions.model";
import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
import logger from "@/utils/logger";
import { razorpayConfig } from "@/config/configurations";
import razorpay from "razorpay";
import { Types } from "mongoose";

class PaymentsRepository{
    private razorpay = new razorpay(razorpayConfig);
    createPayment = async(enrollment_id:string, student_id:string, amount:number, currency:string, payment_method:string, status:string, razorpay_order_id:string, user_id:string)=>{

        const payment = await Payment.create({
            temporary_enrollment_id: enrollment_id, // Store as temporary ID
            student_id: student_id || null,
            amount: Number(amount),
            currency: 'INR',
            payment_method: 'razorpay',
            status: 'pending',
            razorpay_order_id: razorpay_order_id
          });

          if(!payment){
            logger.error("Failed to create payment");
            return new serviceResponse(false,500,"Failed to create payment",null);
          }

         const txn = await PaymentTransaction.create({
            user_id: String(user_id),
            amount: Number(amount),
            currency: 'INR',
            status: 'pending',
            payment_method: 'razorpay',
         });

         if(!txn){
            logger.error("Failed to create transaction");
            return new serviceResponse(false,500,"Failed to create transaction",null);
         }

         return new serviceResponse(true,200,"Payment and transaction created successfully",{payment,txn});
    }

    checkValidAndUpdate = async(razorpay_order_id:string, razorpay_payment_id:string, isValid:boolean, user_id:string)=>{
        const payment = await Payment.findOne({ razorpay_order_id: razorpay_order_id });
        if(!payment){
            logger.error("Payment not found");
            return new serviceResponse(false,404,"Payment not found",null);
        }

        const txn = await PaymentTransaction.findOne({
            user_id: String(user_id),
            amount: payment.amount,
            status: 'pending',
            payment_method: 'razorpay'
          }).sort({ createdAt: -1 });

          if(!txn){
            logger.error("Transaction not found");
            return new serviceResponse(false,404,"Transaction not found",null);
          }

          if (!isValid) {
            // mark failed
            await payment.markFailed();
            if (txn) await txn.markFailed();
            return new serviceResponse(false, 400, "Payment verification failed", null);
          }
          
          // Payment is valid - create enrollment record if enrollment data exists
          let enrollmentId: any = null;
          try {
            // Get the order details from Razorpay to extract enrollment info from notes
            const order = await this.razorpay.orders.fetch(razorpay_order_id);
            const notes = order.notes || {};
            
            // Check if we have enrollment details in notes
            if (notes.course_id && notes.student_id) {
              logger.info(`Creating enrollment record for payment ${payment._id}`);
              
              // Create enrollment record
              const enrollmentData: any = {
                student_id: notes.student_id,
                course_id: notes.course_id,
                status: 'active',
                payment_status: 'paid',
                payment_id: razorpay_payment_id,
                payment_intent_id: razorpay_order_id
              };

              // Only add pricing_plan_id if it exists and is a valid ObjectId
              if (notes.pricing_plan_id && typeof notes.pricing_plan_id === 'string' && notes.pricing_plan_id.match(/^[0-9a-fA-F]{24}$/)) {
                enrollmentData.pricing_plan_id = notes.pricing_plan_id;
              }

              const enrollment = await Enrollment.create(enrollmentData);
              
              if (enrollment) {
                enrollmentId = enrollment._id;
                logger.info(`Created enrollment record ${enrollmentId} for payment ${payment._id}`);
              }
            } else {
              logger.warn(`No enrollment data found in order notes for payment ${payment._id}`);
            }
          } catch (enrollmentError) {
            logger.error("Failed to create enrollment record: " + (enrollmentError instanceof Error ? enrollmentError.message : String(enrollmentError)));
            // Continue with payment completion even if enrollment creation fails
            // This ensures payment is still marked as successful
          }
          
          // mark successful
          await payment.markCompleted(razorpay_payment_id, razorpay_order_id);
          await txn.markCompleted(razorpay_payment_id);
          
          return new serviceResponse(true, 200, "Payment verified successfully", { verified: true, enrollmentId });
    }
}

export default PaymentsRepository;