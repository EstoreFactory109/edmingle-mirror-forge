
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '@/components/student/EmptyState';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PaymentService, PaymentDetails } from '@/services/PaymentService';
import { toast } from 'sonner';
import { AlertCircle } from 'lucide-react';

interface EnrollmentData {
  id: string;
  course: {
    id: string;
    title: string;
    image_url: string;
  };
  batch: {
    id: string;
    title: string;
    start_date: string | null;
    end_date: string | null;
  };
  pricing_plan: {
    id: string;
    name: string;
    price: number;
    currency?: string;
  };
  status: string;
  payment_status: string;
  created_at: string;
}

const Subscriptions = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [enrollments, setEnrollments] = useState<EnrollmentData[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingPayment, setProcessingPayment] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      fetchEnrollments();
    } else {
      setLoading(false);
    }
  }, [user]);

  const fetchEnrollments = async () => {
    try {
      const { data, error } = await supabase
        .from('enrollments')
        .select(`
          id,
          status,
          payment_status,
          created_at,
          courses:batches(
            id,
            title:courses(id, title), 
            image_url:courses(image_url)
          ),
          batch:batches(id, title, start_date, end_date),
          pricing_plan:pricing_plans(id, name, price, currency)
        `)
        .eq('student_id', user.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching enrollments:', error);
        toast.error('Could not load your subscriptions. Please try again.');
      } else {
        // Format the data
        const formattedEnrollments = data.map(item => {
          const courseId = item.courses?.title?.id || '';
          const courseTitle = item.courses?.title?.title || 'Untitled Course';
          const courseImage = item.courses?.image_url?.image_url || '/placeholder.svg';

          return {
            id: item.id,
            course: {
              id: courseId,
              title: courseTitle,
              image_url: courseImage,
            },
            batch: {
              id: item.batch?.id || '',
              title: item.batch?.title || 'No Batch', 
              start_date: item.batch?.start_date || null, 
              end_date: item.batch?.end_date || null
            },
            pricing_plan: {
              id: item.pricing_plan?.id || '',
              name: item.pricing_plan?.name || 'Standard Plan', 
              price: item.pricing_plan?.price || 0,
              currency: item.pricing_plan?.currency || 'INR'
            },
            status: item.status,
            payment_status: item.payment_status,
            created_at: item.created_at,
          };
        });

        setEnrollments(formattedEnrollments);
      }
    } catch (error) {
      console.error('Error fetching enrollments:', error);
      toast.error('An error occurred while loading your subscriptions.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompletePayment = async (enrollment: EnrollmentData) => {
    if (!user || !user.email) {
      toast.error("User information not available");
      return;
    }

    try {
      setProcessingPayment(enrollment.id);

      // Check Razorpay configuration
      const razorpayConfig = await PaymentService.getRazorpayConfig();
      if (!razorpayConfig || !razorpayConfig.active) {
        toast.error("Payment processing is not available. Please try again later or contact support.");
        return;
      }
      
      // Get user profile details
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('first_name, last_name, contact_number')
        .eq('id', user.id)
        .single();
        
      if (profileError) {
        console.error("Error fetching user profile:", profileError);
        // Continue with limited data
      }

      const paymentDetails: PaymentDetails = {
        enrollmentId: enrollment.id,
        amount: enrollment.pricing_plan.price,
        currency: enrollment.pricing_plan.currency || 'INR',
        courseName: enrollment.course.title,
        courseId: enrollment.course.id,
        name: profileData ? `${profileData.first_name} ${profileData.last_name}` : user.email,
        email: user.email,
        contactNumber: profileData?.contact_number || '',
        pricingPlanId: enrollment.pricing_plan.id,
        batchId: enrollment.batch.id,
        userId: user.id
      };

      const success = await PaymentService.processPayment(paymentDetails);
      if (success) {
        toast.success("Payment completed successfully!");
        fetchEnrollments();
      } else {
        toast.error("Payment was not completed");
      }
    } catch (error) {
      console.error('Error processing payment:', error);
      toast.error("An error occurred while processing payment");
    } finally {
      setProcessingPayment(null);
    }
  };

  const handleViewCourse = (courseId: string) => {
    navigate(`/course/${courseId}`);
  };

  if (loading) {
    return <div className="container p-6 max-w-6xl">Loading...</div>;
  }

  if (!enrollments.length) {
    return (
      <div className="container p-6 max-w-6xl">
        <h1 className="text-2xl font-bold mb-6 text-gray-800">Subscriptions</h1>
        <EmptyState 
          image="/lovable-uploads/53f8a9f6-9c22-4215-9f4d-ad6105a9e614.png"
          title="No Active Subscriptions"
          message="You don't have any active subscriptions at the moment."
        />
      </div>
    );
  }

  return (
    <div className="container p-6 max-w-6xl">
      <h1 className="text-2xl font-bold mb-6 text-gray-800">Subscriptions</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {enrollments.map((enrollment) => (
          <Card key={enrollment.id} className="overflow-hidden">
            <div className="h-40 overflow-hidden">
              <img 
                src={enrollment.course.image_url} 
                alt={enrollment.course.title} 
                className="w-full h-full object-cover"
              />
            </div>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">{enrollment.course.title}</CardTitle>
              <CardDescription>{enrollment.batch.title}</CardDescription>
            </CardHeader>
            <CardContent className="pb-3">
              <div className="flex justify-between text-sm text-gray-500 mb-1">
                <span>Status</span>
                <span className={
                  enrollment.status === 'active' 
                    ? 'text-green-600 font-medium' 
                    : 'text-gray-600'
                }>
                  {enrollment.status.charAt(0).toUpperCase() + enrollment.status.slice(1)}
                </span>
              </div>
              <div className="flex justify-between text-sm text-gray-500 mb-1">
                <span>Payment</span>
                <span className={
                  enrollment.payment_status === 'paid' 
                    ? 'text-green-600 font-medium'
                    : enrollment.payment_status === 'pending' 
                      ? 'text-orange-600 font-medium'
                      : 'text-red-600 font-medium'
                }>
                  {enrollment.payment_status.charAt(0).toUpperCase() + enrollment.payment_status.slice(1)}
                </span>
              </div>
              <div className="flex justify-between text-sm text-gray-500 mb-1">
                <span>Plan</span>
                <span className="font-medium">
                  {enrollment.pricing_plan.name} ({enrollment.pricing_plan.currency || '₹'}{enrollment.pricing_plan.price})
                </span>
              </div>
              {enrollment.batch.start_date && enrollment.batch.end_date && (
                <div className="flex justify-between text-sm text-gray-500">
                  <span>Validity</span>
                  <span>
                    {new Date(enrollment.batch.start_date).toLocaleDateString()} - {new Date(enrollment.batch.end_date).toLocaleDateString()}
                  </span>
                </div>
              )}
              
              {enrollment.payment_status === 'pending' && (
                <div className="mt-3 p-2 bg-yellow-50 border border-yellow-200 rounded-md flex items-start">
                  <AlertCircle className="text-yellow-500 mr-2 shrink-0 h-4 w-4 mt-0.5" />
                  <p className="text-xs text-yellow-700">
                    Payment required to access course content. Please complete your payment below.
                  </p>
                </div>
              )}
            </CardContent>
            <CardFooter className="pt-0">
              {enrollment.payment_status === 'pending' && (
                <Button 
                  className="w-full bg-pregnancy101-primary hover:bg-pregnancy101-dark"
                  onClick={() => handleCompletePayment(enrollment)}
                  disabled={processingPayment === enrollment.id}
                >
                  {processingPayment === enrollment.id ? 'Processing...' : 'Complete Payment'}
                </Button>
              )}
              {enrollment.payment_status === 'paid' && (
                <Button 
                  className="w-full" 
                  variant="outline"
                  onClick={() => handleViewCourse(enrollment.course.id)}
                >
                  View Course
                </Button>
              )}
            </CardFooter>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default Subscriptions;
