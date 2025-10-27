import React, { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { Calendar, Clock, Users, ExternalLink, Play, ArrowLeft, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/lib/api-config';

const UpcomingClasses = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [upcomingClasses, setUpcomingClasses] = useState<any[]>([]);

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
    
    if (isNextWeek) {
      // All classes are next week, so we need to add 7 days plus the difference
      const daysToAdd = 7 + daysUntilNextClass;
      nextClassDate.setDate(now.getDate() + daysToAdd);
    } else if (daysUntilNextClass > 0) {
      // Next class is later in the same week (e.g., today is Monday, class is Wednesday)
      nextClassDate.setDate(now.getDate() + daysUntilNextClass);
    } else if (daysUntilNextClass === 0) {
      // Next class is today (already filtered for future time)
      nextClassDate.setDate(now.getDate());
    } else {
      // Next class is next week (e.g., today is Friday, class is Wednesday)
      // daysUntilNextClass is negative, so we add 7 + the negative number
      nextClassDate.setDate(now.getDate() + (7 + daysUntilNextClass));
    }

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

  // Helper function to get all upcoming classes
  const getAllUpcomingClasses = (schedules: any[]) => {
    if (!schedules || schedules.length === 0) return [];

    const now = new Date();
    const upcomingClasses = [];

    // Generate upcoming classes for the next 4 weeks
    for (let week = 0; week < 4; week++) {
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

    // Sort by date and return all upcoming classes
    return upcomingClasses
      .sort((a, b) => a.calculatedDate.getTime() - b.calculatedDate.getTime());
  };

  // Fetch upcoming classes
  useEffect(() => {
    if (authLoading || !user) {
      setLoading(false);
      return;
    }

    const fetchUpcomingClasses = async () => {
      try {
        setLoading(true);
        
        // Fetch student schedules data
        const schedulesResponse = await fetch(`${API_BASE_URL}/batch/student/schedules`, {
          method: 'GET',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
        });

        if (schedulesResponse.ok) {
          const schedulesResult = await schedulesResponse.json();
          
          if (schedulesResult.status === 200 && schedulesResult.data) {
            const schedules = schedulesResult.data.schedules || [];
            
            // Calculate all upcoming classes
            const upcomingClassesData = getAllUpcomingClasses(schedules);
            setUpcomingClasses(upcomingClassesData);
          }
        } else {
          console.error('Failed to fetch schedules:', schedulesResponse.status);
          toast.error('Failed to load upcoming classes');
        }
      } catch (error) {
        console.error('Error fetching upcoming classes:', error);
        toast.error('Failed to load upcoming classes');
      } finally {
        setLoading(false);
      }
    };

    fetchUpcomingClasses();
  }, [user, authLoading]);

  // Show loading state
  if (authLoading || loading) {
    return (
      <div className="container p-6 max-w-6xl">
        <div className="flex items-center justify-center h-64">
          <p>Loading upcoming classes...</p>
        </div>
      </div>
    );
  }

  // Show message if user is not authenticated
  if (!user) {
    return (
      <div className="container p-6 max-w-6xl">
        <div className="flex items-center justify-center h-64">
          <p>Please log in to view your upcoming classes.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container p-6 max-w-6xl">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center">
          <Button 
            variant="ghost" 
            size="sm"
            onClick={() => navigate('/student/dashboard')}
            className="mr-4"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Dashboard
          </Button>
          <h1 className="text-2xl font-bold text-gray-800">Upcoming Live Classes</h1>
        </div>
        <div className="text-sm text-gray-500">
          {upcomingClasses.length} upcoming classes
        </div>
      </div>

      {/* Classes List */}
      {upcomingClasses.length > 0 ? (
        <div className="space-y-6">
          {upcomingClasses.map((classData, index) => {
            const timeUntil = getTimeUntilClass(classData.calculatedDate);
            const isNextClass = index === 0;
            
            return (
              <Card 
                key={`upcoming-${classData._id}-${index}`}
                className={`border-0 shadow-md hover:shadow-lg transition-all duration-200 ${
                  isNextClass ? 'ring-2 ring-edmingle-primary/20' : ''
                }`}
              >
                <CardContent className="p-6">
                  <div className="space-y-4">
                    {/* Header with course title and badges */}
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                      <div className="flex-1">
                        <h3 className="text-lg font-semibold text-gray-800 mb-3">
                          {classData.batch_id?.course_id?.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm bg-edmingle-primary text-white px-3 py-1 rounded-full font-medium">
                            {classData.batch_id?.title}
                          </span>
                          {isNextClass && (
                            <span className="text-sm bg-green-100 text-green-800 px-3 py-1 rounded-full font-medium">
                              Next Class
                            </span>
                          )}
                        </div>
                      </div>
                      
                      {/* Time until class - moved to separate section */}
                      {timeUntil && (
                        <div className="text-center sm:text-right bg-edmingle-primary/5 p-3 rounded-lg">
                          <div className="text-xl font-bold text-edmingle-primary">
                            {timeUntil}
                          </div>
                          <div className="text-sm text-gray-600">until class</div>
                        </div>
                      )}
                    </div>
                    
                    {/* Class details grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="flex items-center text-sm text-gray-600">
                        <Calendar className="h-4 w-4 mr-2 text-edmingle-primary flex-shrink-0" />
                        <span className="font-medium">{classData.formattedDate}</span>
                      </div>
                      
                      <div className="flex items-center text-sm text-gray-600">
                        <Clock className="h-4 w-4 mr-2 text-edmingle-primary flex-shrink-0" />
                        <span className="font-medium">{classData.start_time} - {classData.end_time}</span>
                      </div>
                      
                      <div className="flex items-center text-sm text-gray-600">
                        <Users className="h-4 w-4 mr-2 text-edmingle-primary flex-shrink-0" />
                        <span className="font-medium">{getDayName(classData.day_of_week)}</span>
                      </div>
                    </div>
                    
                    {/* Join button - now in its own row */}
                    {classData.batch_id?.zoom_join_url && (
                      <div className="flex justify-center sm:justify-end pt-2">
                        <Button 
                          size="sm" 
                          disabled={!isNextClass}
                          className={`font-medium px-6 ${
                            isNextClass 
                              ? 'bg-edmingle-primary hover:bg-edmingle-primary/90 text-white' 
                              : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                          }`}
                          onClick={() => {
                            if (isNextClass) {
                              window.open(classData.batch_id.zoom_join_url, '_blank');
                            }
                          }}
                          title={!isNextClass ? 'Only the next class can be joined' : ''}
                        >
                          <Play className="h-4 w-4 mr-2" />
                          {isNextClass ? 'Join Now' : 'Join Class'}
                          <ExternalLink className="h-4 w-4 ml-2" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="p-12 text-center">
            <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <Calendar className="h-10 w-10 text-gray-400" />
            </div>
            <h3 className="text-lg font-semibold text-gray-800 mb-2">No upcoming classes scheduled</h3>
            <p className="text-gray-500 mb-6">You don't have any upcoming live classes at the moment.</p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button 
                onClick={() => navigate('/student/dashboard')}
                className="bg-edmingle-primary hover:bg-edmingle-primary/90 text-white"
              >
                Back to Dashboard
              </Button>
              <Button 
                variant="outline"
                onClick={() => navigate('/courses')}
              >
                Browse Courses
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default UpcomingClasses;

