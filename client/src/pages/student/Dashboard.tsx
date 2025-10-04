
import React, { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/contexts/AuthContext';
import { BookOpen, Award, Trophy } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import UpcomingMeetings from '@/components/student/UpcomingMeetings';
import JoinMeetingButton from '@/components/student/JoinMeetingButton';
import { useZoomMeetings } from '@/hooks/useZoomMeetings';

const Dashboard = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const firstName = user?.user_metadata?.first_name || 'Student';
  const [loading, setLoading] = useState(true);
  const [courseStats, setCourseStats] = useState({
    enrolled: 0,
    active: 0,
    completed: 0
  });
  const [inProgressCourses, setInProgressCourses] = useState<any[]>([]);
  
  // Get upcoming zoom meetings for the student (only fetch when user is authenticated)
  const { meetings, loading: meetingsLoading } = useZoomMeetings();
  
  // Get the next upcoming meeting (closest to current time)
  const nextMeeting = meetings.length > 0 ? 
    meetings.sort((a, b) => 
      new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
    )[0] : null;

  // Check for mandatory info before allowing access to dashboard
  useEffect(() => {
    if (!authLoading && user) {
      const storedInfo = localStorage.getItem('mandatoryInfo');
      
      if (!storedInfo) {
        navigate('/student/mandatory-info', { replace: true });
        return;
      }
      
      try {
        const parsedInfo = JSON.parse(storedInfo);
        if (!parsedInfo.contactNumber || !parsedInfo.pregnancyStage || parsedInfo.userId !== user.id) {
          localStorage.removeItem('mandatoryInfo');
          navigate('/student/mandatory-info', { replace: true });
        }
      } catch (error) {
        console.error('Error parsing mandatory info:', error);
        localStorage.removeItem('mandatoryInfo');
        navigate('/student/mandatory-info', { replace: true });
      }
    }
  }, [user, authLoading, navigate]);

  // Fetch user's enrolled courses from database
  useEffect(() => {
    // Don't fetch if auth is still loading or user is not authenticated
    if (authLoading || !user) {
      setLoading(false);
      return;
    }

    const fetchStudentData = async () => {
      try {
        setLoading(true);
        
        console.log('Fetching dashboard data for user:', user.id);
        
        // Fetch enrollments for the current user
        const { data: enrollments, error: enrollmentsError } = await supabase
          .from('enrollments')
          .select(`
            id,
            status,
            batches(
              id,
              title,
              courses(
                id,
                title,
                image_url,
                description
              )
            )
          `)
          .eq('student_id', user.id);
        
        if (enrollmentsError) {
          console.error('Error fetching enrollments:', enrollmentsError);
          toast.error('Failed to load your courses');
          return;
        }

        console.log('Dashboard enrollments data:', enrollments);

        if (enrollments) {
          // Calculate statistics
          const enrolled = enrollments.length;
          const active = enrollments.filter(e => e.status === 'active').length;
          const completed = enrollments.filter(e => e.status === 'completed').length;
          
          setCourseStats({
            enrolled,
            active,
            completed
          });
          
          // Process in-progress courses data
          const activeCourses = enrollments
            .filter(enrollment => enrollment.batches && enrollment.batches.courses)
            .map(enrollment => {
              const course = enrollment.batches.courses;
              return {
                id: course.id,
                title: course.title,
                batchId: enrollment.batches.id,
                batchTitle: enrollment.batches.title,
                enrollmentId: enrollment.id,
                completedLessons: 0, // This would come from progress tracking
                totalLessons: 1,    // This would come from curriculum count
                imageUrl: course.image_url,
                description: course.description
              };
            });
          
          console.log('Processed active courses:', activeCourses);
          setInProgressCourses(activeCourses);
        }
      } catch (error) {
        console.error('Error fetching student data:', error);
        toast.error('Failed to load dashboard data');
      } finally {
        setLoading(false);
      }
    };

    fetchStudentData();
  }, [user, authLoading]);

  // Show loading state while auth is loading
  if (authLoading) {
    return (
      <div className="container p-6 max-w-6xl">
        <div className="flex items-center justify-center h-64">
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  // Show message if user is not authenticated (shouldn't happen due to layout protection)
  if (!user) {
    return (
      <div className="container p-6 max-w-6xl">
        <div className="flex items-center justify-center h-64">
          <p>Please log in to view your dashboard.</p>
        </div>
      </div>
    );
  }

  const handleContinueLearning = (courseId: string) => {
    console.log('Dashboard: Navigating to course content:', courseId);
    navigate(`/student/courses/${courseId}`);
  };

  const handleUpdateProfile = () => {
    navigate('/student/profile');
  };

  return (
    <div className="container p-6 max-w-6xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800">Welcome back, {firstName}!</h1>
        
        {/* Add prominent next meeting button if available */}
        {nextMeeting && !meetingsLoading && (
          <div className="hidden sm:block">
            <JoinMeetingButton 
              joinUrl={nextMeeting.join_url} 
              className="ml-2"
            />
          </div>
        )}
      </div>

      {/* Next Meeting Banner (mobile only) */}
      {nextMeeting && !meetingsLoading && (
        <div className="sm:hidden mb-4">
          <Card className="bg-edmingle-light border-edmingle-light">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <h3 className="font-medium">Next Class:</h3>
                <p className="text-sm">{nextMeeting.topic}</p>
                <p className="text-xs text-edmingle-primary">
                  {new Date(nextMeeting.start_time).toLocaleString()}
                </p>
              </div>
              <JoinMeetingButton 
                joinUrl={nextMeeting.join_url} 
                size="sm"
              />
            </CardContent>
          </Card>
        </div>
      )}

      {/* Profile Completion Banner */}
      <Card className="mb-6 border border-edmingle-light bg-edmingle-light">
        <CardContent className="p-4 flex flex-col md:flex-row items-start md:items-center justify-between">
          <div className="flex items-center mb-3 md:mb-0">
            <div className="text-edmingle-primary mr-2">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-info"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
            </div>
            <span className="text-gray-700">Complete your profile by adding a photo</span>
          </div>
          <Button 
            variant="outline" 
            className="bg-white text-edmingle-primary border-edmingle-primary hover:bg-edmingle-light"
            onClick={handleUpdateProfile}
          >
            Update Profile
          </Button>
        </CardContent>
      </Card>

      {/* Dashboard Layout - Two Columns on larger screens */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
            <Card className="border-0 shadow-md">
              <CardContent className="p-6 flex flex-col items-center">
                <div className="w-16 h-16 bg-edmingle-light rounded-full flex items-center justify-center mb-4">
                  <BookOpen className="h-8 w-8 text-edmingle-primary" />
                </div>
                <h2 className="text-4xl font-bold text-edmingle-primary">{courseStats.enrolled}</h2>
                <p className="text-center text-gray-500">Enrolled Courses</p>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-md">
              <CardContent className="p-6 flex flex-col items-center">
                <div className="w-16 h-16 bg-edmingle-light rounded-full flex items-center justify-center mb-4">
                  <Award className="h-8 w-8 text-edmingle-primary" />
                </div>
                <h2 className="text-4xl font-bold text-edmingle-primary">{courseStats.active}</h2>
                <p className="text-center text-gray-500">Active Courses</p>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-md">
              <CardContent className="p-6 flex flex-col items-center">
                <div className="w-16 h-16 bg-edmingle-light rounded-full flex items-center justify-center mb-4">
                  <Trophy className="h-8 w-8 text-edmingle-primary" />
                </div>
                <h2 className="text-4xl font-bold text-edmingle-primary">{courseStats.completed}</h2>
                <p className="text-center text-gray-500">Completed Courses</p>
              </CardContent>
            </Card>
          </div>

          {/* In Progress Courses */}
          <h2 className="text-xl font-bold mb-4 text-gray-800">In Progress Courses</h2>

          {loading ? (
            <div className="flex justify-center p-8">
              <p>Loading your courses...</p>
            </div>
          ) : inProgressCourses.length > 0 ? (
            <div className="space-y-6">
              {inProgressCourses.map((course, index) => (
                <Card key={index} className="overflow-hidden border-0 shadow-md">
                  <div className="grid grid-cols-1 md:grid-cols-3">
                    <div className="bg-gray-100 h-44 md:h-full flex items-center justify-center">
                      {course.imageUrl ? (
                        <img 
                          src={course.imageUrl} 
                          alt={course.title} 
                          className="object-cover h-full w-full"
                        />
                      ) : (
                        <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" className="text-gray-300">
                          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
                          <polyline points="3.29 7 12 12 20.71 7"/>
                          <line x1="12" x2="12" y1="22" y2="12"/>
                        </svg>
                      )}
                    </div>
                    <div className="col-span-2 p-6">
                      <div className="flex mb-2">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <svg 
                            key={star}
                            xmlns="http://www.w3.org/2000/svg" 
                            width="20" height="20" 
                            viewBox="0 0 24 24" 
                            fill="none" 
                            stroke="currentColor" 
                            strokeWidth="2" 
                            strokeLinecap="round" 
                            strokeLinejoin="round" 
                            className="text-gray-300"
                          >
                            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                          </svg>
                        ))}
                        <span className="ml-2 text-sm">0.00</span>
                      </div>
                      
                      <h3 className="text-lg font-bold text-gray-800">{course.title}</h3>
                      <p className="text-sm text-gray-500 mb-2">
                        Completed Lessons: {course.completedLessons} of {course.totalLessons} lesson
                      </p>

                      <Progress value={(course.completedLessons / course.totalLessons) * 100} className="h-2 bg-gray-100 mb-2" />
                      <div className="flex justify-end mb-4">
                        <span className="text-sm">{Math.round((course.completedLessons / course.totalLessons) * 100)}% Complete</span>
                      </div>

                      <div className="flex justify-end">
                        <Button 
                          className="bg-edmingle-primary hover:bg-edmingle-dark"
                          onClick={() => handleContinueLearning(course.id)}
                        >
                          Continue Learning
                        </Button>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="border-0 shadow-md p-8">
              <div className="text-center">
                <p className="mb-4 text-gray-500">You haven't enrolled in any courses yet.</p>
                <Button 
                  className="bg-edmingle-primary hover:bg-edmingle-dark"
                  onClick={() => navigate('/courses')}
                >
                  Browse Courses
                </Button>
              </div>
            </Card>
          )}
        </div>
        
        {/* Right Sidebar */}
        <div className="lg:col-span-1">
          {/* Upcoming Zoom Meetings */}
          <UpcomingMeetings />
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
