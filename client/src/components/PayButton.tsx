import React, { useState } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '@/lib/api-config';

// Load Razorpay script
const loadScript = (src: string): Promise<boolean> => {
  return new Promise((resolve) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve(true);
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

declare global {
  interface Window {
    Razorpay: any;
  }
}

type Props = {
  enrollmentId: string;      // required
  studentId?: string;        // optional
  pricingPlanId?: string;    // if passed, server will fetch price from DB
  amount?: number;           // rupees (only when no pricingPlanId)
  label?: string;            // button text
  onSuccess?: (paymentId: string) => void; // callback after verify
  onError?: (message: string) => void;     // callback on error
  className?: string;        // additional CSS classes
  disabled?: boolean;        // disable button
};

export default function PayButton({
  enrollmentId,
  studentId,
  pricingPlanId,
  amount,
  label = 'Pay with Razorpay',
  onSuccess,
  onError,
  className = '',
  disabled = false,
}: Props) {
  const [loading, setLoading] = useState(false);

  const handlePay = async () => {
    try {
      setLoading(true);

      // 1) Ensure SDK is present
      const ok = await loadScript('https://checkout.razorpay.com/v1/checkout.js');
      if (!ok) throw new Error('Failed to load Razorpay SDK. Disable ad blockers and try again.');

      // 2) Ask server to create an order and a pending payment record
      const init = await axios.post(`${API_BASE_URL}/api/payments/razorpay/order`, {
        enrollment_id: enrollmentId,
        student_id: studentId,
        pricing_plan_id: pricingPlanId,
        amount, // used only when no pricingPlanId
      }).then(r => r.data);

      // 3) Open Razorpay Checkout
      const rzp = new window.Razorpay({
        key: init.keyId,
        order_id: init.orderId,
        amount: init.amount,        // paise
        currency: init.currency,
        name: 'EdMingle LMS',
        description: 'Course payment',
        image: '/favicon.ico',
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          // 4) Verify on the server (HMAC)
          const verify = await axios.post(`${API_BASE_URL}/api/payments/razorpay/verify`, {
            razorpay_order_id: resp.razorpay_order_id,
            razorpay_payment_id: resp.razorpay_payment_id,
            razorpay_signature: resp.razorpay_signature,
            paymentDbId: init.paymentDbId,
          }).then(r => r.data);

          if (onSuccess) onSuccess(verify.paymentId);
          else alert('Payment successful!');
        },
        modal: {
          ondismiss: () => {
            setLoading(false);
            // Optional: you can notify user they closed the modal
          }
        },
        prefill: {
          // name: currentUser?.name,
          // email: currentUser?.email,
        },
        notes: {
          enrollment_id: enrollmentId,
          pricing_plan_id: pricingPlanId ?? '',
        },
        theme: { color: '#2563eb' },
      });

      rzp.open();
    } catch (err: any) {
      console.error(err);
      setLoading(false);
      if (onError) onError(err?.response?.data?.message || err.message || 'Payment failed');
      else alert(err?.response?.data?.message || err.message || 'Payment failed');
    }
  };

  return (
    <button 
      onClick={handlePay} 
      disabled={loading || disabled} 
      className={`px-4 py-2 bg-edmingle-primary text-white rounded hover:bg-edmingle-dark disabled:opacity-50 ${className}`}
    >
      {loading ? 'Processing…' : label}
    </button>
  );
}
