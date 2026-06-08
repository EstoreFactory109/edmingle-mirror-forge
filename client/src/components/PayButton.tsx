import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';

declare global { 
  interface Window { 
    Razorpay: any 
  } 
}

async function postJSON(url: string, data: any) {
  const r = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
    },
    body: JSON.stringify(data),
    credentials: 'include' // Include cookies and authentication credentials
  });
  
  console.log('Response status:', r.status, 'OK:', r.ok); // Debug log
  
  // Check if response has content and is JSON
  const contentType = r.headers.get('content-type');
  const hasJsonContent = contentType && contentType.includes('application/json');
  
  let responseData;
  if (hasJsonContent) {
    try {
      responseData = await r.json();
    } catch (error) {
      console.error('Failed to parse JSON response:', error);
      throw new Error('Invalid JSON response from server');
    }
  } else {
    // If not JSON, get text response for error details
    const textResponse = await r.text();
    console.error('Non-JSON response received:', textResponse);
    throw new Error(`Server returned non-JSON response: ${r.status} ${r.statusText}`);
  }
  
  console.log('Response data:', responseData); // Debug log
  
  // Consider 200-299 as success
  if (r.status < 200 || r.status >= 300) {
    throw new Error(responseData.message || `Request failed with status ${r.status}`);
  }
  
  return responseData;
}

function loadScript(src: string) {
  return new Promise<boolean>((resolve) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve(true);
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

type Props = {
  enrollmentId: string;      // required
  studentId?: string;        // optional
  userId?: string;           // logged-in user id
  pricingPlanId?: string;    // if passed, server will fetch price from DB
  amount?: number;           // rupees (only when no pricingPlanId)
  title?: string;            // course title
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  courseId?: string;         // course ID for enrollment creation
  label?: string;            // button text
  onSuccess?: (paymentId: string) => void; // callback after verify
  onError?: (message: string) => void;     // callback on error
  className?: string;        // additional CSS classes
  disabled?: boolean;        // disable button
};

export default function PayButton({
  enrollmentId,
  studentId,
  userId,
  pricingPlanId,
  amount,
  title = 'Course payment',
  userName,
  userEmail,
  userPhone,
  courseId,
  label = 'Proceed to Payment',
  onSuccess,
  onError,
  className = '',
  disabled = false,
}: Props) {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  
  const handlePay = async () => {
    try {
      setIsLoading(true);
      const ok = await loadScript('https://checkout.razorpay.com/v1/checkout.js');
      if (!ok) {
        setIsLoading(false);
        return alert('Failed to load Razorpay');
      }

      // 1) create server order + pending DB records
      const response = await postJSON(`${API_BASE_URL}${API_ENDPOINTS.payments.createOrder}`, {
        enrollment_id: enrollmentId,
        student_id: studentId,
        user_id: userId,
        amount: amount,
        course_id: courseId,
        pricing_plan_id: pricingPlanId
      });

      const init = response.data || response; // Handle both response formats
      
      console.log('Razorpay init data:', init); // Debug log
      
      if (!init.keyId) {
        setIsLoading(false);
        alert('Razorpay key not configured. Please check server configuration.');
        return;
      }

      // 2) open Razorpay Checkout
      const rzp = new window.Razorpay({
        key: init.keyId,
        order_id: init.orderId,
        amount: init.amount,  // paise
        currency: init.currency,
        name: 'EdMingle LMS',
        description: title,
        image: '/favicon.ico',
        prefill: {
          name: userName || '',
          email: userEmail || '',
          contact: userPhone ? userPhone.replace(/\D/g, '') : '' // Remove non-digits from phone
        },
        theme: { color: '#2563eb' },
        options: {
          checkout: {
            method: {
              netbanking: 0,
              wallet: 0,
              upi: 1,
              card: 1
            }
          }
        },
        handler: async (response: any) => {
          // response has: razorpay_payment_id, razorpay_order_id, razorpay_signature
          try {
            const verify = await postJSON(`${API_BASE_URL}${API_ENDPOINTS.payments.verifyPayment}`, {
              ...response,
              user_id: userId
            });
            
            console.log('Verification response:', verify); // Debug log

            // Check if payment was verified (data is returned as array from controller)
            const result0 = verify.data?.[0];
            const isVerified = verify.status === 200 && result0?.verified === true;
            // Payment captured, but enrollment couldn't be set up yet — access is pending.
            const manualReview = result0?.manualReview === true;

            if (isVerified) {
              if (manualReview) {
                console.warn('Payment captured but enrollment is pending manual review:', verify.message);
              }
              if (onSuccess) {
                onSuccess(result0?.paymentId || response.razorpay_payment_id);
              } else {
                // Navigate to success page with details
                const params = new URLSearchParams({
                  order_id: response.razorpay_order_id,
                  payment_id: response.razorpay_payment_id,
                  amount: amount.toString(),
                  course_name: title
                });
                if (courseId) {
                  params.append('courseId', courseId);
                }
                if (manualReview) {
                  params.append('manualReview', '1');
                }
                navigate(`/payment/success?${params.toString()}`);
              }
            } else {
              if (onError) {
                onError('Payment verification failed');
              } else {
                // Navigate to failure page
                navigate(`/payment/failure?reason=${encodeURIComponent('Payment verification failed')}&order_id=${response.razorpay_order_id}&amount=${amount}&course_name=${encodeURIComponent(title)}`);
              }
            }
          } catch (e: any) {
            if (onError) {
              onError('Verification error: ' + e.message);
            } else {
              // Navigate to failure page on verification error
              navigate(`/payment/failure?reason=${encodeURIComponent('Verification error: ' + e.message)}&order_id=${response.razorpay_order_id}&amount=${amount}&course_name=${encodeURIComponent(title)}`);
            }
          }
        },
        modal: {
          ondismiss: () => {
            // user closed the popup without paying
            console.log('Checkout closed');
            setIsLoading(false);
          }
        },
        notes: {
          enrollment_id: enrollmentId,
          pricing_plan_id: pricingPlanId ?? '',
        }
      });

      rzp.on('payment.failed', (resp: any) => {
        console.error('Payment failed:', resp);
        const reason = resp.error?.description || 'Payment failed';
        setIsLoading(false);
        if (onError) {
          onError(reason);
        } else {
          navigate(`/payment/failure?reason=${encodeURIComponent(reason)}&order_id=${init.orderId}&amount=${amount}&course_name=${encodeURIComponent(title)}`);
        }
      });

      rzp.on('modal.closed', () => {
        console.log('Razorpay modal closed');
        setIsLoading(false);
      });

      rzp.open();
    } catch (err: any) {
      console.error(err);
      setIsLoading(false);
      if (onError) onError(err?.response?.data?.message || err.message || 'Payment failed');
      else alert(err?.response?.data?.message || err.message || 'Payment failed');
    }
  };

  return (
    <button 
      onClick={handlePay}
      disabled={isLoading || disabled}
      className={`w-full text-white font-semibold py-3 px-6 rounded-lg transition-colors duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      style={{ backgroundColor: '#eaa351' }}
      onMouseEnter={(e) => !isLoading && !disabled && ((e.target as HTMLButtonElement).style.backgroundColor = '#d4943f')}
      onMouseLeave={(e) => !isLoading && !disabled && ((e.target as HTMLButtonElement).style.backgroundColor = '#eaa351')}
    >
      {isLoading ? (
        <Loader2 className="w-5 h-5 animate-spin" />
      ) : (
        <svg
          className="w-5 h-5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
          />
        </svg>
      )}
      {isLoading ? 'Processing...' : label}
    </button>
  );
}
