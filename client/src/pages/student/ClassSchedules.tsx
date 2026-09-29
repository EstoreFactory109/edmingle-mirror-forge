import React, { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Calendar, Clock, Users, ExternalLink } from 'lucide-react';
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

// Helper function to calculate class date from schedule (in IST)
// weekOffset: 0 = this week or next occurrence, positive = future weeks, negative = past weeks
const calculateClassDate = (schedule: any, weekOffset: number = 0) => {
  const now = new Date(); // Base date for calculations
  const currentISTDayOfWeek = getCurrentISTDayOfWeek(); // Day of week in IST
  const currentISTTime = getCurrentISTTime(); // Time in IST (HH:MM)
  
  const scheduleDay = schedule.day_of_week;
  const scheduleTime = schedule.start_time || '00:00';
  
  // Parse the schedule time (this is in IST)
  const [hours, minutes] = scheduleTime.split(':').map(Number);
  
  // Calculate days until this schedule day (in IST)
  let daysUntil = scheduleDay - currentISTDayOfWeek;
  
  if (weekOffset === 0) {
    // For current week: if the day has passed in IST, or it's today but time has passed in IST, move to next week
    if (daysUntil < 0 || (daysUntil === 0 && scheduleTime <= currentISTTime)) {
      daysUntil += 7;
    }
  } else if (weekOffset > 0) {
    // For future weeks
    if (daysUntil < 0) {
      daysUntil += 7;
    }
    daysUntil += (weekOffset * 7);
  } else {
    // For past weeks (negative weekOffset)
    if (daysUntil > 0) {
      daysUntil -= 7;
    }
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

const ClassSchedules = () => {
  const [loading, setLoading] = useState(true);
  const [schedules, setSchedules] = useState<any[]>([]);

  // Fetch student schedules
  useEffect(() => {
    const fetchSchedules = async () => {
      try {
        setLoading(true);
        console.log('Fetching schedules...');
        
        const response = await fetch(`${API_BASE_URL}/batch/student/schedules`, {
          method: 'GET',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
          },
        });

        if (response.ok) {
          const result = await response.json();
          console.log('Schedules API response:', result);
          
          if (result.status === 200 && result.data) {
            const schedulesData = result.data.schedules || [];
            console.log('Found schedules:', schedulesData.length);
            setSchedules(schedulesData);
          }
        } else {
          console.error('Failed to fetch schedules:', response.status);
          toast.error('Failed to load class schedules');
        }
      } catch (error) {
        console.error('Error fetching schedules:', error);
        toast.error('Failed to load class schedules');
      } finally {
        setLoading(false);
      }
    };

    fetchSchedules();
  }, []);

  // Generate upcoming classes (next 2 weeks) - using IST
  const getUpcomingClasses = () => {
    if (!schedules.length) return [];
    
    const upcomingClasses = [];
    const nowIST = getNowIST(); // Current time in IST
    
    for (let week = 0; week < 2; week++) {
      schedules.forEach(schedule => {
        const classData = calculateClassDate(schedule, week);
        if (classData.calculatedDate >= nowIST) {
          upcomingClasses.push(classData);
        }
      });
    }
    
    return upcomingClasses.sort((a, b) => a.calculatedDate.getTime() - b.calculatedDate.getTime());
  };

  // Generate past classes (last 2 weeks) - using IST
  const getPastClasses = () => {
    if (!schedules.length) return [];
    
    const pastClasses = [];
    const nowIST = getNowIST(); // Current time in IST
    
    for (let week = -2; week < 0; week++) {
      schedules.forEach(schedule => {
        const classData = calculateClassDate(schedule, week);
        if (classData.calculatedDate < nowIST) {
          pastClasses.push(classData);
        }
      });
    }
    
    return pastClasses.sort((a, b) => b.calculatedDate.getTime() - a.calculatedDate.getTime());
  };

  // Combine all classes and sort by date - using IST
  const getAllClasses = () => {
    const upcomingClasses = getUpcomingClasses();
    const pastClasses = getPastClasses();
    const allClasses = [...upcomingClasses, ...pastClasses];
    const nowIST = getNowIST(); // Current time in IST
    
    return allClasses.sort((a, b) => {
      // Upcoming classes first, then past classes
      const aIsUpcoming = a.calculatedDate >= nowIST;
      const bIsUpcoming = b.calculatedDate >= nowIST;
      
      if (aIsUpcoming && !bIsUpcoming) return -1;
      if (!aIsUpcoming && bIsUpcoming) return 1;
      
      // Within each group, sort by date
      if (aIsUpcoming && bIsUpcoming) {
        return a.calculatedDate.getTime() - b.calculatedDate.getTime();
      } else {
        return b.calculatedDate.getTime() - a.calculatedDate.getTime();
      }
    });
  };

  const allClasses = getAllClasses();
  const upcomingClasses = getUpcomingClasses();
  const pastClasses = getPastClasses();

  return (
    <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Class Schedules</h1>
        <p className="text-gray-600">View your upcoming and past guided classes</p>
      </div>

      {loading ? (
        <div className="space-y-6">
          {[...Array(5)].map((_, i) => (
            <Card key={i}>
              <CardContent className="p-6">
                <div className="flex flex-col space-y-3">
                  <Skeleton className="h-8 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-10 w-1/4 ml-auto" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : allClasses.length > 0 ? (
        <div className="space-y-6">
          {allClasses.map((classData, index) => {
            const nowIST = getNowIST(); // Current time in IST
            const isUpcoming = classData.calculatedDate >= nowIST;
            
            return (
              <Card 
                key={`class-${classData._id}-${index}`} 
                className={`border-0 shadow-md transition-shadow duration-200 ${
                  isUpcoming 
                    ? 'hover:shadow-lg' 
                    : 'opacity-75'
                }`}
              >
                <CardContent className="p-6">
                  <div className="flex flex-col md:flex-row md:items-center justify-between">
                    <div className="flex-1 mb-4 md:mb-0">
                      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <h3 className={`text-lg font-semibold ${
                          isUpcoming ? 'text-gray-800' : 'text-gray-600'
                        }`}>
                          {classData.batch_id?.course_id?.title}
                        </h3>
                        <div className="flex items-center gap-2">
                          <span className={`text-xs px-3 py-1 rounded-full font-medium ${
                            isUpcoming 
                              ? 'bg-edmingle-primary text-white' 
                              : 'bg-gray-400 text-white'
                          }`}>
                            {classData.batch_id?.title}
                          </span>
                          {isUpcoming && (
                            <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full font-medium">
                              Upcoming
                            </span>
                          )}
                        </div>
                      </div>
                      
                      <div className="space-y-2">
                        <div className={`flex items-center text-sm ${
                          isUpcoming ? 'text-gray-600' : 'text-gray-500'
                        }`}>
                          <Calendar className={`h-4 w-4 mr-2 ${
                            isUpcoming ? 'text-edmingle-primary' : 'text-gray-400'
                          }`} />
                          <span className="font-medium">{classData.formattedDate}</span>
                        </div>
                        
                        <div className={`flex items-center text-sm ${
                          isUpcoming ? 'text-gray-600' : 'text-gray-500'
                        }`}>
                          <Clock className={`h-4 w-4 mr-2 ${
                            isUpcoming ? 'text-edmingle-primary' : 'text-gray-400'
                          }`} />
                          <span className="font-medium">{classData.start_time} - {classData.end_time}</span>
                        </div>
                        
                        <div className={`flex items-center text-sm ${
                          isUpcoming ? 'text-gray-600' : 'text-gray-500'
                        }`}>
                          <Users className={`h-4 w-4 mr-2 ${
                            isUpcoming ? 'text-edmingle-primary' : 'text-gray-400'
                          }`} />
                          <span className="font-medium">{getDayName(classData.day_of_week)}</span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex flex-col sm:flex-row gap-2">
                      {isUpcoming && classData.batch_id?.zoom_join_url && canJoinMeeting(classData.calculatedDate) ? (
                        <Button 
                          size="sm" 
                          className="bg-edmingle-primary hover:bg-edmingle-primary/90 text-white font-medium"
                          onClick={() => window.open(classData.batch_id.zoom_join_url, '_blank')}
                        >
                          Join Class
                          <ExternalLink className="h-4 w-4 ml-2" />
                        </Button>
                      ) : (
                        <Button 
                          size="sm" 
                          variant="outline"
                          className="text-gray-500 border-gray-300"
                          disabled
                        >
                          {isUpcoming ? 'Class Not Available' : 'Class Completed'}
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="p-6 text-center">
            <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Calendar className="h-8 w-8 text-gray-400" />
            </div>
            <p className="text-gray-500 font-medium">No classes scheduled</p>
            <p className="text-gray-400 text-sm mt-1">Check back later for new classes</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default ClassSchedules;
