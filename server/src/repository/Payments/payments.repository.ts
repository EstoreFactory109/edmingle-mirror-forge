import serviceResponse from "@/utils/serviceResponse";
import Payment from "@/models/Payments/payments.model";
import PaymentTransaction from "@/models/Payments/payment_transactions.model";
import logger from "@/utils/logger";

class PaymentsRepository{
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
          
          // mark successful
          await payment.markCompleted(razorpay_payment_id, razorpay_order_id);
          await txn.markCompleted(razorpay_payment_id);
          
          return new serviceResponse(true, 200, "Payment verified successfully", { verified: true });
    }
}

export default PaymentsRepository;