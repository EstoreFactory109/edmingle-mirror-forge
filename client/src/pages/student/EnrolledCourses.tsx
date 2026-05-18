
import React, { useState, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';
import { AlertCircle, CreditCard } from 'lucide-react';
import { formatDescription } from '@/utils/formatUtils';

interface EnrolledCourse {
  _id: string;
  course_id: {
    _id: string;
    title: string;
    description: string;
    image_url: string | null;
    duration_hours: number;
    category: {
      _id: string;
      name: string;
    };
    price: number;
  };
  batch_id: {
    _id: string;
    title: string;
    start_date: string;
    end_date: string;
    zoom_join_url: string;
    zoom_meeting_id: string;
    zoom_meeting_password: string;
  };
  pricing_plan_id: {
    _id: string;
    name: string;
    price: number;
  };
  payment_status: string;
  status: string;
  expire_date?: string;
  isExpired?: boolean;
  createdAt: string;
  completed: number;
  total: number;
  progress: number;
  rating: number;
}

const EnrolledCourses = () => {
  const { user } = useAuth();
  const [courses, setCourses] = useState<EnrolledCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('enrolled');
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      fetchEnrolledCourses();
    }
  }, [user]);

  const fetchEnrolledCourses = async () => {
    if (!user) return;
    
    try {
      setLoading(true);
      console.log('Fetching enrolled courses from server...');
      
      const response = await fetch(`${API_BASE_URL}/student/enrolled-courses`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
      });

      if (response.ok) {
        const result = await response.json();
        console.log('Enrolled courses API response:', result);
        
        if (result.status === 200 && result.data) {
          const enrollments = result.data.enrollments || [];
          console.log('Found enrollments:', enrollments.length);
          
          // Format courses data to match the interface
          const formattedCourses = enrollments.map((enrollment: any) => {
            // Check if enrollment is expired
            let isExpired = false;
            if (enrollment.status === 'inactive' || enrollment.payment_status === 'unpaid') {
              isExpired = true;
            } else if (enrollment.expire_date) {
              const expireDate = new Date(enrollment.expire_date);
              const today = new Date();
              const expireDateOnly = new Date(expireDate.getFullYear(), expireDate.getMonth(), expireDate.getDate());
              const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
              isExpired = expireDateOnly < todayOnly;
            }

            return {
              _id: enrollment._id,
              course_id: enrollment.course_id,
              batch_id: enrollment.batch_id,
              pricing_plan_id: enrollment.pricing_plan_id,
              payment_status: enrollment.payment_status,
              status: enrollment.status,
              expire_date: enrollment.expire_date,
              isExpired: isExpired,
              createdAt: enrollment.createdAt,
              completed: 0, // We'll implement progress tracking later
              total: enrollment.course_id?.duration_hours || 1,
              progress: 0, // We'll implement progress tracking later
              rating: 0, // We'll implement ratings later
            };
          });
          
          console.log('Formatted courses:', formattedCourses);
          setCourses(formattedCourses);
        } else {
          console.log('No enrollments found');
          setCourses([]);
        }
      } else {
        console.error('Failed to fetch enrolled courses:', response.status);
        toast.error('Failed to load your enrolled courses');
      }
    } catch (error) {
      console.error('Error fetching enrolled courses:', error);
      toast.error('An error occurred while loading your courses');
    } finally {
      setLoading(false);
    }
  };
  
  const enrolledCourses = courses.filter(c => c.payment_status === 'pending' || c.payment_status === 'paid' || c.payment_status === 'unpaid');
  const activeCourses = courses.filter(c => c.payment_status === 'paid' && c.status === 'active' && !c.isExpired);
  const completedCourses = courses.filter(c => c.status === 'completed');
  
  const handleStartLearning = (courseId: string) => {
    console.log('Navigating to course content:', courseId);
    navigate(`/student/courses/${courseId}`);
  };

  const handleRenew = (courseId: string) => {
    navigate(`/checkout?courseId=${courseId}&renew=true`);
  };
  
  // Render course card
  const renderCourseCard = (course: EnrolledCourse) => (
    <Card key={course._id} className="overflow-hidden mb-6">
      <div className="grid grid-cols-1 md:grid-cols-3">
        <div className="bg-gray-100 h-44 md:h-full flex items-center justify-center">
          {course.course_id?.image_url ? (
            <img 
              src={course.course_id.image_url}
              alt={course.course_id.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" className="text-gray-300">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
              <polyline points="3.29 7 12 12 20.71 7"/>
              <line x1="12" x2="12" y1="22" y2="12"/>
            </svg>
          )}
        </div>
        <div className="col-span-2 p-4">
          <div className="flex mb-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <svg 
                key={star}
                xmlns="http://www.w3.org/2000/svg" 
                width="20" height="20" 
                viewBox="0 0 24 24" 
                fill={star <= course.rating ? "currentColor" : "none"}
                stroke="currentColor" 
                strokeWidth="2" 
                strokeLinecap="round" 
                strokeLinejoin="round" 
                className={star <= course.rating ? "text-yellow-400" : "text-gray-300"}
              >
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
              </svg>
            ))}
          </div>
          
          <h3 className="text-lg font-bold">{course.course_id?.title || 'Untitled Course'}</h3>
          
          {/* Batch Information */}
          {course.batch_id && (
            <div className="my-2 px-3 py-1 bg-blue-50 border border-blue-200 text-blue-600 rounded-md text-sm inline-block">
              Batch: {course.batch_id.title}
            </div>
          )}
          
          {/* Payment Status */}
          {course.payment_status === 'pending' && (
            <div className="my-2 px-3 py-1 bg-yellow-50 border border-yellow-200 text-yellow-600 rounded-md text-sm inline-block">
              Payment pending
            </div>
          )}
          
          {/* Expired Status */}
          {course.isExpired && (
            <div className="my-2 px-3 py-1 bg-red-50 border border-red-200 text-red-600 rounded-md text-sm inline-block flex items-center gap-1">
              <AlertCircle className="h-4 w-4" />
              Package Expired
            </div>
          )}
          
          {/* Course Description */}
          <p className="text-gray-600 text-sm mt-2 mb-3 whitespace-pre-line">
            {formatDescription(course.course_id?.description) || 'No description available'}
          </p>
          
          {/* Category */}
          {course.course_id?.category && (
            <div className="text-xs text-gray-500 mb-2">
              Category: {course.course_id.category.name}
            </div>
          )}
          
          <div className="flex justify-between mt-4">
            <span>{course.completed}/{course.total}</span>
            <span>{course.progress}% Complete</span>
          </div>
          <Progress value={course.progress} className="h-1 mb-4" />
          
          <div className="flex justify-center">
            {course.isExpired ? (
              <Button 
                className="bg-orange-600 hover:bg-orange-700 text-white w-full md:w-56"
                onClick={() => handleRenew(course.course_id._id)}
              >
                <CreditCard className="h-4 w-4 mr-2" />
                Renew Package
              </Button>
            ) : (
              <Button 
                disabled={course.payment_status === 'pending'}
                className="bg-edmingle-primary hover:bg-red-600 w-full md:w-56 disabled:bg-gray-300 disabled:cursor-not-allowed"
                onClick={() => course.payment_status !== 'pending' && !course.isExpired && handleStartLearning(course.course_id._id)}
              >
                {course.payment_status === 'pending' ? 'Complete Payment' : 'Start Learning'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
  
  return (
    <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
      <h1 className="text-xl font-bold mb-6 sm:text-2xl">Enrolled Courses</h1>
      
      <Tabs defaultValue="enrolled" value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-6 h-auto w-full justify-start overflow-x-auto rounded-none border-b p-0 flex-nowrap">
          <TabsTrigger 
            value="enrolled" 
            className={`px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none`}
          >
            Enrolled Courses ({enrolledCourses.length})
          </TabsTrigger>
          <TabsTrigger 
            value="active" 
            className={`px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none`}
          >
            Active Courses ({activeCourses.length})
          </TabsTrigger>
          <TabsTrigger 
            value="completed" 
            className={`px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none`}
          >
            Completed Courses ({completedCourses.length})
          </TabsTrigger>
        </TabsList>
        
        {loading ? (
          <div className="py-12 text-center">
            <div className="animate-pulse text-gray-500">Loading your courses...</div>
          </div>
        ) : (
          <>
            <TabsContent value="enrolled">
              {enrolledCourses.length > 0 ? (
                <div>{enrolledCourses.map(course => renderCourseCard(course))}</div>
              ) : (
                <div className="text-center py-12 bg-gray-50 rounded-lg">
                  <p className="text-gray-500">You haven't enrolled in any courses yet.</p>
                  <Button 
                    onClick={() => navigate('/courses')} 
                    className="mt-4 bg-edmingle-primary hover:bg-edmingle-dark"
                  >
                    Browse Courses
                  </Button>
                </div>
              )}
            </TabsContent>
            
            <TabsContent value="active">
              {activeCourses.length > 0 ? (
                <div>{activeCourses.map(course => renderCourseCard(course))}</div>
              ) : (
                <div className="text-center py-12 bg-gray-50 rounded-lg">
                  <p className="text-gray-500">You don't have any active courses.</p>
                </div>
              )}
            </TabsContent>
            
            <TabsContent value="completed">
              {completedCourses.length > 0 ? (
                <div>{completedCourses.map(course => renderCourseCard(course))}</div>
              ) : (
                <div className="text-center py-12 bg-gray-50 rounded-lg">
                  <p className="text-gray-500">You haven't completed any courses yet.</p>
                </div>
              )}
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
};

export default EnrolledCourses;
