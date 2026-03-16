import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { RootState, AppDispatch } from '@/store/store';
import { fetchAllCourses } from '@/store/slices/coursesSlice';
import { createCheckoutUrl } from '@/utils/checkoutHelpers';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';
import { 
  Clock, 
  Users, 
  Star, 
  Play, 
  Lock, 
  CheckCircle, 
  ArrowLeft,
  Heart,
  Share2,
  Calendar,
  Award
} from 'lucide-react';
import { formatDescriptionForHtml } from '@/utils/formatUtils';

const CourseDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { courses, loading: coursesLoading } = useSelector((state: RootState) => state.courses);
  const { user } = useSelector((state: RootState) => state.user);
  const [enrolling, setEnrolling] = useState(false);
  const [selectedPricing, setSelectedPricing] = useState<{duration: number, durationType: 'daily' | 'weekly' | 'monthly', amount: number} | null>(null);
  
  useEffect(() => {
    if (courses.length === 0) {
      dispatch(fetchAllCourses());
    }
  }, [dispatch, courses.length]);

  // Find the current course from Redux store
  const course = courses.find(c => c._id === id);
  
  // Debug: Log course data to see what fields are available
  useEffect(() => {
    if (course) {
      console.log("Course data:", course);
      console.log("who_is_suitable_for:", course.who_is_suitable_for);
      console.log("program_structure:", course.program_structure);
      console.log("Available course fields:", Object.keys(course));
    }
  }, [course]);

  // Set default selected pricing when course loads
  useEffect(() => {
    if (course && Array.isArray(course.price) && course.price.length > 0) {
      const validPricing = course.price.find(pricing => 
        pricing && 
        typeof pricing.duration === 'number' && 
        typeof pricing.amount === 'number'
      );
      if (validPricing) {
        setSelectedPricing(validPricing);
      }
    }
  }, [course]);
  
  const handleEnroll = async () => {
    if (!user) {
      toast.error('Please login to purchase courses');
      navigate('/auth/login');
      return;
    }
    
    if (!course) {
      toast.error("Course information not available");
      return;
    }

    try {
      setEnrolling(true);
      
      const coursePrice = selectedPricing ? selectedPricing.amount : 0;
      
      // Check if course is free
      if (coursePrice <= 0) {
        // For free courses, create enrollment directly
        const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.enrollment.create}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
          },
          credentials: 'include',
          body: JSON.stringify({
            courseId: course._id,
            pricingPlanId: selectedPricing?.id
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
        
        toast.success(`Successfully enrolled in ${course.title}!`);
        navigate('/student/courses');
        return;
      }
      
      // For paid courses, proceed with checkout
      // Get course details from server API
      const response = await fetch(`${API_BASE_URL}/course/course-by-id/${course._id}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('API Error Response:', errorText);
        throw new Error(`Failed to fetch course details: ${response.status} ${response.statusText}`);
      }

      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        const responseText = await response.text();
        console.error('Non-JSON response received:', responseText);
        throw new Error('Server returned non-JSON response');
      }

      const courseData = await response.json();
      
      const checkoutUrl = createCheckoutUrl({
        amount: selectedPricing ? selectedPricing.amount : 0,
        title: course.title,
        email: user.email,
        phone: user.phone || '+919999999999',
        courseId: course._id
      });
      
      navigate(checkoutUrl);
    } catch (error) {
      console.error("Enrollment error:", error);
      toast.error("An error occurred during enrollment");
    } finally {
      setEnrolling(false);
    }
  };
  
  if (coursesLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-grow container mx-auto py-12">
          <div className="space-y-8">
            <div className="flex items-center gap-4">
              <Skeleton className="h-8 w-8" />
              <Skeleton className="h-8 w-64" />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2 space-y-6">
                <Skeleton className="h-64 w-full" />
                <Skeleton className="h-32 w-full" />
              </div>
              <div className="space-y-6">
                <Skeleton className="h-48 w-full" />
                <Skeleton className="h-32 w-full" />
              </div>
            </div>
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
  
  // Helper function to get category name
  const getCategoryName = () => {
    if (typeof course.category === 'string') {
      return course.category;
    }
    return course.category?.name || 'General';
  };

  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      
      <main className="flex-grow">
        <div className="max-w-6xl mx-auto px-4 py-8">
          {/* Main Course Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 mb-16">
            {/* Left Column - Course Image */}
            <div className="flex items-center">
              <img 
                src={course.image_url || 'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80'} 
                alt={course.title} 
                className="w-full h-[500px] rounded-lg object-cover"
              />
            </div>

            {/* Right Column - Course Details */}
            <div className="space-y-6">
              <h1 className="text-3xl font-bold text-black leading-tight">
                {course.title}
              </h1>
              
              <div>
                <h2 className="text-lg font-bold text-black mb-4">About This Course</h2>
                <div 
                  className="text-gray-700 leading-relaxed" 
                  dangerouslySetInnerHTML={{ __html: formatDescriptionForHtml(course.description) }} 
                />
              </div>

              <div className="space-y-4">
                {Array.isArray(course.price) && course.price.length > 0 ? (
                  <>
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-gray-700">Select Pricing Package:</label>
                      <Select 
                        value={selectedPricing ? `${selectedPricing.duration}-${selectedPricing.durationType}-${selectedPricing.amount}` : ""} 
                        onValueChange={(value) => {
                          const [duration, durationType, amount] = value.split('-');
                          setSelectedPricing({ 
                            duration: parseInt(duration), 
                            durationType: durationType as 'daily' | 'weekly' | 'monthly',
                            amount: parseInt(amount) 
                          });
                        }}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Choose a pricing option" />
                        </SelectTrigger>
                        <SelectContent>
                          {course.price.filter(pricing => pricing && typeof pricing.duration === 'number' && typeof pricing.amount === 'number').map((pricing, index) => {
                            const durationType = pricing.durationType || 'monthly';
                            const durationText = durationType === 'daily' ? 'day' : durationType === 'weekly' ? 'week' : 'month';
                            return (
                              <SelectItem key={index} value={`${pricing.duration}-${durationType}-${pricing.amount}`}>
                                {pricing.duration} {durationText}{pricing.duration > 1 ? 's' : ''} - ₹{(pricing.amount || 0).toLocaleString()}
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </div>
                    
                    {selectedPricing && (
                      <div className="space-y-2">
                        <div className="text-3xl font-bold text-black">
                          ₹ {(selectedPricing.amount || 0).toLocaleString()}
                        </div>
                        <div className="text-sm text-gray-600">
                          For {selectedPricing.duration} month{selectedPricing.duration > 1 ? 's' : ''} access
                        </div>
                        {(selectedPricing.amount || 0) > 0 && (
                          <div className="text-lg text-gray-500 line-through">
                            ₹ {((selectedPricing.amount || 0) * 1.25).toLocaleString()}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-2">
                    <div className="text-3xl font-bold text-black">₹ 0</div>
                    <div className="text-sm text-gray-600">Free Course</div>
                  </div>
                )}
                
                <Button 
                  className="bg-orange-500 hover:bg-orange-600 text-white px-8 py-3 text-lg font-medium"
                  onClick={handleEnroll}
                  disabled={enrolling || (Array.isArray(course.price) && course.price.length > 0 && !selectedPricing)}
                >
                  {enrolling ? 'Processing...' : (selectedPricing && selectedPricing.amount > 0 ? 'Buy Now' : 'Enroll Now')}
                </Button>
              </div>
            </div>
          </div>

          {/* Course Details Sections */}
          <div className="space-y-8 mb-16">
            {/* Who is it suitable for? Section */}
            <div className="bg-gray-50 p-6 rounded-lg">
              <h2 className="text-xl font-bold text-black mb-4">Who is it suitable for?</h2>
              {course.who_is_suitable_for && course.who_is_suitable_for.trim() ? (
                <div 
                  className="text-gray-700 leading-relaxed" 
                  dangerouslySetInnerHTML={{ __html: formatDescriptionForHtml(course.who_is_suitable_for) }} 
                />
              ) : (
                <div className="text-gray-500 italic">
                  <p>This information will be available soon. Please check back later or contact us for more details.</p>
                </div>
              )}
            </div>

            {/* Program Structure Section */}
            <div className="bg-gray-50 p-6 rounded-lg">
              <h2 className="text-xl font-bold text-black mb-4">Program Structure</h2>
              {course.program_structure && course.program_structure.trim() ? (
                <div 
                  className="text-gray-700 leading-relaxed" 
                  dangerouslySetInnerHTML={{ __html: formatDescriptionForHtml(course.program_structure) }} 
                />
              ) : (
                <div className="text-gray-500 italic">
                  <p>This information will be available soon. Please check back later or contact us for more details.</p>
                </div>
              )}
            </div>
          </div>

          {/* Monthly Miracle Book Set Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            {/* Left Side - Text */}
            <div className="space-y-4">
              <h2 className="text-2xl font-bold text-black">
                When you join our <span className="font-bold">P101 Complete Care Prenatal Classes</span>, you'll receive our exclusive <span className="font-bold">Monthly Miracle book set</span> for free.
              </h2>
              <p className="text-gray-700">
                These books are thoughtfully designed and written using 15 years of real-world experience with expecting mothers.
              </p>
              <p className="text-sm text-gray-600">
                <strong>Note:</strong> We send these books free of charge via courier, so you can relax and stay connected to your pregnancy and birthing journey.
              </p>
            </div>

            {/* Right Side - Book Image */}
            <div className="flex justify-center">
              <div className="relative">
                {/* Stack of colorful books */}
                <div className="flex space-x-2">
                  <div className="w-16 h-20 bg-red-400 rounded transform rotate-12 shadow-lg"></div>
                  <div className="w-16 h-20 bg-green-400 rounded transform rotate-6 shadow-lg"></div>
                  <div className="w-16 h-20 bg-blue-400 rounded shadow-lg"></div>
                  <div className="w-16 h-20 bg-pink-400 rounded transform -rotate-6 shadow-lg"></div>
                  <div className="w-16 h-20 bg-purple-400 rounded transform -rotate-12 shadow-lg"></div>
                </div>
                {/* Book titles overlay */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="text-xs font-bold text-white text-center">
                    Monthly Miracle<br />9 And Beyond
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
      
      {/* Sticky Chat Button */}
      <div className="fixed bottom-6 right-6 z-50">
        <div className="flex items-center gap-2 bg-white rounded-full shadow-lg p-3">
          <div className="w-12 h-12 bg-green-500 rounded-full flex items-center justify-center">
            <svg className="w-6 h-6 text-white" fill="currentColor" viewBox="0 0 24 24">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893A11.821 11.821 0 0020.885 3.488"/>
            </svg>
          </div>
          <span className="text-sm font-medium text-gray-700">Chat with us</span>
          <button className="ml-2 text-gray-400 hover:text-gray-600">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>
      
      <Footer />
    </div>
  );
};

export default CourseDetail;
