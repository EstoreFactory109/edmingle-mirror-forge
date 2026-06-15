
import React, { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { BookOpen, Award, Trophy, Calendar, Clock, Search, Users, ExternalLink, Play, ChevronRight } from 'lucide-react';
// Removed supabase import - using server API instead
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';
import {
  getCurrentISTTime,
  getCurrentISTDayOfWeek,
  createISTDate,
  createISTDateWithOffset,
  getNowIST,
  formatDateForDisplay
} from '@/utils/istTimeUtils';

const Dashboard = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const firstName = user?.user_metadata?.first_name || 'Student';

  // Helper function to convert day number to day name
  const getDayName = (dayNumber: number) => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[dayNumber] || 'Unknown';
  };

  // Helper function to check if a class is currently ongoing (in IST)
  const isClassOngoing = (classData: any) => {
    if (!classData.start_time || !classData.end_time) return false;
    
    const nowIST = getNowIST(); // Current time in IST
    const startDate = classData.calculatedDate; // Already in IST
    const [endHours, endMinutes] = classData.end_time.split(':').map(Number);
    
    // Create end date in IST using the same base date as start
    const endDate = createISTDate(startDate, endHours, endMinutes);
    
    // Class is ongoing if current IST time is between start and end time
    return nowIST >= startDate && nowIST <= endDate;
  };

  // Helper function to check if meeting is within 15 minutes of starting or is ongoing (in IST)
  const canJoinMeeting = (classData: any) => {
    // If class is ongoing, allow joining
    if (isClassOngoing(classData)) {
      return true;
    }
    
    const nowIST = getNowIST(); // Current time in IST
    const timeDiff = classData.calculatedDate.getTime() - nowIST.getTime();
    const fifteenMinutesInMs = 15 * 60 * 1000; // 15 minutes in milliseconds
    
    // Return true if meeting is within 15 minutes (and not in the past)
    return timeDiff >= 0 && timeDiff <= fifteenMinutesInMs;
  };

  // Helper function to calculate time until next class (using IST)
  const getTimeUntilClass = (classDate: Date) => {
    const nowIST = getNowIST(); // Current time in IST
    const timeDiff = classDate.getTime() - nowIST.getTime();
    
    if (timeDiff <= 0) return null;
    
    const days = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((timeDiff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((timeDiff % (1000 * 60 * 60)) / (1000 * 60));
    
    if (days > 0) {
      return `${days}d ${hours}h`;
    } else if (hours > 0) {
      return `${hours}h ${minutes}m`;
    } else {
      return `${minutes}m`;
    }
  };

  // Helper function to calculate the exact date and time for a schedule (in IST)
  // weekOffset: 0 = this week or next occurrence, 1 = next week, etc.
  const calculateScheduleDateTime = (schedule: any, weekOffset: number = 0) => {
    const now = new Date(); // Base date for calculations
    const currentISTDayOfWeek = getCurrentISTDayOfWeek(); // Day of week in IST
    const currentISTTime = getCurrentISTTime(); // Time in IST (HH:MM)
    
    const scheduleDay = schedule.day_of_week;
    const scheduleTime = schedule.start_time || '00:00';
    
    // Parse the schedule time (this is in IST)
    const [hours, minutes] = scheduleTime.split(':').map(Number);
    
    // Calculate days until this schedule day (in IST)
    let daysUntil = scheduleDay - currentISTDayOfWeek;
    
    // If weekOffset is 0, we need to find the next occurrence
    if (weekOffset === 0) {
      // If the day has passed this week in IST, or it's today but time has passed in IST, move to next week
      if (daysUntil < 0 || (daysUntil === 0 && scheduleTime <= currentISTTime)) {
        daysUntil += 7;
      }
    } else {
      // For future weeks, always add the full week offset
      // First, get to the schedule day in the current week context
      if (daysUntil < 0) {
        daysUntil += 7;
      }
      // Then add the additional weeks
      daysUntil += (weekOffset * 7);
    }
    
    // Create the class date in IST
    const classDate = createISTDateWithOffset(now, daysUntil, hours, minutes);
    
    return {
      ...schedule,
      calculatedDate: classDate, // This is a Date object representing IST time
      formattedDate: formatDateForDisplay(classDate), // Display in user's timezone
      formattedTime: scheduleTime
    };
  };

  // Helper function to get upcoming classes (next 3) - using IST
  const getUpcomingClasses = (schedules: any[]) => {
    if (!schedules || schedules.length === 0) return [];

    const nowIST = getNowIST(); // Current time in IST
    const upcomingClasses: any[] = [];

    // Generate upcoming classes for the next 2 weeks
    for (let week = 0; week < 2; week++) {
      schedules.forEach(schedule => {
        const classData = calculateScheduleDateTime(schedule, week);
        // Only include if the class is in the future (in IST)
        if (classData.calculatedDate > nowIST) {
          upcomingClasses.push(classData);
        }
      });
    }

    // Sort by date and return next 3
    return upcomingClasses
      .sort((a, b) => a.calculatedDate.getTime() - b.calculatedDate.getTime())
      .slice(0, 3);
  };

  // Helper function to calculate next class date from schedules (including ongoing classes) - using IST
  const calculateNextClassDate = (schedules: any[]) => {
    if (!schedules || schedules.length === 0) return null;

    const now = new Date(); // Base date
    const nowIST = getNowIST(); // Current time in IST
    const currentISTDayOfWeek = getCurrentISTDayOfWeek(); // Day of week in IST
    
    // First, check for ongoing classes today in IST
    const ongoingClasses: any[] = [];
    schedules.forEach(schedule => {
      // Check if this schedule is for today in IST
      if (schedule.day_of_week === currentISTDayOfWeek && schedule.start_time && schedule.end_time) {
        const [startHours, startMinutes] = schedule.start_time.split(':').map(Number);
        const [endHours, endMinutes] = schedule.end_time.split(':').map(Number);
        
        // Create start and end dates in IST
        const startDate = createISTDate(now, startHours, startMinutes);
        const endDate = createISTDate(now, endHours, endMinutes);
        
        // If class is currently ongoing in IST (started but not ended)
        if (nowIST >= startDate && nowIST <= endDate) {
          const classData = calculateScheduleDateTime(schedule, 0);
          // Adjust calculatedDate to today's start time in IST
          classData.calculatedDate = startDate;
          ongoingClasses.push(classData);
        }
      }
    });
    
    // If there's an ongoing class, return it
    if (ongoingClasses.length > 0) {
      return ongoingClasses[0];
    }
    
    // Otherwise, calculate the next occurrence for each schedule
    const nextOccurrences = schedules.map(schedule => calculateScheduleDateTime(schedule, 0));
    
    // Filter to only future classes (in IST) and sort by date
    const futureClasses = nextOccurrences
      .filter(c => c.calculatedDate > nowIST)
      .sort((a, b) => a.calculatedDate.getTime() - b.calculatedDate.getTime());
    
    return futureClasses.length > 0 ? futureClasses[0] : null;
  };
  const [loading, setLoading] = useState(true);
  const [courseStats, setCourseStats] = useState({
    enrolled: 0,
    active: 0,
    completed: 0
  });
  const [inProgressCourses, setInProgressCourses] = useState<any[]>([]);
  const [nextClass, setNextClass] = useState<any>(null);
  const [allSchedules, setAllSchedules] = useState<any[]>([]);
  const [upcomingClasses, setUpcomingClasses] = useState<any[]>([]);
  const [imageErrors, setImageErrors] = useState<Set<string>>(new Set());
  

  // Remove mandatory info check - let students access their dashboard directly

  // Fetch user's enrolled courses from server API
  useEffect(() => {
    // Don't fetch if auth is still loading or user is not authenticated
    if (authLoading || !user) {
      setLoading(false);
      return;
    }

    const fetchStudentData = async () => {
      try {
        setLoading(true);
        
        console.log('=== DASHBOARD DEBUG START ===');
        console.log('Fetching dashboard data for user:', user.id);
        console.log('User object:', user);
        console.log('User keys:', Object.keys(user));
        console.log('User id type:', typeof user.id);
        console.log('User id value:', user.id);
        
        // Check if we have authentication cookies
        console.log('Document cookies:', document.cookie);

        // Fetch enrollments for the current user from server API
        // Using /student/enrolled-courses which includes image_url in the response
        const apiUrl = `${API_BASE_URL}/student/enrolled-courses`;
        console.log('Making API call to:', apiUrl);
        const response = await fetch(apiUrl, {
          method: 'GET',
          credentials: 'include', // Include cookies for authentication
          headers: {
            'Content-Type': 'application/json',
            ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
          },
        });

        console.log('API Response status:', response.status);
        console.log('API Response ok:', response.ok);

        if (!response.ok) {
          const errorText = await response.text();
          console.error('API Error Response:', errorText);
          throw new Error(`HTTP error! status: ${response.status}, message: ${errorText}`);
        }

        const result = await response.json();
        console.log('Dashboard enrollments API response:', result);

        if (result.status === 200 && result.data) {
          const enrollments = result.data.enrollments || [];
          const totalCount = result.data.totalCount || 0;
          
          console.log('=== ENROLLMENT COUNT DEBUG ===');
          console.log('Number of enrolled courses:', totalCount);
          console.log('Enrollments data:', enrollments);
          console.log('=== END ENROLLMENT COUNT DEBUG ===');

          // Calculate statistics
          const enrolled = totalCount;
          const active = enrollments.filter((e: any) => e.status === 'active').length;
          const completed = enrollments.filter((e: any) => e.status === 'completed').length;
          
          setCourseStats({
            enrolled,
            active,
            completed
          });
          
          // Process in-progress courses data - keep enrollment structure like EnrolledCourses page
          const activeCourses = enrollments
            .filter((enrollment: any) => {
              if (!enrollment.course_id) return false;
              // Date expiry applies to everyone (including trials).
              if (enrollment.expire_date) {
                const expireDate = new Date(enrollment.expire_date);
                const today = new Date();
                const expireDateOnly = new Date(expireDate.getFullYear(), expireDate.getMonth(), expireDate.getDate());
                const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
                if (expireDateOnly < todayOnly) {
                  return false;
                }
              }
              // An active free trial (unpaid by design) counts as in-progress.
              if (enrollment.is_trial) {
                return enrollment.status === 'active';
              }
              // Paid courses: must be active and paid.
              if (enrollment.status === 'inactive' || enrollment.payment_status === 'unpaid') {
                return false;
              }
              return enrollment.status === 'active' && enrollment.payment_status === 'paid';
            })
            .map((enrollment: any) => {
              // Keep the enrollment structure and access course_id directly (same as EnrolledCourses)
              return {
                id: enrollment.course_id?._id || enrollment.course_id?.id,
                title: enrollment.course_id?.title,
                batchId: enrollment.batch_id?._id || enrollment.batch_id?.id,
                batchTitle: enrollment.batch_id?.title || 'Default Batch',
                enrollmentId: enrollment._id || enrollment.id,
                completedLessons: 0, // This would come from progress tracking
                totalLessons: 1,    // This would come from curriculum count
                // Access image_url the same way as EnrolledCourses page
                course_id: enrollment.course_id, // Keep full course_id object
                description: enrollment.course_id?.description
              };
            });
          
          console.log('Processed active courses:', activeCourses);
          setInProgressCourses(activeCourses);
        } else {
          console.error('API response indicates failure:', result.message);
          console.log('Full API response:', result);
          toast.error('Failed to load your courses');
        }

        // Fetch student schedules data
        console.log('Fetching student schedules data...');
        try {
          const schedulesResponse = await fetch(`${API_BASE_URL}/batch/student/schedules`, {
            method: 'GET',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
            },
          });

          if (schedulesResponse.ok) {
            const schedulesResult = await schedulesResponse.json();
            console.log('Schedules API response:', schedulesResult);
            
            if (schedulesResult.status === 200 && schedulesResult.data) {
              const schedules = schedulesResult.data.schedules || [];
              console.log('=== SCHEDULES DEBUG ===');
              console.log('Found schedules:', schedules.length);
              console.log('Schedules data:', schedules);
              
              // Store all schedules
              setAllSchedules(schedules);
              
              // Calculate next class from schedules
              const nextClassData = calculateNextClassDate(schedules);
              console.log('Calculated next class:', nextClassData);
              
              // Calculate upcoming classes (next 3)
              const upcomingClassesData = getUpcomingClasses(schedules);
              console.log('Upcoming classes:', upcomingClassesData);
              console.log('=== END SCHEDULES DEBUG ===');
              
              setNextClass(nextClassData);
              setUpcomingClasses(upcomingClassesData);
            }
          } else {
            console.error('Failed to fetch schedules:', schedulesResponse.status);
          }
        } catch (schedulesError) {
          console.error('Error fetching schedules:', schedulesError);
        }

      } catch (error) {
        console.error('=== ERROR IN FETCH STUDENT DATA ===');
        console.error('Error fetching student data:', error);
        console.error('Error details:', error);
        toast.error('Failed to load dashboard data');
      } finally {
        setLoading(false);
        console.log('=== DASHBOARD DEBUG END ===');
      }
    };

    fetchStudentData();
  }, [user, authLoading]);

  // Show loading state while auth is loading
  if (authLoading) {
    return (
      <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
        <div className="flex items-center justify-center h-64">
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  // Show message if user is not authenticated (shouldn't happen due to layout protection)
  if (!user) {
    return (
      <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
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

  return (
    <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-bold text-gray-800 break-words sm:text-2xl">Welcome back, {firstName}!</h1>
        <Button 
          className="w-full shrink-0 bg-edmingle-primary hover:bg-edmingle-dark text-white sm:w-auto"
          onClick={() => navigate('/courses')}
        >
          <Search className="h-4 w-4 mr-2" />
          Browse Courses
        </Button>
      </div>

      {/* Dashboard Layout - Two Columns on larger screens */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          {/* Course Statistics */}
          <h2 className="text-xl font-bold mb-4 text-gray-800">Course Statistics</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-10">
            <Card className="border-0 shadow-md hover:shadow-lg transition-shadow duration-200">
              <CardContent className="p-6 flex flex-col items-center">
                <div className="w-16 h-16 bg-edmingle-light rounded-full flex items-center justify-center mb-4">
                  <BookOpen className="h-8 w-8 text-edmingle-primary" />
                </div>
                <h2 className="text-4xl font-bold text-edmingle-primary">{courseStats.enrolled}</h2>
                <p className="text-center text-gray-500 font-medium">Enrolled Courses</p>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-md hover:shadow-lg transition-shadow duration-200">
              <CardContent className="p-6 flex flex-col items-center">
                <div className="w-16 h-16 bg-edmingle-light rounded-full flex items-center justify-center mb-4">
                  <Award className="h-8 w-8 text-edmingle-primary" />
                </div>
                <h2 className="text-4xl font-bold text-edmingle-primary">{courseStats.active}</h2>
                <p className="text-center text-gray-500 font-medium">Active Courses</p>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-md hover:shadow-lg transition-shadow duration-200">
              <CardContent className="p-6 flex flex-col items-center">
                <div className="w-16 h-16 bg-edmingle-light rounded-full flex items-center justify-center mb-4">
                  <Trophy className="h-8 w-8 text-edmingle-primary" />
                </div>
                <h2 className="text-4xl font-bold text-edmingle-primary">{courseStats.completed}</h2>
                <p className="text-center text-gray-500 font-medium">Completed Courses</p>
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
                    <div className="bg-gray-100 h-44 md:h-full flex items-center justify-center overflow-hidden">
                      {course.course_id?.image_url ? (
                        <img 
                          src={course.course_id.image_url}
                          alt={course.title} 
                          className="object-cover h-full w-full"
                          onError={(e) => {
                            console.error('Image failed to load for course:', course.title, 'URL:', course.course_id?.image_url);
                            setImageErrors(prev => new Set(prev).add(course.id));
                            e.currentTarget.style.display = 'none';
                          }}
                          onLoad={() => {
                            console.log('Image loaded successfully for course:', course.title, 'URL:', course.course_id?.image_url);
                          }}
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
                      <h3 className="text-lg font-bold text-gray-800 mb-4">{course.title}</h3>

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
          {/* Upcoming Live Classes */}
          <Card className="border-0 shadow-lg mb-6">
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-bold text-gray-800 flex items-center">
                  <Calendar className="h-5 w-5 text-edmingle-primary mr-2" />
                  Live Classes
                </h3>
                {upcomingClasses.length > 0 && (
                  <Button 
                    variant="ghost" 
                    size="sm"
                    onClick={() => navigate('/student/upcoming-classes')}
                    className="text-edmingle-primary hover:text-edmingle-dark text-xs"
                  >
                    View All
                    <ChevronRight className="h-3 w-3 ml-1" />
                  </Button>
                )}
              </div>
              
              {nextClass ? (
                <div className="space-y-4">
                  <div className="bg-gradient-to-r from-edmingle-primary/5 to-edmingle-light rounded-lg p-4 border border-edmingle-primary/30 transition-all duration-200 hover:shadow-md">
                    {/* Header with course title and batch */}
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <h4 className="font-semibold text-gray-800 text-sm leading-tight mb-1">
                          {nextClass.batch_id?.course_id?.title}
                        </h4>
                        <span className="text-xs bg-edmingle-primary text-white px-2 py-1 rounded-full font-medium">
                          {nextClass.batch_id?.title}
                        </span>
                      </div>
                      {isClassOngoing(nextClass) ? (
                        <div className="text-right">
                          <div className="text-xs bg-green-500 text-white px-2 py-1 rounded-full font-semibold animate-pulse">
                            Live Now
                          </div>
                        </div>
                      ) : getTimeUntilClass(nextClass.calculatedDate) ? (
                        <div className="text-right">
                          <div className="text-xs text-edmingle-primary font-semibold">
                            {getTimeUntilClass(nextClass.calculatedDate)}
                          </div>
                          <div className="text-xs text-gray-500">until class</div>
                        </div>
                      ) : null}
                    </div>
                    
                    {/* Class details */}
                    <div className="space-y-2 mb-3">
                      <div className="flex items-center text-xs text-gray-600">
                        <Calendar className="h-3 w-3 mr-2 text-edmingle-primary" />
                        <span className="font-medium">{nextClass.formattedDate}</span>
                      </div>
                      
                      <div className="flex items-center text-xs text-gray-600">
                        <Clock className="h-3 w-3 mr-2 text-edmingle-primary" />
                        <span className="font-medium">{nextClass.start_time} - {nextClass.end_time}</span>
                      </div>
                      
                      <div className="flex items-center text-xs text-gray-600">
                        <Users className="h-3 w-3 mr-2 text-edmingle-primary" />
                        <span className="font-medium">{getDayName(nextClass.day_of_week)}</span>
                      </div>
                    </div>
                    
                    {/* Join button - show if within 15 minutes of start or if ongoing */}
                    {nextClass.batch_id?.zoom_join_url && canJoinMeeting(nextClass) && (
                      <Button 
                        size="sm" 
                        className={`w-full text-xs font-medium ${
                          isClassOngoing(nextClass)
                            ? 'bg-green-600 hover:bg-green-700 text-white'
                            : 'bg-edmingle-primary hover:bg-edmingle-primary/90 text-white'
                        }`}
                        onClick={() => window.open(nextClass.batch_id.zoom_join_url, '_blank')}
                      >
                        <Play className="h-3 w-3 mr-1" />
                        {isClassOngoing(nextClass) ? 'Join Live Class' : 'Join Now'}
                        <ExternalLink className="h-3 w-3 ml-1" />
                      </Button>
                    )}
                  </div>
                  
                  {/* View all classes link */}
                  {upcomingClasses.length > 1 && (
                    <div className="pt-2">
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="w-full text-xs border-edmingle-primary text-edmingle-primary hover:bg-edmingle-primary hover:text-white"
                        onClick={() => navigate('/student/upcoming-classes')}
                      >
                        View All Upcoming Classes ({upcomingClasses.length})
                        <ChevronRight className="h-3 w-3 ml-1" />
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-8">
                  <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Calendar className="h-8 w-8 text-gray-400" />
                  </div>
                  <p className="text-gray-500 text-sm font-medium">No upcoming classes scheduled</p>
                  <p className="text-gray-400 text-xs mt-1">Check back later for new classes</p>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    className="mt-4 text-xs"
                    onClick={() => navigate('/student/upcoming-classes')}
                  >
                    View Class Schedules
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
