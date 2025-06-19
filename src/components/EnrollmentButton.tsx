
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { EnrollmentService } from '@/services/EnrollmentService';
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
      
      if (price > 0) {
        // For paid courses, redirect to payment
        const result = await EnrollmentService.createEnrollment({
          courseId,
          userId: user.id,
          amount: price
        });

        if (result.success && result.paymentUrl) {
          window.location.href = result.paymentUrl;
        } else {
          throw new Error(result.error || 'Failed to create enrollment');
        }
      } else {
        // For free courses, enroll directly
        const result = await EnrollmentService.enrollInFreeCourse(courseId, user.id);
        
        if (result.success) {
          toast.success(`Successfully enrolled in ${courseTitle}!`);
          navigate('/student/courses');
        } else {
          throw new Error(result.error || 'Failed to enroll in course');
        }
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
      className={`bg-pregnancy101-primary hover:bg-pregnancy101-primary/90 text-white ${className}`}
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
