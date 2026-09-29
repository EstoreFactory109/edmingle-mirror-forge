import React, { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { Calendar, Clock, Users, ExternalLink, Play, ArrowLeft, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';
import {
  getCurrentISTTime,
  getCurrentISTDayOfWeek,
  createISTDateWithOffset,
  getNowIST,
  formatDateForDisplay
} from '@/utils/istTimeUtils';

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

  // Helper function to check if meeting is within 15 minutes of starting (in IST)
  const canJoinMeeting = (classDate: Date) => {
    const nowIST = getNowIST(); // Current time in IST
    const timeDiff = classDate.getTime() - nowIST.getTime();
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

  // Helper function to get all upcoming classes (using IST)
  const getAllUpcomingClasses = (schedules: any[]) => {
    if (!schedules || schedules.length === 0) return [];

    const nowIST = getNowIST(); // Current time in IST
    const upcomingClasses: any[] = [];

    // Generate upcoming classes for the next 4 weeks
    for (let week = 0; week < 4; week++) {
      schedules.forEach(schedule => {
        const classData = calculateScheduleDateTime(schedule, week);
        // Only include if the class is in the future (in IST)
        if (classData.calculatedDate > nowIST) {
          upcomingClasses.push(classData);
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
            ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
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
      <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
        <div className="flex items-center justify-center h-64">
          <p>Loading upcoming classes...</p>
        </div>
      </div>
    );
  }

  // Show message if user is not authenticated
  if (!user) {
    return (
      <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
        <div className="flex items-center justify-center h-64">
          <p>Please log in to view your upcoming classes.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
          <Button 
            variant="ghost" 
            size="sm"
            onClick={() => navigate('/student/dashboard')}
            className="w-fit shrink-0 self-start"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Dashboard
          </Button>
          <h1 className="text-xl font-bold text-gray-800 break-words sm:text-2xl">Upcoming Guided Classes</h1>
        </div>
        <div className="shrink-0 text-sm text-gray-500">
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
                    
                    {/* Join button - only show within 15 minutes of meeting start */}
                    {classData.batch_id?.zoom_join_url && canJoinMeeting(classData.calculatedDate) && (
                      <div className="flex justify-center sm:justify-end pt-2">
                        <Button 
                          size="sm" 
                          className="font-medium px-6 bg-edmingle-primary hover:bg-edmingle-primary/90 text-white"
                          onClick={() => {
                            window.open(classData.batch_id.zoom_join_url, '_blank');
                          }}
                        >
                          <Play className="h-4 w-4 mr-2" />
                          Join Now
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
            <p className="text-gray-500 mb-6">You don't have any upcoming guided classes at the moment.</p>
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

