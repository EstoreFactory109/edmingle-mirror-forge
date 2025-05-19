import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { PaymentService } from '@/services/PaymentService';

interface Instructor {
  id: string;
  name: string;
  role: string;
  avatar?: string;
}

interface CourseLesson {
  id: string;
  title: string;
  isLocked: boolean;
}

interface CourseSection {
  id: string;
  title: string;
  lessons: CourseLesson[];
}

interface CourseData {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  category: string;
  level: string;
  progress: number;
  lastUpdated: string;
  enrollmentValidity: string;
  instructors: Instructor[];
  price: number;
  requirements: string[];
  sections: CourseSection[];
  tags: string[];
  isEnrolled: boolean;
  enrollmentId?: string;
  batchId?: string;
}

const CourseDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [course, setCourse] = useState<CourseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  
  useEffect(() => {
    if (id) {
      fetchCourseDetails();
    }
  }, [id, user]);
  
  const fetchCourseDetails = async () => {
    try {
      setLoading(true);
      
      // Fetch course details
      const { data: courseData, error: courseError } = await supabase
        .from('courses')
        .select(`
          id,
          title,
          description,
          image_url,
          duration_hours,
          created_at,
          updated_at
        `)
        .eq('id', id)
        .single();
        
      if (courseError) {
        console.error("Error fetching course:", courseError);
        toast.error("Could not load course details");
        navigate('/courses');
        return;
      }
      
      // Get categories for this course
      const { data: categoriesData } = await supabase
        .from('course_categories')
        .select(`
          categories:category_id (
            name
          )
        `)
        .eq('course_id', id);
        
      const categoryNames = categoriesData?.map(item => item.categories?.name) || ["Uncategorized"];
      
      // Get pricing info
      const { data: pricingData } = await supabase
        .from('pricing_plans')
        .select('price')
        .eq('course_id', id)
        .eq('is_active', true)
        .order('price', { ascending: true })
        .limit(1)
        .single();
        
      // Get latest batch
      const { data: batchData } = await supabase
        .from('batches')
        .select('id, title')
        .eq('course_id', id)
        .order('start_date', { ascending: false })
        .limit(1)
        .single();
        
      // For sections/lessons, we'll use curriculum data
      const { data: curriculumData } = await supabase
        .from('curriculum')
        .select('id, name')
        .eq('course_id', id);
        
      const formattedSections = curriculumData?.map(section => {
        // Generate mock lessons for each section (in a real app, this would come from a lessons table)
        const lessonCount = Math.floor(Math.random() * 5) + 2; // 2-7 lessons per section
        const lessons = Array.from({ length: lessonCount }, (_, i) => ({
          id: `${section.id}-lesson-${i}`,
          title: `Lesson ${i + 1}: ${i === 0 ? 'Introduction' : `Topic ${i}`}`,
          isLocked: i > 0 // First lesson is unlocked
        }));
        
        return {
          id: section.id,
          title: section.name,
          lessons
        };
      }) || [];
      
      // Check if user is enrolled
      let isEnrolled = false;
      let enrollmentId;
      
      if (user && batchData) {
        const { data: enrollmentData } = await supabase
          .from('enrollments')
          .select('id, status, payment_status')
          .eq('student_id', user.id)
          .eq('batch_id', batchData.id)
          .maybeSingle();
          
        isEnrolled = !!enrollmentData && enrollmentData.payment_status === 'paid';
        enrollmentId = enrollmentData?.id;
      }
      
      // Format requirements
      const requirements = [
        "Experience preferred: Students who prefer a structured, interactive program with real-time guidance"
      ];
      
      // Build the course data
      const formattedCourse: CourseData = {
        id: courseData.id,
        title: courseData.title,
        description: courseData.description,
        imageUrl: courseData.image_url || 'https://images.unsplash.com/photo-1498050108023-c5249f4df085',
        category: categoryNames[0],
        level: courseData.duration_hours > 30 ? "Advanced" : courseData.duration_hours > 15 ? "Intermediate" : "Beginner",
        progress: isEnrolled ? 0 : 0, // No progress if not enrolled
        lastUpdated: new Date(courseData.updated_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
        enrollmentValidity: "30 days",
        price: pricingData?.price || 0,
        instructors: [
          {
            id: "1",
            name: "Rita Singha",
            role: "Instructor",
            avatar: "https://randomuser.me/api/portraits/women/44.jpg"
          },
          {
            id: "2",
            name: "Admin",
            role: "Admin",
            avatar: "https://randomuser.me/api/portraits/men/32.jpg"
          }
        ],
        requirements,
        sections: formattedSections,
        tags: ["prenatal", "yoga", "wellness"],
        isEnrolled,
        enrollmentId,
        batchId: batchData?.id
      };
      
      setCourse(formattedCourse);
    } catch (error) {
      console.error("Error:", error);
      toast.error("An error occurred while loading course details");
    } finally {
      setLoading(false);
    }
  };
  
  const handleEnroll = async () => {
    if (!user) {
      toast.error("Please login to enroll in this course");
      navigate('/auth/login');
      return;
    }
    
    if (!course || !course.batchId) {
      toast.error("Missing course information");
      return;
    }
    
    try {
      setEnrolling(true);
      
      // First, get the active pricing plan for this course
      const { data: pricingData, error: pricingError } = await supabase
        .from('pricing_plans')
        .select('id, price, is_active')
        .eq('course_id', course.id)
        .eq('is_active', true)
        .single();
        
      if (pricingError) {
        console.error("Error fetching pricing plan:", pricingError);
        toast.error("Could not retrieve course pricing information");
        return;
      }
      
      // Create enrollment
      const { data: enrollment, error: enrollmentError } = await supabase
        .from('enrollments')
        .insert([
          { 
            student_id: user.id, 
            batch_id: course.batchId,
            pricing_plan_id: pricingData.id,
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
      
      // Check if Razorpay payment is required
      const razorpayConfig = await PaymentService.getRazorpayConfig();
      
      if (razorpayConfig && razorpayConfig.active && pricingData.price > 0) {
        setPaymentProcessing(true);
        
        // Process payment
        const paymentResult = await PaymentService.processPayment({
          enrollmentId: enrollment.id,
          amount: pricingData.price,
          currency: "INR",
          courseName: course.title,
          courseId: course.id,
          name: userData ? `${userData.first_name} ${userData.last_name}` : "Student",
          email: userData?.email || user.email || "",
          contactNumber: userData?.contact_number,
          pricingPlanId: pricingData.id
        });
        
        setPaymentProcessing(false);
        
        if (paymentResult) {
          toast.success("Payment successful! You've been enrolled in the course.");
          navigate('/student/courses');
        } else {
          toast.error("Payment was not completed. Your enrollment is pending payment.");
          navigate('/student/courses');
        }
      } else {
        // Free course or payment not configured
        // Update enrollment status to paid for free courses
        if (pricingData.price === 0) {
          await supabase
            .from('enrollments')
            .update({ payment_status: 'paid' })
            .eq('id', enrollment.id);
        }
        
        toast.success("You've been successfully enrolled in the course!");
        navigate('/student/courses');
      }
      
    } catch (error) {
      console.error("Enrollment error:", error);
      toast.error("An error occurred during enrollment");
    } finally {
      setEnrolling(false);
      setPaymentProcessing(false);
    }
  };
  
  if (loading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-grow container mx-auto py-12">
          <div className="text-center py-20">
            <p className="text-lg text-gray-500">Loading course details...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }
  
  if (!course) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-grow container mx-auto py-12">
          <div className="text-center py-20">
            <p className="text-lg text-gray-500">Course not found</p>
            <Button 
              onClick={() => navigate('/courses')}
              className="mt-4 bg-pregnancy101-primary hover:bg-pregnancy101-dark"
            >
              Browse Courses
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }
  
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      
      <main className="flex-grow">
        <div className="container mx-auto px-4 py-8">
          {/* Course Header */}
          <div className="mb-8">
            <div className="flex flex-wrap mb-2">
              {/* Star Rating */}
              <div className="flex text-yellow-400 mb-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <span key={star}>★</span>
                ))}
              </div>
            </div>
            
            <h1 className="text-3xl font-bold mb-2">{course.title}</h1>
            
            <div className="text-sm text-gray-600 mb-4">
              <span>Categories: </span>
              <span className="font-medium">{course.category}</span>
            </div>
            
            <div className="flex flex-wrap gap-2 mb-4">
              {course.isEnrolled ? (
                <div className="flex items-center">
                  <Button className="bg-gray-200 text-gray-800 hover:bg-gray-300 cursor-default">
                    Already Enrolled
                  </Button>
                  <Button 
                    className="ml-2 bg-pregnancy101-primary hover:bg-pregnancy101-dark"
                    onClick={() => navigate('/student/courses')}
                  >
                    Go to My Courses
                  </Button>
                </div>
              ) : (
                <div className="flex items-center">
                  <Button 
                    className="bg-pregnancy101-primary hover:bg-pregnancy101-dark"
                    onClick={handleEnroll}
                    disabled={enrolling || paymentProcessing}
                  >
                    {paymentProcessing ? 'Processing Payment...' : enrolling ? 'Enrolling...' : `Enroll Now (${course.price ? `₹${course.price}` : 'Free'})`}
                  </Button>
                  <Button className="ml-2 bg-white text-pregnancy101-primary border border-pregnancy101-primary hover:bg-pregnancy101-light">
                    Add to Wishlist
                  </Button>
                </div>
              )}
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2">
                {/* Course Image */}
                <div className="mb-8">
                  <img 
                    src={course.imageUrl} 
                    alt={course.title} 
                    className="w-full rounded-lg h-auto max-h-96 object-cover"
                  />
                </div>
                
                {/* Tabs */}
                <Tabs defaultValue="course-info" className="mb-12">
                  <TabsList className="border-b w-full justify-start rounded-none p-0 h-auto">
                    <TabsTrigger 
                      value="course-info" 
                      className="px-4 py-2 border-b-2 data-[state=active]:border-pregnancy101-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
                    >
                      Course Info
                    </TabsTrigger>
                    <TabsTrigger 
                      value="reviews" 
                      className="px-4 py-2 border-b-2 data-[state=active]:border-pregnancy101-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
                    >
                      Reviews
                    </TabsTrigger>
                    <TabsTrigger 
                      value="announcements" 
                      className="px-4 py-2 border-b-2 data-[state=active]:border-pregnancy101-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
                    >
                      Announcements
                    </TabsTrigger>
                  </TabsList>
                  
                  <TabsContent value="course-info" className="pt-6">
                    <div className="space-y-6">
                      <div>
                        <h3 className="text-xl font-bold mb-3">About Course</h3>
                        <p className="text-gray-700">
                          {course.description}
                        </p>
                        <button className="text-pregnancy101-primary mt-4 hover:underline">
                          Show More
                        </button>
                      </div>
                      
                      <div>
                        <h3 className="text-xl font-bold mb-4">Course Content</h3>
                        
                        {course.sections.length > 0 ? (
                          <div className="space-y-4">
                            {course.sections.map((section) => (
                              <div key={section.id} className="border rounded-md">
                                <div className="flex items-center justify-between bg-gray-50 p-4 cursor-pointer">
                                  <h4 className="font-semibold">{section.title}</h4>
                                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="6 9 12 15 18 9"></polyline>
                                  </svg>
                                </div>
                                
                                <div className="p-4">
                                  <ul className="space-y-2">
                                    {section.lessons.map((lesson) => (
                                      <li key={lesson.id} className="flex items-center justify-between">
                                        <div className="flex items-center">
                                          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2">
                                            <circle cx="12" cy="12" r="10"></circle>
                                            <polygon points="10 8 16 12 10 16 10 8"></polygon>
                                          </svg>
                                          <span>{lesson.title}</span>
                                        </div>
                                        
                                        {lesson.isLocked && !course.isEnrolled && (
                                          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                                            <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                                          </svg>
                                        )}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-gray-500">No curriculum available for this course yet.</p>
                        )}
                      </div>
                    </div>
                  </TabsContent>
                  
                  <TabsContent value="reviews">
                    <div className="py-6">
                      <p className="text-gray-500">No reviews yet. Be the first to review this course!</p>
                    </div>
                  </TabsContent>
                  
                  <TabsContent value="announcements">
                    <div className="py-6">
                      <p className="text-gray-500">No announcements for this course yet.</p>
                    </div>
                  </TabsContent>
                </Tabs>
              </div>
              
              <div>
                {/* Right Sidebar */}
                {course.isEnrolled && (
                  <div className="bg-white border rounded-lg p-6 mb-6 shadow-sm">
                    <h3 className="font-bold mb-2">Course Progress</h3>
                    <div className="flex items-center justify-between text-sm mb-2">
                      <span>0/{course.sections.reduce((total, section) => total + section.lessons.length, 0)}</span>
                      <span>{course.progress}% Complete</span>
                    </div>
                    <Progress value={course.progress} className="h-2 mb-4" />
                    
                    <Button className="w-full bg-pregnancy101-primary hover:bg-pregnancy101-dark mb-2">
                      Start Learning
                    </Button>
                    
                    <Button className="w-full bg-white border border-gray-300 text-gray-700 hover:bg-gray-100">
                      Complete Course
                    </Button>
                  </div>
                )}
                
                <div className="bg-white border rounded-lg p-6 mb-6 shadow-sm">
                  <div className="mb-4">
                    <span className="font-medium">Level:</span> 
                    <span className="ml-2">{course.level}</span>
                  </div>
                  
                  <div className="mb-4">
                    <span className="font-medium">Last Updated:</span> 
                    <span className="ml-2">{course.lastUpdated}</span>
                  </div>
                  
                  {course.isEnrolled && (
                    <div className="mb-4">
                      <span className="font-medium">Enrollment validity:</span> 
                      <span className="ml-2">{course.enrollmentValidity}</span>
                    </div>
                  )}
                </div>
                
                <div className="bg-white border rounded-lg p-6 mb-6 shadow-sm">
                  <h3 className="font-bold mb-4">A course by</h3>
                  
                  {course.instructors.map((instructor) => (
                    <div key={instructor.id} className="flex items-center mb-4">
                      <div className="w-10 h-10 rounded-full bg-gray-200 overflow-hidden mr-3">
                        {instructor.avatar ? (
                          <img 
                            src={instructor.avatar} 
                            alt={instructor.name} 
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-400">
                            {instructor.name.charAt(0)}
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="font-medium">{instructor.name}</div>
                        <div className="text-xs text-gray-500">{instructor.role}</div>
                      </div>
                    </div>
                  ))}
                </div>
                
                <div className="bg-white border rounded-lg p-6 mb-6 shadow-sm">
                  <h3 className="font-bold mb-4">Requirements</h3>
                  <ul className="space-y-2">
                    {course.requirements.map((req, index) => (
                      <li key={index} className="flex">
                        <div className="mr-2">•</div>
                        <div>{req}</div>
                      </li>
                    ))}
                  </ul>
                </div>
                
                {course.tags.length > 0 && (
                  <div className="bg-white border rounded-lg p-6 shadow-sm">
                    <h3 className="font-bold mb-4">Tags</h3>
                    <div className="flex flex-wrap gap-2">
                      {course.tags.map((tag, index) => (
                        <span 
                          key={index} 
                          className="px-2 py-1 bg-gray-100 text-gray-800 text-sm rounded"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
      
      <Footer />
    </div>
  );
};

export default CourseDetail;
