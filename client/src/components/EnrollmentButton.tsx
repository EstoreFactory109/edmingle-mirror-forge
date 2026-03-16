
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { ShoppingCart, Loader2 } from 'lucide-react';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';

interface EnrollmentButtonProps {
  courseId: string;
  courseTitle: string;
  price?: number;
  isEnrolled?: boolean;
  className?: string;
}

const EnrollmentButton: React.FC<EnrollmentButtonProps> = ({
  courseId,
  courseTitle,
  price = 0,
  isEnrolled = false,
  className = ''
}) => {
  const [isEnrolling, setIsEnrolling] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  const handleEnroll = async () => {
    if (!user) {
      toast.error('Please log in to enroll in courses');
      navigate('/auth/login');
      return;
    }

    if (isEnrolled) {
      navigate(`/student/courses/${courseId}`);
      return;
    }

    try {
      setIsEnrolling(true);
      
      // Get batch information for the course
      const { data: batches, error: batchError } = await supabase
        .from('batches')
        .select('id, title')
        .eq('course_id', courseId)
        .limit(1);

      if (batchError || !batches || batches.length === 0) {
        throw new Error('No available batches for this course');
      }

      // Get active pricing plan for the course
      const { data: pricingPlans, error: pricingError } = await supabase
        .from('pricing_plans')
        .select('id, name, price')
        .eq('course_id', courseId)
        .eq('is_active', true)
        .limit(1);

      if (pricingError || !pricingPlans || pricingPlans.length === 0) {
        throw new Error('No active pricing plan found for this course');
      }

      const batch = batches[0];
      const pricingPlan = pricingPlans[0];

      if (price > 0) {
        // For paid courses, create enrollment and navigate to checkout
        const { data: enrollment, error: enrollmentError } = await supabase
          .from('enrollments')
          .insert({
            student_id: user.id,
            batch_id: batch.id,
            pricing_plan_id: pricingPlan.id,
            status: 'pending',
            payment_status: 'pending'
          })
          .select()
          .single();

        if (enrollmentError) {
          // Check if already enrolled
          if (enrollmentError.code === '23505') {
            toast.info('You are already enrolled in this course');
            navigate('/student/courses');
            return;
          }
          throw enrollmentError;
        }

        // Navigate to checkout with enrollment data
        navigate('/checkout', {
          state: {
            enrollmentId: enrollment.id,
            studentId: user.id,
            courseTitle: courseTitle,
            batchTitle: batch.title,
            amount: pricingPlan.price || price,
            pricingPlanId: pricingPlan.id
          }
        });
      } else {
        // For free courses, create enrollment using backend API
        const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.enrollment.create}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
          },
          credentials: 'include',
          body: JSON.stringify({
            courseId: courseId,
            pricingPlanId: pricingPlan.id
          })
        });

        if (!response.ok) {
          const errorData = await response.json();
          if (response.status === 409) {
            toast.info('You are already enrolled in this course');
            navigate('/student/courses');
            return;
          }
          throw new Error(errorData.message || 'Failed to enroll in course');
        }

        const result = await response.json();
        console.log('Enrollment created successfully:', result);
        
        toast.success(`Successfully enrolled in ${courseTitle}!`);
        navigate('/student/courses');
      }
    } catch (error) {
      console.error('Enrollment error:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to enroll in course');
    } finally {
      setIsEnrolling(false);
    }
  };

  if (isEnrolled) {
    return (
      <Button
        onClick={handleEnroll}
        className={`bg-green-600 hover:bg-green-700 text-white ${className}`}
        disabled={isEnrolling}
      >
        {isEnrolling ? (
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
        ) : null}
        Access Course
      </Button>
    );
  }

  return (
    <Button
      onClick={handleEnroll}
      className={`bg-edmingle-primary hover:bg-edmingle-primary/90 text-white ${className}`}
      disabled={isEnrolling}
    >
      {isEnrolling ? (
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
      ) : (
        <ShoppingCart className="h-4 w-4 mr-2" />
      )}
      {price > 0 ? `Enroll Now - $${price}` : 'Enroll Now - Free'}
    </Button>
  );
};

export default EnrollmentButton;
