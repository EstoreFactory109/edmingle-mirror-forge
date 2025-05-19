
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { PaymentService } from '@/services/PaymentService';

interface CourseCardProps {
  id: string;
  title: string;
  instructor: string;
  description: string;
  image: string;
  rating: number;
  students: number;
  price: number;
  originalPrice?: number;
  level: string;
  duration: string;
}

const CourseCard = ({ 
  id,
  title,
  instructor,
  description,
  image,
  rating,
  students,
  price,
  originalPrice,
  level,
  duration
}: CourseCardProps) => {
  // Using a try/catch approach similar to the Navbar component
  let user, userRole;
  try {
    const auth = useAuth();
    user = auth.user;
    userRole = auth.userRole;
  } catch (error) {
    console.error("Error accessing auth context in CourseCard:", error);
    user = null;
    userRole = null;
  }
  
  const navigate = useNavigate();
  const [enrolling, setEnrolling] = useState(false);
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  
  const handleEnrollment = async () => {
    try {
      setEnrolling(true);
      
      // Check if user is logged in
      if (!user) {
        toast.error("Please login to enroll in this course");
        navigate('/auth/login');
        setEnrolling(false);
        return;
      }
      
      // First, check if pricing plans exist for this course
      const { data: pricingData, error: pricingError } = await supabase
        .from('pricing_plans')
        .select('id, price, is_active, currency')
        .eq('course_id', id)
        .eq('is_active', true)
        .maybeSingle();
        
      if (pricingError) {
        console.error("Error fetching pricing plan:", pricingError);
        toast.error("Could not retrieve course pricing information. Please try again.");
        setEnrolling(false);
        return;
      }
      
      let pricingPlanId = pricingData?.id;
      let coursePrice = pricingData?.price || 0;
      let currency = pricingData?.currency || 'INR';
      
      if (!pricingPlanId) {
        console.error("No active pricing plan found for course:", id);
        toast.error("This course is not currently available for enrollment (missing pricing information). Please contact support.");
        setEnrolling(false);
        return;
      }
      
      // Next, get latest batch for the course
      const { data: batchData, error: batchError } = await supabase
        .from('batches')
        .select('id')
        .eq('course_id', id)
        // Add a filter for batches that are not full or have a start date in the future if applicable
        .order('start_date', { ascending: false })
        .limit(1)
        .maybeSingle();
        
      if (batchError) {
        console.error("Error fetching batch:", batchError);
        toast.error("Could not retrieve batch information. Please try again.");
        setEnrolling(false);
        return;
      }
      
      let batchId = batchData?.id;
      
      if (!batchId) {
        console.error("No active batch found for course:", id);
        toast.error("This course is not currently available for enrollment (no active batches found). Please contact support.");
        setEnrolling(false);
        return;
      }
      
      // Check if user is already enrolled
      const { data: existingEnrollment, error: enrollmentCheckError } = await supabase
        .from('enrollments')
        .select('id, payment_status')
        .eq('student_id', user.id)
        .eq('batch_id', batchId)
        .maybeSingle();
        
      if (enrollmentCheckError) {
        console.error("Error checking enrollment:", enrollmentCheckError);
        toast.error("Could not verify your enrollment status. Please try again.");
        setEnrolling(false);
        return;
      }
      
      if (existingEnrollment) {
        if (existingEnrollment.payment_status === 'paid') {
          toast.info("You are already enrolled in this course");
          navigate('/student/courses');
        } else {
          toast.info("You have a pending enrollment. Redirecting to complete payment.");
          navigate('/student/subscriptions');
        }
        setEnrolling(false);
        return;
      }
      
      // Create enrollment with pending payment status
      const { data: enrollment, error: enrollmentError } = await supabase
        .from('enrollments')
        .insert([
          { 
            student_id: user.id, 
            batch_id: batchId,
            pricing_plan_id: pricingPlanId,
            status: coursePrice > 0 ? 'pending' : 'active', // Only active immediately if free
            payment_status: coursePrice > 0 ? 'pending' : 'paid' // Mark as paid if free
          }
        ])
        .select()
        .single();
        
      if (enrollmentError) {
        console.error("Enrollment error:", enrollmentError);
        toast.error("Failed to enroll in the course. Please try again later.");
        setEnrolling(false);
        return;
      }
      
      // Get user details for payment
      const { data: userData, error: userError } = await supabase
        .from('profiles')
        .select('first_name, last_name, email, contact_number')
        .eq('id', user.id)
        .single();
        
      if (userError) {
        console.error("Error fetching user data:", userError);
        // Continue with limited data
      }
      
      // If course has a price, process payment
      if (coursePrice > 0) {
        // Check if Razorpay is configured and active
        const razorpayConfig = await PaymentService.getRazorpayConfig();
        // In src/components/CourseCard.tsx, modify around line 181 (in handleEnrollment function)
// Replace the existing payment processing block with:

        if (coursePrice > 0) {
          // Check if Razorpay is configured and active
          const razorpayConfig = await PaymentService.getRazorpayConfig();
          
          if (!razorpayConfig || !razorpayConfig.active) {
            toast.error("Payment processing is not currently available. Please try again later or contact support.");
            setEnrolling(false);
            return;
          }
          
          setPaymentProcessing(true);
          
          try {
            // Process payment
            const paymentResult = await PaymentService.processPayment({
              enrollmentId: enrollment.id,
              amount: coursePrice,
              currency: currency,
              courseName: title,
              courseId: id,
              name: userData ? `${userData.first_name} ${userData.last_name}` : "Student",
              email: userData?.email || user.email || "",
              contactNumber: userData?.contact_number,
              pricingPlanId: pricingPlanId
            });
            
            if (paymentResult) {
              toast.success("Payment successful! You've been enrolled in the course.");
              navigate('/student/courses');
            } else {
              toast.error("Payment was not completed. Your enrollment is pending payment.");
              navigate('/student/subscriptions');
            }
          } catch (error) {
            console.error("Payment processing error:", error);
            toast.error("An error occurred during payment processing. Please try again later.");
          } finally {
            setPaymentProcessing(false);
          }
        } else {
          // Free course - no payment needed
          toast.success("You've been successfully enrolled in the course!");
          navigate('/student/courses');
        }
        if (!razorpayConfig || !razorpayConfig.active) {
          toast.error("Payment processing is not currently available. Please try again later or contact support.");
          setEnrolling(false);
          return;
        }
        
        setPaymentProcessing(true);
        
        // Process payment
        const paymentResult = await PaymentService.processPayment({
          enrollmentId: enrollment.id,
          amount: coursePrice,
          currency: currency,
          courseName: title,
          courseId: id,
          name: userData ? `${userData.first_name} ${userData.last_name}` : "Student",
          email: userData?.email || user.email || "",
          contactNumber: userData?.contact_number,
          pricingPlanId: pricingPlanId
        });
        
        setPaymentProcessing(false);
        
        if (paymentResult) {
          toast.success("Payment successful! You've been enrolled in the course.");
          navigate('/student/courses');
        } else {
          toast.error("Payment was not completed. Your enrollment is pending payment.");
          navigate('/student/subscriptions');
        }
      } else {
        // Free course - no payment needed
        toast.success("You've been successfully enrolled in the course!");
        navigate('/student/courses');
      }
      
    } catch (error) {
      console.error("Enrollment error:", error);
      toast.error("An unexpected error occurred during enrollment. Please try again.");
    } finally {
      setEnrolling(false);
      setPaymentProcessing(false);
    }
  };

  const handleViewCourse = () => {
    navigate(`/course/${id}`);
  };
  
  return (
    <div className="card flex flex-col h-full bg-white shadow-md rounded-lg overflow-hidden">
      <div className="relative cursor-pointer" onClick={handleViewCourse}>
        <img 
          src={image} 
          alt={title} 
          className="w-full h-48 object-cover"
        />
        <div className="absolute top-2 right-2 bg-edmingle-primary text-white text-sm font-medium py-1 px-2 rounded">
          {level}
        </div>
      </div>
      
      <div className="p-6 flex flex-col flex-grow">
        <h3 className="text-xl font-semibold mb-2 cursor-pointer hover:text-edmingle-primary" onClick={handleViewCourse}>{title}</h3>
        <p className="text-sm text-gray-500 mb-2">By {instructor}</p>
        <p className="text-gray-600 mb-4 flex-grow line-clamp-2">{description}</p>
        
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center">
            <div className="flex">
              {[...Array(Math.floor(rating))].map((_, i) => (
                <span key={i} className="text-yellow-400">★</span>
              ))}
              {rating % 1 > 0 && <span className="text-yellow-400">½</span>}
              {[...Array(5 - Math.ceil(rating))].map((_, i) => (
                <span key={i} className="text-gray-300">★</span>
              ))}
            </div>
            <span className="ml-2 text-sm text-gray-600">({students} students)</span>
          </div>
          <span className="text-sm text-gray-600">{duration}</span>
        </div>
        
        <div className="flex items-center justify-between mt-auto">
          <div className="flex items-center">
            {originalPrice && (
              <span className="text-gray-400 line-through mr-2">₹{originalPrice}</span>
            )}
            <span className="text-lg font-bold">₹{price}</span>
          </div>
          <div className="flex gap-2">
            <Button 
              onClick={handleViewCourse}
              className="bg-gray-100 hover:bg-gray-200 text-gray-800"
            >
              View
            </Button>
            <Button 
              onClick={handleEnrollment} 
              disabled={enrolling || paymentProcessing}
              className="bg-edmingle-primary hover:bg-edmingle-dark text-white"
            >
              {paymentProcessing ? 'Processing...' : enrolling ? 'Enrolling...' : 'Enroll Now'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CourseCard;
