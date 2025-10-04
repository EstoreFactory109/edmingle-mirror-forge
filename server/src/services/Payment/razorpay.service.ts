import crypto from 'crypto';
import { razorpay } from '../../config/razorpay';

export async function createRazorpayOrder(
  amountInRupees: number,
  receipt: string,
  currency = 'INR',
  notes?: Record<string, string>
) {
  return razorpay.orders.create({
    amount: Math.round(amountInRupees * 100), // convert to paise
    currency,
    receipt,
    notes,
  });
}

export function verifySignature({
  razorpay_order_id,
  razorpay_payment_id,
  razorpay_signature,
}: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}) {
  const payload = `${razorpay_order_id}|${razorpay_payment_id}`;
  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET as string)
    .update(payload)
    .digest('hex');
  return expected === razorpay_signature;
}
