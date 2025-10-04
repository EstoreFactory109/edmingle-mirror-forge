
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { ShoppingCart, Loader2 } from 'lucide-react';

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
      
      // Get course details and batch information
      const { data: batches, error: batchError } = await supabase
        .from('batches')
        .select(`
          id,
          title,
          pricing_plans!inner(
            id,
            price,
            name
          )
        `)
        .eq('course_id', courseId)
        .eq('pricing_plans.is_active', true)
        .limit(1);

      if (batchError || !batches || batches.length === 0) {
        throw new Error('No available batches for this course');
      }

      const batch = batches[0];
      const pricingPlan = batch.pricing_plans[0];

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
        // For free courses, create enrollment directly
        const { error: enrollmentError } = await supabase
          .from('enrollments')
          .insert({
            student_id: user.id,
            batch_id: batch.id,
            pricing_plan_id: pricingPlan.id,
            status: 'active',
            payment_status: 'paid'
          });

        if (enrollmentError) {
          // Check if already enrolled
          if (enrollmentError.code === '23505') {
            toast.info('You are already enrolled in this course');
            navigate('/student/courses');
            return;
          }
          throw enrollmentError;
        }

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
