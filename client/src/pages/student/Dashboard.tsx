
import React, { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/contexts/AuthContext';
import { BookOpen, Award, Trophy, Calendar, Clock, Search, Users, ExternalLink, Play, ChevronRight } from 'lucide-react';
// Removed supabase import - using server API instead
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';

const Dashboard = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const firstName = user?.user_metadata?.first_name || 'Student';

  // Helper function to convert day number to day name
  const getDayName = (dayNumber: number) => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[dayNumber] || 'Unknown';
  };

  // Helper function to calculate time until next class
  const getTimeUntilClass = (classDate: Date) => {
    const now = new Date();
    const timeDiff = classDate.getTime() - now.getTime();
    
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

  // Helper function to get upcoming classes (next 3)
  const getUpcomingClasses = (schedules: any[]) => {
    if (!schedules || schedules.length === 0) return [];

    const now = new Date();
    const upcomingClasses = [];

    // Generate upcoming classes for the next 2 weeks
    for (let week = 0; week < 2; week++) {
      schedules.forEach(schedule => {
        // Create a modified schedule for the specific week
        const modifiedSchedule = { ...schedule };
        const classData = calculateNextClassDate([modifiedSchedule]);
        if (classData && classData.calculatedDate >= now) {
          // Adjust the date for the week offset
          const adjustedDate = new Date(classData.calculatedDate);
          adjustedDate.setDate(adjustedDate.getDate() + (week * 7));
          
          upcomingClasses.push({
            ...classData,
            calculatedDate: adjustedDate,
            formattedDate: adjustedDate.toLocaleDateString('en-US', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric'
            })
          });
        }
      });
    }

    // Sort by date and return next 3
    return upcomingClasses
      .sort((a, b) => a.calculatedDate.getTime() - b.calculatedDate.getTime())
      .slice(0, 3);
  };

  // Helper function to calculate next class date from schedule
  const calculateNextClassDate = (schedules: any[]) => {
    if (!schedules || schedules.length === 0) return null;

    const now = new Date();
    const currentDayOfWeek = now.getDay(); // 0 = Sunday, 1 = Monday, etc.
    const currentTime = now.toTimeString().slice(0, 5); // HH:MM format

    // Filter for upcoming classes (today after current time or future days)
    const upcomingClasses = schedules.filter(schedule => {
      const scheduleDay = schedule.day_of_week;
      const scheduleTime = schedule.start_time;
      
      // If it's a future day of the week
      if (scheduleDay > currentDayOfWeek) {
        return true;
      }
      
      // If it's today and the time is in the future
      if (scheduleDay === currentDayOfWeek && scheduleTime > currentTime) {
        return true;
      }
      
      return false;
    });

    // If no upcoming classes this week, get all classes for next week
    let classesToConsider = upcomingClasses;
    if (upcomingClasses.length === 0) {
      classesToConsider = schedules; // All classes for next week
    }

    if (classesToConsider.length === 0) return null;

    // Sort by day of week and time to get the next one
    classesToConsider.sort((a, b) => {
      if (a.day_of_week !== b.day_of_week) {
        return a.day_of_week - b.day_of_week;
      }
      return a.start_time.localeCompare(b.start_time);
    });

    const nextClassSchedule = classesToConsider[0];
    
    // Calculate the actual date for the next class
    const daysUntilNextClass = nextClassSchedule.day_of_week - currentDayOfWeek;
    const nextClassDate = new Date(now);
    const isNextWeek = upcomingClasses.length === 0; // If no classes this week, it's next week
    
    console.log('=== DATE CALCULATION DEBUG ===');
    console.log('Current day of week:', currentDayOfWeek, '(' + getDayName(currentDayOfWeek) + ')');
    console.log('Next class day of week:', nextClassSchedule.day_of_week, '(' + getDayName(nextClassSchedule.day_of_week) + ')');
    console.log('Days until next class:', daysUntilNextClass);
    console.log('Is next week:', isNextWeek);
    
    if (isNextWeek) {
      // All classes are next week, so we need to add 7 days plus the difference
      const daysToAdd = 7 + daysUntilNextClass;
      nextClassDate.setDate(now.getDate() + daysToAdd);
      console.log('Next week calculation: adding', daysToAdd, 'days');
    } else if (daysUntilNextClass > 0) {
      // Next class is later in the same week (e.g., today is Monday, class is Wednesday)
      nextClassDate.setDate(now.getDate() + daysUntilNextClass);
      console.log('Same week calculation: adding', daysUntilNextClass, 'days');
    } else if (daysUntilNextClass === 0) {
      // Next class is today (already filtered for future time)
      nextClassDate.setDate(now.getDate());
      console.log('Today calculation: same day');
    } else {
      // Next class is next week (e.g., today is Friday, class is Wednesday)
      // daysUntilNextClass is negative, so we add 7 + the negative number
      nextClassDate.setDate(now.getDate() + (7 + daysUntilNextClass));
      console.log('Next week calculation: adding', (7 + daysUntilNextClass), 'days');
    }
    
    console.log('Calculated next class date:', nextClassDate);
    console.log('=== END DATE CALCULATION DEBUG ===');

    return {
      ...nextClassSchedule,
      calculatedDate: nextClassDate,
      formattedDate: nextClassDate.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      })
    };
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
        const apiUrl = `${API_BASE_URL}/enrollment/student/my-enrollments`;
        console.log('Making API call to:', apiUrl);
        const response = await fetch(apiUrl, {
          method: 'GET',
          credentials: 'include', // Include cookies for authentication
          headers: {
            'Content-Type': 'application/json',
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
          
          // Process in-progress courses data
          const activeCourses = enrollments
            .filter((enrollment: any) => {
              // Filter out expired enrollments from active courses
              if (enrollment.status === 'inactive' || enrollment.payment_status === 'unpaid') {
                return false;
              }
              if (enrollment.expire_date) {
                const expireDate = new Date(enrollment.expire_date);
                const today = new Date();
                const expireDateOnly = new Date(expireDate.getFullYear(), expireDate.getMonth(), expireDate.getDate());
                const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
                if (expireDateOnly < todayOnly) {
                  return false;
                }
              }
              return enrollment.course_id && enrollment.status === 'active' && enrollment.payment_status === 'paid';
            })
            .map((enrollment: any) => {
              const course = enrollment.course_id;
              return {
                id: course._id || course.id,
                title: course.title,
                batchId: enrollment.batch_id?._id || enrollment.batch_id?.id,
                batchTitle: enrollment.batch_id?.title || 'Default Batch',
                enrollmentId: enrollment._id || enrollment.id,
                completedLessons: 0, // This would come from progress tracking
                totalLessons: 1,    // This would come from curriculum count
                imageUrl: course.image_url || course.imageUrl,
                description: course.description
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
        <Button 
          className="bg-edmingle-primary hover:bg-edmingle-dark text-white"
          onClick={() => navigate('/courses')}
        >
          <Search className="h-4 w-4 mr-2" />
          Browse Courses
        </Button>
      </div>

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
          {/* Upcoming Live Classes */}
          <Card className="border-0 shadow-lg mb-6">
            <CardContent className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-bold text-gray-800 flex items-center">
                  <Calendar className="h-5 w-5 text-edmingle-primary mr-2" />
                  Upcoming Live Classes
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
                      {getTimeUntilClass(nextClass.calculatedDate) && (
                        <div className="text-right">
                          <div className="text-xs text-edmingle-primary font-semibold">
                            {getTimeUntilClass(nextClass.calculatedDate)}
                          </div>
                          <div className="text-xs text-gray-500">until class</div>
                        </div>
                      )}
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
                    
                    {/* Join button */}
                    {nextClass.batch_id?.zoom_join_url && (
                      <Button 
                        size="sm" 
                        className="w-full text-xs font-medium bg-edmingle-primary hover:bg-edmingle-primary/90 text-white"
                        onClick={async () => {
                          try {
                            // Create attendance record
                            const token = localStorage.getItem('authToken');
                            const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.batch.createAttendance}`, {
                              method: 'POST',
                              headers: {
                                'Content-Type': 'application/json',
                                ...(token && { 'Authorization': `Bearer ${token}` }),
                              },
                              credentials: 'include',
                              body: JSON.stringify({ batch_id: nextClass.batch_id._id }),
                            });
                            
                            if (response.ok) {
                              // Open Zoom link after attendance is recorded
                              window.open(nextClass.batch_id.zoom_join_url, '_blank');
                            } else {
                              // Still open the link even if attendance fails
                              window.open(nextClass.batch_id.zoom_join_url, '_blank');
                            }
                          } catch (error) {
                            console.error('Error creating attendance:', error);
                            // Still open the link even if attendance fails
                            window.open(nextClass.batch_id.zoom_join_url, '_blank');
                          }
                        }}
                      >
                        <Play className="h-3 w-3 mr-1" />
                        Join Now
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
