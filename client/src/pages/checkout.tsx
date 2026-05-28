import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { RootState } from '@/store/store';
import PayButton from '@/components/PayButton';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';

interface CheckoutData {
  amount: number;
  title: string;
  email: string;
  phone: string;
  courseId?: string;
  pricingPlanId?: string;
}

const CheckoutPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const user = useSelector((state: RootState) => state.user.user);
  const [checkoutData, setCheckoutData] = useState<CheckoutData | null>(null);
  const [enrollmentId, setEnrollmentId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [userPhone, setUserPhone] = useState<string>('');

  useEffect(() => {
    // Check if user is authenticated
    if (!user) {
      toast.error('Please login to continue with checkout');
      navigate('/auth/login');
      return;
    }

    // Set phone from store if available
    if (user.phone) {
      setUserPhone(user.phone);
    }

    // Generate enrollment ID (temporary ID for payment processing)
    const tempEnrollmentId = `ENROLL_${Date.now()}_${user.userId}`;
    setEnrollmentId(tempEnrollmentId);

    // Decrypt URL parameters
    try {
      const encryptedData = searchParams.get('data');
      if (!encryptedData) {
        throw new Error('No checkout data found');
      }

      // Decode base64 encrypted data
      const decodedData = atob(encryptedData);
      const parsedData = JSON.parse(decodedData) as CheckoutData;

      // Validate required fields
      if (!parsedData.amount || !parsedData.title || !parsedData.email) {
        throw new Error('Invalid checkout data');
      }

      setCheckoutData(parsedData);
      setIsLoading(false);
    } catch (error) {
      console.error('Error parsing checkout data:', error);
      toast.error('Invalid checkout data. Please try again.');
      navigate('/courses');
    }
  }, [user, searchParams, navigate]);

  // Fetch phone from profile if not available in store
  useEffect(() => {
    if (user && !user.phone) {
      const fetchPhone = async () => {
        try {
          const token = getAccessToken();
          const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.student.profile}`, {
            method: 'GET',
            headers: {
              'Content-Type': 'application/json',
              ...(token && { Authorization: `Bearer ${token}` }),
            },
            credentials: 'include',
          });
          if (response.ok) {
            const data = await response.json();
            const profile = data.data || data;
            if (profile?.phone) {
              setUserPhone(profile.phone);
            }
          }
        } catch (error) {
          console.error('Error fetching profile:', error);
        }
      };
      fetchPhone();
    }
  }, [user]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!checkoutData || !user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="text-2xl font-bold">Checkout</CardTitle>
            <CardDescription>Complete your enrollment</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Order Summary */}
            <div>
              <h3 className="text-lg font-semibold mb-4">Order Summary</h3>
              <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                <div className="flex justify-between">
                  <span className="text-gray-600">Course:</span>
                  <span className="font-medium">{checkoutData.title}</span>
                </div>
                <Separator />
                <div className="flex justify-between text-lg font-semibold">
                  <span>Total Amount:</span>
                  <span>₹{checkoutData.amount}</span>
                </div>
              </div>
            </div>

            {/* Student Information */}
            <div>
              <h3 className="text-lg font-semibold mb-4">Student Information</h3>
              <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-600">Name:</span>
                  <span className="font-medium">{user.first_name} {user.last_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Email:</span>
                  <span className="font-medium">{user.email}</span>
                </div>
                {userPhone && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Phone:</span>
                    <span className="font-medium">{userPhone}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Payment Button */}
            <div className="pt-4">
              <PayButton
                enrollmentId={enrollmentId}
                studentId={user.userId}
                userId={user.userId}
                amount={checkoutData.amount}
                title={checkoutData.title}
                userName={`${user.first_name} ${user.last_name}`}
                userEmail={user.email}
                userPhone={userPhone}
                courseId={checkoutData.courseId}
                pricingPlanId={checkoutData.pricingPlanId}
              />
            </div>

            {/* Terms and Conditions */}
            <div className="text-sm text-gray-500 pt-4">
              By proceeding with the payment, you agree to our Terms of Service and Privacy Policy.
            </div>
          </CardContent>
        </Card>

        {/* Back Button */}
        <div className="mt-6 text-center">
          <button
            onClick={() => {
              // Try to go back, fallback to courses if no history
              if (window.history.length > 1) {
                navigate(-1);
              } else {
                navigate('/courses');
              }
            }}
            className="text-primary hover:underline"
          >
            ← Back to course
          </button>
        </div>
      </div>
    </div>
  );
};

export default CheckoutPage;
