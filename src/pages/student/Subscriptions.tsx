
import React, { useState, useEffect } from 'react';
import EmptyState from '@/components/student/EmptyState';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PaymentService, PaymentDetails } from '@/services/PaymentService';
import { toast } from 'sonner';

interface EnrollmentData {
  id: string;
  course: {
    title: string;
    image_url: string;
  };
  batch: {
    title: string;
    start_date: string | null;
    end_date: string | null;
  };
  pricing_plan: {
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
  const [enrollments, setEnrollments] = useState<EnrollmentData[]>([]);
  const [loading, setLoading] = useState(true);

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
          courses:batches(title:courses(title), image_url:courses(image_url)),
          batch:batches(title, start_date, end_date),
          pricing_plan:pricing_plans(name, price, currency)
        `)
        .eq('student_id', user.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching enrollments:', error);
      } else {
        // Format the data
        const formattedEnrollments = data.map(item => {
          const courseTitle = item.courses?.title?.title || 'Untitled Course';
          const courseImage = item.courses?.image_url?.image_url || '/placeholder.svg';

          return {
            id: item.id,
            course: {
              title: courseTitle,
              image_url: courseImage,
            },
            batch: item.batch || { title: 'No Batch', start_date: null, end_date: null },
            pricing_plan: item.pricing_plan || { name: 'Standard Plan', price: 0, currency: 'INR' },
            status: item.status,
            payment_status: item.payment_status,
            created_at: item.created_at,
          };
        });

        setEnrollments(formattedEnrollments);
      }
    } catch (error) {
      console.error('Error fetching enrollments:', error);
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
      // Get course information from the batch
      const { data: batchData, error: batchError } = await supabase
        .from('batches')
        .select('courses(id, title)')
        .eq('id', enrollment.batch.title)
        .single();

      if (batchError) {
        console.error('Error fetching course details:', batchError);
        toast.error("Could not fetch course details");
        return;
      }

      const courseId = batchData?.courses?.id || '';
      const courseName = batchData?.courses?.title || enrollment.course.title;

      const paymentDetails: PaymentDetails = {
        enrollmentId: enrollment.id,
        amount: enrollment.pricing_plan.price,
        currency: enrollment.pricing_plan.currency || 'INR',
        courseName: courseName,
        courseId: courseId,
        name: user.user_metadata?.full_name || user.email,
        email: user.email,
        contactNumber: user.user_metadata?.phone || '',
        pricingPlanId: enrollment.pricing_plan.name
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
    }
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
                  {enrollment.pricing_plan.name} (₹{enrollment.pricing_plan.price})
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
            </CardContent>
            <CardFooter className="pt-0">
              {enrollment.payment_status === 'pending' && (
                <Button 
                  className="w-full bg-pregnancy101-primary hover:bg-pregnancy101-dark"
                  onClick={() => handleCompletePayment(enrollment)}
                >
                  Complete Payment
                </Button>
              )}
              {enrollment.payment_status === 'paid' && (
                <Button className="w-full" variant="outline">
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
