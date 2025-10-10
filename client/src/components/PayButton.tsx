declare global { interface Window { Razorpay: any } }

async function postJSON(url: string, data: any) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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

import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Loader2 } from 'lucide-react';

export default function PayButton(props: {
  apiBase: string;               // e.g. import.meta.env.VITE_API_BASE
  enrollmentId: string;          // target enrollment for this course
  studentId?: string;            // optional
  userId: string;                // logged-in user id
  amountRupees: number;          // price in INR
  title: string;                 // course title
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  courseId?: string;             // course ID for enrollment creation
  pricingPlanId?: string;        // pricing plan ID for enrollment creation
}) {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  
  const pay = async () => {
    setIsLoading(true);
    const ok = await loadScript('https://checkout.razorpay.com/v1/checkout.js');
    if (!ok) {
      setIsLoading(false);
      return alert('Failed to load Razorpay');
    }

    // 1) create server order + pending DB records
    const response = await postJSON(`${props.apiBase}/payments/razorpay/order`, {
      enrollment_id: props.enrollmentId,
      student_id: props.studentId,
      user_id: props.userId,
      amount: props.amountRupees,
      course_id: props.courseId,
      pricing_plan_id: props.pricingPlanId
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
      name: 'Your LMS',
      description: props.title,
      prefill: {
        name: props.userName || '',
        email: props.userEmail || '',
        contact: props.userPhone || ''
      },
      theme: { color: '#3399cc' },
      handler: async (response: any) => {
        // response has: razorpay_payment_id, razorpay_order_id, razorpay_signature
        try {
          const verify = await postJSON(`${props.apiBase}/payments/razorpay/verify`, {
            ...response,
            user_id: props.userId
          });
          
          console.log('Verification response:', verify); // Debug log
          
          // Check if payment was verified (data is returned as array from controller)
          const isVerified = verify.status === 200 && verify.data?.[0]?.verified === true;
          
          if (isVerified) {
            // Navigate to success page with details
            navigate(`/payment/success?order_id=${response.razorpay_order_id}&payment_id=${response.razorpay_payment_id}&amount=${props.amountRupees}&course_name=${encodeURIComponent(props.title)}`);
          } else {
            // Navigate to failure page
            navigate(`/payment/failure?reason=${encodeURIComponent('Payment verification failed')}&order_id=${response.razorpay_order_id}&amount=${props.amountRupees}&course_name=${encodeURIComponent(props.title)}`);
          }
        } catch (e: any) {
          // Navigate to failure page on verification error
          navigate(`/payment/failure?reason=${encodeURIComponent('Verification error: ' + e.message)}&order_id=${response.razorpay_order_id}&amount=${props.amountRupees}&course_name=${encodeURIComponent(props.title)}`);
        }
      },
      modal: {
        ondismiss: () => {
          // user closed the popup without paying
          console.log('Checkout closed');
          setIsLoading(false);
        }
      }
    });

    rzp.on('payment.failed', (resp: any) => {
      console.error('Payment failed:', resp);
      const reason = resp.error?.description || 'Payment failed';
      setIsLoading(false);
      navigate(`/payment/failure?reason=${encodeURIComponent(reason)}&order_id=${init.orderId}&amount=${props.amountRupees}&course_name=${encodeURIComponent(props.title)}`);
    });

    rzp.open();
  };

  return (
    <button 
      onClick={pay}
      disabled={isLoading}
      className="w-full text-white font-semibold py-3 px-6 rounded-lg transition-colors duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
      style={{ backgroundColor: '#eaa351' }}
      onMouseEnter={(e) => !isLoading && (e.target.style.backgroundColor = '#d4943f')}
      onMouseLeave={(e) => !isLoading && (e.target.style.backgroundColor = '#eaa351')}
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
      {isLoading ? 'Processing...' : 'Proceed to Payment'}
    </button>
  );
}
