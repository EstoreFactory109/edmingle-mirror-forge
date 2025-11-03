import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { ShoppingCart, CreditCard } from 'lucide-react';
import axios from 'axios';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';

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

interface CheckoutState {
  enrollmentId?: string;
  studentId?: string;
  courseTitle?: string;
  batchTitle?: string;
  amount?: number;
  pricingPlanId?: string;
}

declare global {
  interface Window {
    Razorpay: any;
  }
}

export default function CheckoutPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  
  // Get checkout data from navigation state
  const checkoutData = location.state as CheckoutState;

  useEffect(() => {
    // Redirect if no checkout data
    if (!checkoutData || !checkoutData.enrollmentId) {
      toast.error('Invalid checkout data. Please try enrolling again.');
      navigate('/courses');
    }
  }, [checkoutData, navigate]);

  if (!checkoutData) {
    return null;
  }

  const handlePayment = async () => {
    try {
      setLoading(true);

      // Load Razorpay SDK
      const scriptLoaded = await loadScript('https://checkout.razorpay.com/v1/checkout.js');
      if (!scriptLoaded) {
        throw new Error('Failed to load payment gateway. Please check your internet connection and try again.');
      }

      // Create order through backend
      const orderResponse = await axios.post(`${API_BASE_URL}${API_ENDPOINTS.payments.createOrder}`, {
        enrollment_id: checkoutData.enrollmentId,
        student_id: checkoutData.studentId || user?.id,
        pricing_plan_id: checkoutData.pricingPlanId,
        amount: checkoutData.amount,
      });

      const orderData = orderResponse.data;

      // Configure Razorpay options
      const options = {
        key: orderData.keyId,
        order_id: orderData.orderId,
        amount: orderData.amount, // in paise
        currency: orderData.currency || 'INR',
        name: 'EdMingle LMS',
        description: `Payment for ${checkoutData.courseTitle || 'Course'}`,
        image: '/favicon.ico',
        handler: async function (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) {
          try {
            // Verify payment on backend
            const verifyResponse = await axios.post(`${API_BASE_URL}${API_ENDPOINTS.payments.verifyPayment}`, {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              paymentDbId: orderData.paymentDbId,
            });

            if (verifyResponse.data.paymentId) {
              toast.success('Payment successful! Redirecting to your dashboard...');
              setTimeout(() => {
                navigate(`/payment/success/${verifyResponse.data.paymentId}`);
              }, 1500);
            }
          } catch (error: any) {
            console.error('Payment verification error:', error);
            toast.error(error.response?.data?.message || 'Payment verification failed');
          }
        },
        prefill: {
          name: user?.user_metadata?.first_name + ' ' + user?.user_metadata?.last_name || '',
          email: user?.email || '',
          contact: user?.user_metadata?.phone || '',
        },
        notes: {
          enrollment_id: checkoutData.enrollmentId,
          course_title: checkoutData.courseTitle || '',
        },
        theme: {
          color: '#2563eb',
        },
        modal: {
          ondismiss: function() {
            setLoading(false);
            toast.info('Payment cancelled');
          }
        }
      };

      // Initialize Razorpay
      const razorpay = new window.Razorpay(options);
      razorpay.open();
    } catch (error: any) {
      console.error('Payment error:', error);
      toast.error(error.response?.data?.message || error.message || 'Payment failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800 mb-2">Checkout</h1>
          <p className="text-gray-600">Complete your payment to enroll in the course</p>
        </div>

        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5" />
              Order Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="border-b pb-4">
              <h3 className="font-semibold text-lg">{checkoutData.courseTitle || 'Course Enrollment'}</h3>
              {checkoutData.batchTitle && (
                <p className="text-sm text-gray-600">Batch: {checkoutData.batchTitle}</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-gray-600">Subtotal</span>
                <span className="font-medium">₹{checkoutData.amount || 0}</span>
              </div>
              <div className="flex justify-between items-center text-lg font-bold">
                <span>Total</span>
                <span className="text-edmingle-primary">₹{checkoutData.amount || 0}</span>
              </div>
            </div>

            <div className="pt-4">
              <Button
                onClick={handlePayment}
                disabled={loading}
                className="w-full bg-edmingle-primary hover:bg-edmingle-dark"
                size="lg"
              >
                {loading ? (
                  <>Processing...</>
                ) : (
                  <>
                    <CreditCard className="w-5 h-5 mr-2" />
                    Pay ₹{checkoutData.amount || 0}
                  </>
                )}
              </Button>
            </div>

            <div className="text-center text-sm text-gray-500 pt-2">
              <p>Powered by Razorpay</p>
              <p className="mt-1">100% Secure Payment</p>
            </div>
          </CardContent>
        </Card>

        <div className="mt-6 text-center">
          <Button
            variant="link"
            onClick={() => {
              // Try to go back, fallback to courses if no history
              if (window.history.length > 1) {
                navigate(-1);
              } else {
                navigate('/courses');
              }
            }}
            className="text-gray-600"
          >
            ← Back to Course
          </Button>
        </div>
      </div>
    </div>
  );
}
