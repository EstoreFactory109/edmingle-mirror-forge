import { Request, Response } from 'express';
import asyncHandler from '../utils/asynchandler';
import Payment from '../models/Payments/payments.model';
import PaymentTransaction from '../models/Payments/payment_transactions.model';
import PricingPlan from '../models/Payments/pricing_plans.model';
import { createRazorpayOrder, verifySignature } from '../services/Payment/razorpay.service';

/**
 * POST /api/payments/razorpay/order
 * Body:
 *  - enrollment_id: string (required)
 *  - student_id?: string
 *  - pricing_plan_id?: string
 *  - amount?: number  // rupees (only when no pricing_plan_id)
 */
export const createOrder = asyncHandler(async (req: Request, res: Response) => {
  const { enrollment_id, student_id, pricing_plan_id, amount } = req.body as {
    enrollment_id: string;
    student_id?: string;
    pricing_plan_id?: string;
    amount?: number;
  };

  if (!enrollment_id) return res.status(400).json({ message: 'enrollment_id is required' });

  let amountInRupees: number;
  let currency = 'INR';

  if (pricing_plan_id) {
    const plan = await PricingPlan.findById(pricing_plan_id);
    if (!plan || !plan.is_active) {
      return res.status(400).json({ message: 'Invalid or inactive pricing plan' });
    }
    amountInRupees = plan.price;
    currency = plan.currency ?? 'INR';
  } else {
    if (typeof amount !== 'number' || amount <= 0) {
      return res.status(400).json({ message: 'Valid amount is required when no pricing_plan_id is provided' });
    }
    amountInRupees = amount;
  }

  const order = await createRazorpayOrder(
    amountInRupees,
    `enroll_${enrollment_id}_${Date.now()}`,
    currency,
    { enrollment_id, student_id: student_id ?? '', pricing_plan_id: pricing_plan_id ?? '' }
  );

  // create a pending payment record
  const paymentDoc = await Payment.create({
    enrollment_id,
    student_id: student_id ?? undefined,
    amount: amountInRupees,
    currency,
    payment_method: 'razorpay',
    status: 'pending',
    razorpay_order_id: order.id,
  });

  res.json({
    keyId: process.env.RAZORPAY_KEY_ID,
    orderId: order.id,
    amount: order.amount, // paise
    currency: order.currency,
    paymentDbId: paymentDoc._id,
  });
});

/**
 * POST /api/payments/razorpay/verify
 * Body:
 *  - razorpay_order_id
 *  - razorpay_payment_id
 *  - razorpay_signature
 *  - paymentDbId
 */
export const verifyPayment = asyncHandler(async (req: Request, res: Response) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, paymentDbId } = req.body as {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    paymentDbId: string;
  };

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !paymentDbId) {
    return res.status(400).json({ message: 'Missing required fields' });
  }

  const payment = await Payment.findById(paymentDbId);
  if (!payment) return res.status(404).json({ message: 'Payment not found' });

  const isValid = verifySignature({ razorpay_order_id, razorpay_payment_id, razorpay_signature });

  if (!isValid) {
    await payment.markFailed();
    await PaymentTransaction.create({
      user_id: (payment.student_id ?? '').toString(),
      amount: payment.amount,
      currency: payment.currency,
      status: 'failed',
      payment_method: 'razorpay',
      transaction_id: razorpay_payment_id,
      payment_date: new Date(),
    });
    return res.status(400).json({ message: 'Invalid signature' });
  }

  await payment.markCompleted(razorpay_payment_id, razorpay_order_id);
  await PaymentTransaction.create({
    user_id: (payment.student_id ?? '').toString(), // or your actual user_id
    amount: payment.amount,
    currency: payment.currency,
    status: 'completed',
    payment_method: 'razorpay',
    transaction_id: razorpay_payment_id,
    payment_date: new Date(),
  });

  res.json({ message: 'Payment verified', paymentId: payment._id });
});
