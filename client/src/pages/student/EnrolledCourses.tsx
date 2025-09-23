
import React, { useState, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';

interface EnrolledCourse {
  id: string;
  title: string;
  description: string;
  image_url: string | null;
  completed: number;
  total: number;
  progress: number;
  rating: number;
  batch_id: string;
  enrollment_id: string;
  status: 'enrolled' | 'active' | 'completed';
  payment_status: string;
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
      
      console.log('Fetching enrolled courses for user:', user.id);
      
      // Get user's enrollments with course details
      const { data, error } = await supabase
        .from('enrollments')
        .select(`
          id,
          batch_id,
          status,
          payment_status,
          batches!inner(
            id,
            title,
            course_id,
            courses!inner(
              id,
              title,
              description,
              image_url,
              duration_hours
            )
          )
        `)
        .eq('student_id', user.id);
        
      if (error) {
        console.error("Error fetching enrollments:", error);
        toast.error("Failed to load your enrolled courses");
        return;
      }
      
      console.log('Enrollments data:', data);
      
      if (!data || data.length === 0) {
        setCourses([]);
        setLoading(false);
        return;
      }
      
      // Format courses data
      const formattedCourses = data.map(enrollment => {
        const courseData = enrollment.batches?.courses;
        
        if (!courseData) {
          console.log('Missing course data for enrollment:', enrollment.id);
          return null;
        }
        
        // Ensure status is one of the allowed values
        let enrollmentStatus: 'active' | 'enrolled' | 'completed';
        if (enrollment.status === 'active') {
          enrollmentStatus = 'active';
        } else if (enrollment.status === 'completed') {
          enrollmentStatus = 'completed';
        } else {
          enrollmentStatus = 'enrolled';
        }
        
        return {
          id: courseData.id || '',
          title: courseData.title || 'Untitled Course',
          description: courseData.description || '',
          image_url: courseData.image_url || null,
          completed: 0, // We'll implement progress tracking later
          total: courseData.duration_hours || 1,
          progress: 0, // We'll implement progress tracking later
          rating: 0, // We'll implement ratings later
          batch_id: enrollment.batch_id,
          enrollment_id: enrollment.id,
          status: enrollmentStatus,
          payment_status: enrollment.payment_status
        };
      }).filter(Boolean) as EnrolledCourse[];
      
      console.log('Formatted courses:', formattedCourses);
      setCourses(formattedCourses);
    } catch (error) {
      console.error("Error:", error);
      toast.error("An error occurred while loading your courses");
    } finally {
      setLoading(false);
    }
  };
  
  const enrolledCourses = courses.filter(c => c.status === 'enrolled' || c.payment_status === 'pending');
  const activeCourses = courses.filter(c => c.status === 'active' && c.payment_status === 'paid');
  const completedCourses = courses.filter(c => c.status === 'completed');
  
  const handleStartLearning = (courseId: string) => {
    console.log('Navigating to course content:', courseId);
    navigate(`/student/courses/${courseId}`);
  };
  
  // Render course card
  const renderCourseCard = (course: EnrolledCourse) => (
    <Card key={course.enrollment_id} className="overflow-hidden mb-6">
      <div className="grid grid-cols-1 md:grid-cols-3">
        <div className="bg-gray-100 h-44 md:h-full flex items-center justify-center">
          {course.image_url ? (
            <img 
              src={course.image_url}
              alt={course.title}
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
          
          <h3 className="text-lg font-bold">{course.title}</h3>
          
          {course.payment_status === 'pending' && (
            <div className="my-2 px-3 py-1 bg-yellow-50 border border-yellow-200 text-yellow-600 rounded-md text-sm inline-block">
              Payment pending
            </div>
          )}
          
          <div className="flex justify-between mt-4">
            <span>{course.completed}/{course.total}</span>
            <span>{course.progress}% Complete</span>
          </div>
          <Progress value={course.progress} className="h-1 mb-4" />
          
          <div className="flex justify-center">
            <Button 
              disabled={course.payment_status === 'pending'}
              className="bg-edmingle-primary hover:bg-red-600 w-full md:w-56"
              onClick={() => course.payment_status !== 'pending' && handleStartLearning(course.id)}
            >
              {course.payment_status === 'pending' ? 'Complete Payment' : 'Start Learning'}
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
  
  return (
    <div className="container p-6 max-w-6xl">
      <h1 className="text-2xl font-bold mb-6">Enrolled Courses</h1>
      
      <Tabs defaultValue="enrolled" value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-6 border-b w-full justify-start rounded-none p-0 h-auto">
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
