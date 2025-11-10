import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { ShoppingCart, CreditCard, Loader2 } from 'lucide-react';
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

interface RenewalData {
  enrollmentId: string;
  courseId: string;
  pricingPlanId?: string;
  studentId: string;
  courseTitle?: string;
  amount?: number;
}

declare global {
  interface Window {
    Razorpay: any;
  }
}

export default function RenewalPayment() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [renewalData, setRenewalData] = useState<RenewalData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchEnrollmentData = async () => {
      try {
        setFetching(true);
        setError(null);

        // Get parameters from URL
        const enrollmentId = searchParams.get('enrollmentId');
        const courseId = searchParams.get('courseId');
        const pricingPlanId = searchParams.get('pricingPlanId') || ''; // Optional
        const studentId = searchParams.get('studentId');

        if (!enrollmentId || !courseId || !studentId) {
          setError('Invalid renewal link. Missing required parameters.');
          setFetching(false);
          return;
        }

        // Check if user is authenticated
        if (!user) {
          toast.error('Please login to renew your course.');
          navigate('/auth/login');
          return;
        }

        // Get access token from user or localStorage
        const storedUser = localStorage.getItem('user');
        let accessToken = user?.accessToken;
        
        if (!accessToken && storedUser) {
          try {
            const userData = JSON.parse(storedUser);
            accessToken = userData.accessToken;
          } catch (error) {
            console.error('Error parsing stored user data:', error);
          }
        }

        // Fetch enrollment details to get course title and amount
        try {
          const enrollmentUrl = `${API_BASE_URL}${API_ENDPOINTS.enrollment.getById.replace(':id', enrollmentId)}`;
          console.log('Fetching enrollment from:', enrollmentUrl);
          console.log('With access token:', accessToken ? 'Present' : 'Missing');
          
          const enrollmentResponse = await fetch(
            enrollmentUrl,
            {
              method: 'GET',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/json',
                ...(accessToken && { 'Authorization': `Bearer ${accessToken}` }),
              },
            }
          );

          console.log('Enrollment response status:', enrollmentResponse.status);
          const result = await enrollmentResponse.json().catch((e) => {
            console.error('Error parsing JSON:', e);
            return null;
          });
          console.log('Enrollment response data:', result);

          if (enrollmentResponse.ok) {
            // Check different response structures
            const enrollment = result.data || result;
            
            if (!enrollment) {
              setError(result.message || 'Enrollment data not found');
              return;
            }

            const course = enrollment.course_id;
            const pricingPlan = enrollment.pricing_plan_id;

            // Get amount from pricing plan or course pricing
            let amount = 0;
            if (pricingPlan && pricingPlan.price) {
              amount = pricingPlan.price;
            } else if (course?.price && Array.isArray(course.price) && course.price.length > 0) {
              // Use the first pricing option from course
              amount = course.price[0]?.amount || course.price[0]?.price || 0;
            } else if (course?.price && typeof course.price === 'number') {
              amount = course.price;
            }

            console.log('Calculated amount:', amount);
            console.log('Pricing plan:', pricingPlan);
            console.log('Course:', course);

            setRenewalData({
              enrollmentId,
              courseId,
              pricingPlanId: pricingPlanId || undefined,
              studentId,
              courseTitle: course?.title || 'Course Renewal',
              amount: amount
            });
          } else {
            // Handle error response
            const errorMessage = result?.message || result?.error || `Failed to fetch enrollment (Status: ${enrollmentResponse.status})`;
            console.error('Enrollment fetch error:', errorMessage, result);
            setError(errorMessage);
          }
        } catch (err: any) {
          // If enrollment fetch fails, show detailed error
          console.error('Could not fetch enrollment details:', err);
          setError(err.message || 'Failed to load enrollment details. Please check your connection and try again.');
        }
      } catch (err: any) {
        console.error('Error fetching renewal data:', err);
        setError(err.message || 'Failed to load renewal data. Please try again.');
      } finally {
        setFetching(false);
      }
    };

    if (user) {
      fetchEnrollmentData();
    } else {
      setFetching(false);
    }
  }, [searchParams, user, navigate]);

  const handlePayment = async () => {
    if (!renewalData || !user) {
      toast.error('Renewal data or user information not available');
      return;
    }

    try {
      setLoading(true);

      // Load Razorpay SDK
      const scriptLoaded = await loadScript('https://checkout.razorpay.com/v1/checkout.js');
      if (!scriptLoaded) {
        throw new Error('Failed to load payment gateway. Please check your internet connection and try again.');
      }

      // Get access token
      const storedUser = localStorage.getItem('user');
      let accessToken = user?.accessToken;
      
      if (!accessToken && storedUser) {
        try {
          const userData = JSON.parse(storedUser);
          accessToken = userData.accessToken;
        } catch (error) {
          console.error('Error parsing stored user data:', error);
        }
      }

      // Create order through backend
      const orderResponse = await fetch(`${API_BASE_URL}${API_ENDPOINTS.payments.createOrder}`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken && { 'Authorization': `Bearer ${accessToken}` }),
        },
        body: JSON.stringify({
          enrollment_id: renewalData.enrollmentId, // This will be included in notes
          student_id: renewalData.studentId,
          pricing_plan_id: renewalData.pricingPlanId || undefined,
          course_id: renewalData.courseId,
          amount: renewalData.amount || 0,
        }),
      });

      if (!orderResponse.ok) {
        const errorData = await orderResponse.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to create payment order');
      }

      const orderResponseData = await orderResponse.json();
      console.log('Order response:', orderResponseData);
      
      // Extract data from response (response structure: { status, message, data })
      const orderData = orderResponseData.data || orderResponseData;
      
      if (!orderData || !orderData.keyId) {
        console.error('Invalid order response:', orderResponseData);
        throw new Error('Invalid payment order response. Missing keyId.');
      }

      // Configure Razorpay options
      const options = {
        key: orderData.keyId,
        order_id: orderData.orderId,
        amount: orderData.amount, // in paise
        currency: orderData.currency || 'INR',
        name: 'EdMingle LMS',
        description: `Renewal for ${renewalData.courseTitle || 'Course'}`,
        image: '/favicon.ico',
        handler: async function (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) {
          try {
            // Get access token for verification
            const storedUser = localStorage.getItem('user');
            let accessToken = null;
            
            if (storedUser) {
              try {
                const userData = JSON.parse(storedUser);
                accessToken = userData.accessToken;
              } catch (error) {
                console.error('Error parsing stored user data:', error);
              }
            }

            // Verify payment on backend
            const verifyResponse = await fetch(`${API_BASE_URL}${API_ENDPOINTS.payments.verifyPayment}`, {
              method: 'POST',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/json',
                ...(accessToken && { 'Authorization': `Bearer ${accessToken}` }),
              },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                paymentDbId: orderData.paymentDbId,
                userId: user?.userId || user?.id,
              }),
            });

            if (!verifyResponse.ok) {
              const errorData = await verifyResponse.json().catch(() => ({}));
              throw new Error(errorData.message || 'Payment verification failed');
            }

            const verifyResponseData = await verifyResponse.json();
            console.log('Payment verification response:', verifyResponseData);
            
            // Extract data from response (response structure: { status, message, data: [...] })
            // The data is wrapped in an array by the controller
            let verifyData = null;
            if (Array.isArray(verifyResponseData.data) && verifyResponseData.data.length > 0) {
              verifyData = verifyResponseData.data[0];
            } else if (verifyResponseData.data && !Array.isArray(verifyResponseData.data)) {
              verifyData = verifyResponseData.data;
            } else {
              verifyData = verifyResponseData;
            }
            
            console.log('Extracted verify data:', verifyData);
            
            // Get payment ID from various possible locations
            const paymentId = verifyData?.paymentId || verifyData?.razorpay_payment_id || verifyResponseData?.paymentId;
            
            if (paymentId || verifyData?.verified) {
              toast.success('Payment successful! Your enrollment has been renewed.');
              setTimeout(() => {
                // Use paymentId if available, otherwise use a generic success page
                if (paymentId) {
                  navigate(`/payment/success/${paymentId}`);
                } else {
                  navigate('/student/courses');
                }
              }, 1500);
            } else {
              // Even if paymentId is not found, if verification is successful, redirect
              if (verifyData?.verified === true) {
                toast.success('Payment successful! Your enrollment has been renewed.');
                setTimeout(() => {
                  navigate('/student/courses');
                }, 1500);
              } else {
                throw new Error('Payment verification completed but payment ID not found');
              }
            }
          } catch (error: any) {
            console.error('Payment verification error:', error);
            toast.error(error.message || 'Payment verification failed');
          }
        },
        prefill: {
          name: user?.user_metadata?.first_name + ' ' + user?.user_metadata?.last_name || '',
          email: user?.email || '',
          contact: user?.user_metadata?.phone || '',
        },
        notes: {
          enrollment_id: renewalData.enrollmentId,
          course_id: renewalData.courseId,
          pricing_plan_id: renewalData.pricingPlanId || '',
          student_id: renewalData.studentId,
          renew: 'true'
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
      toast.error(error.message || 'Payment failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (fetching) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin mx-auto text-edmingle-primary mb-4" />
          <p className="text-gray-600">Loading renewal details...</p>
        </div>
      </div>
    );
  }

  if (error || !renewalData) {
    return (
      <div className="min-h-screen bg-gray-50 py-12 px-4">
        <div className="max-w-2xl mx-auto">
          <Card className="shadow-lg">
            <CardHeader>
              <CardTitle className="text-red-600">Error</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-gray-700 mb-4">{error || 'Invalid renewal link'}</p>
              <Button onClick={() => navigate('/student/courses')} variant="outline">
                Go to My Courses
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800 mb-2">Renew Your Enrollment</h1>
          <p className="text-gray-600">Complete your payment to renew access to the course</p>
        </div>

        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5" />
              Renewal Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="border-b pb-4">
              <h3 className="font-semibold text-lg">{renewalData.courseTitle || 'Course Renewal'}</h3>
              <p className="text-sm text-gray-600 mt-1">Renewing your enrollment</p>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-gray-600">Subtotal</span>
                <span className="font-medium">₹{renewalData.amount || 0}</span>
              </div>
              <div className="flex justify-between items-center text-lg font-bold">
                <span>Total</span>
                <span className="text-edmingle-primary">₹{renewalData.amount || 0}</span>
              </div>
            </div>

            <div className="pt-4">
              <Button
                onClick={handlePayment}
                disabled={loading || !renewalData.amount || renewalData.amount === 0}
                className="w-full bg-edmingle-primary hover:bg-edmingle-dark"
                size="lg"
              >
                {loading ? (
                  <>Processing...</>
                ) : (
                  <>
                    <CreditCard className="w-5 h-5 mr-2" />
                    Pay ₹{renewalData.amount || 0}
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
            onClick={() => navigate('/student/courses')}
            className="text-gray-600"
          >
            ← Back to My Courses
          </Button>
        </div>
      </div>
    </div>
  );
}

