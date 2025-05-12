
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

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
  
  const handleEnrollment = async () => {
    try {
      setEnrolling(true);
      
      // First, check if pricing plans exist for this course
      const { data: pricingData, error: pricingError } = await supabase
        .from('pricing_plans')
        .select('id')
        .eq('course_id', id)
        .eq('is_active', true)
        .maybeSingle();
        
      if (pricingError) {
        console.error("Error fetching pricing plan:", pricingError);
        toast.error("Could not retrieve course pricing information");
        return;
      }
      
      // If no pricing plan exists, create a default one
      let pricingPlanId = pricingData?.id;
      
      if (!pricingPlanId) {
        const { data: newPricingPlan, error: newPricingError } = await supabase
          .from('pricing_plans')
          .insert([
            { 
              course_id: id,
              name: 'Standard Plan',
              price: price,
              is_active: true
            }
          ])
          .select('id')
          .single();
          
        if (newPricingError) {
          console.error("Error creating pricing plan:", newPricingError);
          toast.error("Could not create course pricing information");
          return;
        }
        
        pricingPlanId = newPricingPlan.id;
      }
      
      // Next, get latest batch for the course
      const { data: batchData, error: batchError } = await supabase
        .from('batches')
        .select('id')
        .eq('course_id', id)
        .order('start_date', { ascending: false })
        .limit(1)
        .maybeSingle();
        
      if (batchError) {
        console.error("Error fetching batch:", batchError);
        toast.error("Could not retrieve batch information");
        return;
      }
      
      // If no batch exists, create a default one
      let batchId = batchData?.id;
      
      if (!batchId) {
        // Create a new batch with all required fields
        const startDate = new Date().toISOString().split('T')[0]; // Today
        const endDate = new Date();
        endDate.setMonth(endDate.getMonth() + 3); // Default 3 months duration
        
        const { data: newBatch, error: newBatchError } = await supabase
          .from('batches')
          .insert([
            { 
              course_id: id,
              title: `${title} - Default Batch`,
              start_date: startDate,
              end_date: endDate.toISOString().split('T')[0],
              max_students: 100 // Default value
            }
          ])
          .select('id')
          .single();
          
        if (newBatchError) {
          console.error("Error creating batch:", newBatchError);
          toast.error("Could not create batch information");
          return;
        }
        
        batchId = newBatch.id;
      }
      
      // Check if user is logged in
      if (!user) {
        toast.error("Please login to enroll in this course");
        navigate('/auth/login');
        return;
      }
      
      // Check if user is already enrolled
      const { data: existingEnrollment, error: enrollmentCheckError } = await supabase
        .from('enrollments')
        .select('id')
        .eq('student_id', user.id)
        .eq('batch_id', batchId)
        .maybeSingle();
        
      if (enrollmentCheckError) {
        console.error("Error checking enrollment:", enrollmentCheckError);
        toast.error("Could not verify your enrollment status");
        return;
      }
      
      if (existingEnrollment) {
        toast.info("You are already enrolled in this course");
        navigate('/student/courses');
        return;
      }
      
      // Create enrollment
      const { data: enrollment, error: enrollmentError } = await supabase
        .from('enrollments')
        .insert([
          { 
            student_id: user.id, 
            batch_id: batchId,
            pricing_plan_id: pricingPlanId,
            status: 'active',
            payment_status: 'pending'
          }
        ])
        .select()
        .single();
        
      if (enrollmentError) {
        console.error("Enrollment error:", enrollmentError);
        toast.error("Failed to enroll in the course. Please try again later.");
        return;
      }
      
      toast.success("You've been successfully enrolled in the course!");
      navigate('/student/courses');
      
    } catch (error) {
      console.error("Enrollment error:", error);
      toast.error("An error occurred during enrollment");
    } finally {
      setEnrolling(false);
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
              <span className="text-gray-400 line-through mr-2">${originalPrice}</span>
            )}
            <span className="text-lg font-bold">${price}</span>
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
              disabled={enrolling}
              className="bg-edmingle-primary hover:bg-edmingle-dark text-white"
            >
              {enrolling ? 'Enrolling...' : 'Enroll Now'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CourseCard;
