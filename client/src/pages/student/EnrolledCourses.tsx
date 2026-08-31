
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
import { computeEnrollmentExpiry } from '@/utils/enrollmentExpiry';
import { AlertCircle, CalendarClock, CreditCard } from 'lucide-react';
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
    types?: 'live' | 'video' | 'webinar';
  };
  // null when the student is on no batch roster for this course yet.
  batch_id: {
    _id: string;
    title: string;
    start_date: string;
    end_date: string;
    zoom_join_url: string;
    zoom_meeting_id: string;
    zoom_meeting_password: string;
  } | null;
  // Whether the course runs any batches at all — distinct from batch_id, which
  // only says whether THIS student has picked one.
  has_batches?: boolean;
  pricing_plan_id: {
    _id: string;
    name: string;
    price: number;
  };
  payment_status: string;
  status: string;
  is_trial?: boolean;
  expire_date?: string;
  isExpired?: boolean;
  daysUntilExpiry?: number | null;
  isExpiringSoon?: boolean;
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
            // Expiry decision (shared with the course page) — see computeEnrollmentExpiry.
            // isExpiringSoon = valid but expires within 7 days (reminder cron fires at 3 days,
            // so 7 gives a useful buffer for users who want to renew early).
            const { isExpired, daysUntilExpiry, isExpiringSoon } = computeEnrollmentExpiry(enrollment);

            return {
              _id: enrollment._id,
              course_id: enrollment.course_id,
              batch_id: enrollment.batch_id,
              has_batches: enrollment.has_batches,
              pricing_plan_id: enrollment.pricing_plan_id,
              payment_status: enrollment.payment_status,
              status: enrollment.status,
              is_trial: enrollment.is_trial,
              expire_date: enrollment.expire_date,
              isExpired: isExpired,
              daysUntilExpiry,
              isExpiringSoon,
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

  const handleRenew = (course: EnrolledCourse) => {
    // Go to /renew (RenewalPayment.tsx) — same URL shape the WhatsApp reminder cron
    // produces. /checkout was the legacy path but expects an encrypted `data` blob
    // that the renewal flow never produces, so it would fail with "No checkout data found".
    const courseId = course.course_id?._id;
    const studentId = (user as any)?.userId || (user as any)?.id;
    if (!course._id || !courseId || !studentId) {
      toast.error('Could not start renewal — missing enrollment data. Please contact support.');
      return;
    }
    const params = new URLSearchParams({
      enrollmentId: course._id,
      courseId,
      studentId,
      renew: 'true'
    });
    const pricingPlanId = (course.pricing_plan_id as any)?._id || (course.pricing_plan_id as any) || '';
    if (pricingPlanId && typeof pricingPlanId === 'string' && pricingPlanId.trim()) {
      params.append('pricingPlanId', pricingPlanId);
    }
    navigate(`/renew?${params.toString()}`);
  };

  const canRenew = (course: EnrolledCourse) => (
    course.payment_status === 'paid' && !course.is_trial
  );

  const goToBatchSelection = (course: EnrolledCourse) => {
    const params = new URLSearchParams({ courseId: course.course_id._id });
    if (course.course_id.title) {
      params.append('courseName', encodeURIComponent(course.course_id.title));
    }
    navigate(`/batch-selection?${params.toString()}`);
  };

  // Batch selection used to be reachable ONLY from the ~5s redirect after
  // payment, so anyone who closed that tab, renewed, or was enrolled by an admin
  // could never pick a time slot. has_batches keeps the CTA off courses that run
  // no batches at all, which would otherwise lead to an empty page.
  const canPickBatch = (course: EnrolledCourse) => (
    !course.batch_id &&
    !!course.has_batches &&
    course.payment_status === 'paid' &&
    !course.isExpired
  );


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
            <div className="my-2 px-3 py-1 bg-blue-50 border border-blue-200 text-blue-600 rounded-md text-sm inline-flex items-center gap-2">
              <span>Batch: {course.batch_id.title}</span>
              {!!course.has_batches && !course.isExpired && (
                <button
                  onClick={() => goToBatchSelection(course)}
                  className="text-xs underline text-blue-700 hover:text-blue-900"
                >
                  Change
                </button>
              )}
            </div>
          )}

          {/* No slot picked yet — this is the only lasting way back into batch selection. */}
          {canPickBatch(course) && (
            <div className="my-2 px-3 py-1 bg-amber-50 border border-amber-200 text-amber-700 rounded-md text-sm inline-flex items-center gap-2">
              <CalendarClock className="h-4 w-4" />
              <span>No batch selected yet</span>
              <button
                onClick={() => goToBatchSelection(course)}
                className="text-xs font-semibold underline text-amber-800 hover:text-amber-900"
              >
                Select your batch
              </button>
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

          {/* Free trial status */}
          {course.is_trial && !course.isExpired && (
            <div className="my-2 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-md text-sm inline-block flex items-center gap-1">
              Free trial{course.daysUntilExpiry != null ? ` — ${course.daysUntilExpiry} day${course.daysUntilExpiry === 1 ? '' : 's'} left` : ''}. Purchase to keep access.
            </div>
          )}

          {/* Expiring soon warning — trials show their own badge above. */}
          {!course.isExpired && course.isExpiringSoon && !course.is_trial && (
            <div className="my-2 px-3 py-1 bg-amber-50 border border-amber-200 text-amber-700 rounded-md text-sm inline-block flex items-center gap-1">
              <AlertCircle className="h-4 w-4" />
              {course.daysUntilExpiry === 0
                ? 'Expires today'
                : course.daysUntilExpiry === 1
                  ? 'Expires tomorrow'
                  : `Expires in ${course.daysUntilExpiry} days`}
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
          
          <div className="flex flex-col items-center gap-2">
            {course.isExpired ? (
              <Button
                className="bg-orange-600 hover:bg-orange-700 text-white w-full md:w-56"
                onClick={() => handleRenew(course)}
              >
                <CreditCard className="h-4 w-4 mr-2" />
                Renew Package
              </Button>
            ) : (
              <>
                <Button
                  disabled={course.payment_status === 'pending'}
                  className="bg-edmingle-primary hover:bg-red-600 w-full md:w-56 disabled:bg-gray-300 disabled:cursor-not-allowed"
                  onClick={() => course.payment_status !== 'pending' && !course.isExpired && handleStartLearning(course.course_id._id)}
                >
                  {course.payment_status === 'pending' ? 'Complete Payment' : 'Start Learning'}
                </Button>
                {canRenew(course) && (
                  <Button
                    variant="outline"
                    className="border-amber-400 text-amber-700 hover:bg-amber-50 w-full md:w-56"
                    onClick={() => handleRenew(course)}
                  >
                    <CreditCard className="h-4 w-4 mr-2" />
                    {course.isExpiringSoon ? 'Renew Now' : 'Renew Package'}
                  </Button>
                )}
              </>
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
