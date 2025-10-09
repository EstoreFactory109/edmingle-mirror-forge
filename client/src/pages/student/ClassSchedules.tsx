import React, { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Calendar, Clock, Users, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/lib/api-config';

// Helper function to convert day number to day name
const getDayName = (dayNumber: number) => {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days[dayNumber] || 'Unknown';
};

// Helper function to calculate class date from schedule
const calculateClassDate = (schedule: any, weekOffset: number = 0) => {
  const now = new Date();
  const currentDayOfWeek = now.getDay();
  
  const daysUntilClass = schedule.day_of_week - currentDayOfWeek;
  const classDate = new Date(now);
  
  // Add the week offset first
  classDate.setDate(now.getDate() + (weekOffset * 7));
  
  // Then add the days until the class
  if (daysUntilClass > 0) {
    classDate.setDate(classDate.getDate() + daysUntilClass);
  } else if (daysUntilClass === 0) {
    classDate.setDate(classDate.getDate());
  } else {
    classDate.setDate(classDate.getDate() + (7 + daysUntilClass));
  }

  return {
    ...schedule,
    calculatedDate: classDate,
    formattedDate: classDate.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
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

  // Generate upcoming classes (next 2 weeks)
  const getUpcomingClasses = () => {
    if (!schedules.length) return [];
    
    const upcomingClasses = [];
    const now = new Date();
    
    for (let week = 0; week < 2; week++) {
      schedules.forEach(schedule => {
        const classData = calculateClassDate(schedule, week);
        if (classData.calculatedDate >= now) {
          upcomingClasses.push(classData);
        }
      });
    }
    
    return upcomingClasses.sort((a, b) => a.calculatedDate.getTime() - b.calculatedDate.getTime());
  };

  // Generate past classes (last 2 weeks)
  const getPastClasses = () => {
    if (!schedules.length) return [];
    
    const pastClasses = [];
    const now = new Date();
    
    for (let week = -2; week < 0; week++) {
      schedules.forEach(schedule => {
        const classData = calculateClassDate(schedule, week);
        if (classData.calculatedDate < now) {
          pastClasses.push(classData);
        }
      });
    }
    
    return pastClasses.sort((a, b) => b.calculatedDate.getTime() - a.calculatedDate.getTime());
  };

  const upcomingClasses = getUpcomingClasses();
  const pastClasses = getPastClasses();

  return (
    <div className="container p-6 max-w-6xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Class Schedules</h1>
        <p className="text-gray-600">View your upcoming and past live classes</p>
      </div>

      <Tabs defaultValue="upcoming" className="w-full">
        <TabsList className="mb-6">
          <TabsTrigger value="upcoming">Upcoming Classes</TabsTrigger>
          <TabsTrigger value="past">Past Classes</TabsTrigger>
        </TabsList>
        
        <TabsContent value="upcoming">
          {loading ? (
            <div className="space-y-6">
              {[...Array(3)].map((_, i) => (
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
          ) : upcomingClasses.length > 0 ? (
            <div className="space-y-6">
              {upcomingClasses.map((classData, index) => (
                <Card key={`upcoming-${classData._id}-${index}`} className="border-0 shadow-md hover:shadow-lg transition-shadow duration-200">
                  <CardContent className="p-6">
                    <div className="flex flex-col md:flex-row md:items-center justify-between">
                      <div className="flex-1 mb-4 md:mb-0">
                        <div className="flex items-start justify-between mb-3">
                          <h3 className="text-lg font-semibold text-gray-800">
                            {classData.batch_id?.course_id?.title}
                          </h3>
                          <span className="text-xs bg-edmingle-primary text-white px-3 py-1 rounded-full font-medium">
                            {classData.batch_id?.title}
                          </span>
                        </div>
                        
                        <div className="space-y-2">
                          <div className="flex items-center text-sm text-gray-600">
                            <Calendar className="h-4 w-4 mr-2 text-edmingle-primary" />
                            <span className="font-medium">{classData.formattedDate}</span>
                          </div>
                          
                          <div className="flex items-center text-sm text-gray-600">
                            <Clock className="h-4 w-4 mr-2 text-edmingle-primary" />
                            <span className="font-medium">{classData.start_time} - {classData.end_time}</span>
                          </div>
                          
                          <div className="flex items-center text-sm text-gray-600">
                            <Users className="h-4 w-4 mr-2 text-edmingle-primary" />
                            <span className="font-medium">{getDayName(classData.day_of_week)}</span>
                          </div>
                        </div>
                      </div>
                      
                      {classData.batch_id?.zoom_join_url && (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <Button 
                            size="sm" 
                            className="bg-edmingle-primary hover:bg-edmingle-primary/90 text-white font-medium"
                            onClick={() => window.open(classData.batch_id.zoom_join_url, '_blank')}
                          >
                            Join Class
                            <ExternalLink className="h-4 w-4 ml-2" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="p-6 text-center">
                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Calendar className="h-8 w-8 text-gray-400" />
                </div>
                <p className="text-gray-500 font-medium">No upcoming classes scheduled</p>
                <p className="text-gray-400 text-sm mt-1">Check back later for new classes</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="past">
          {loading ? (
            <div className="space-y-6">
              {[...Array(2)].map((_, i) => (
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
          ) : pastClasses.length > 0 ? (
            <div className="space-y-6">
              {pastClasses.map((classData, index) => (
                <Card key={`past-${classData._id}-${index}`} className="border-0 shadow-md opacity-75">
                  <CardContent className="p-6">
                    <div className="flex flex-col md:flex-row md:items-center justify-between">
                      <div className="flex-1 mb-4 md:mb-0">
                        <div className="flex items-start justify-between mb-3">
                          <h3 className="text-lg font-semibold text-gray-600">
                            {classData.batch_id?.course_id?.title}
                          </h3>
                          <span className="text-xs bg-gray-400 text-white px-3 py-1 rounded-full font-medium">
                            {classData.batch_id?.title}
                          </span>
                        </div>
                        
                        <div className="space-y-2">
                          <div className="flex items-center text-sm text-gray-500">
                            <Calendar className="h-4 w-4 mr-2 text-gray-400" />
                            <span className="font-medium">{classData.formattedDate}</span>
                          </div>
                          
                          <div className="flex items-center text-sm text-gray-500">
                            <Clock className="h-4 w-4 mr-2 text-gray-400" />
                            <span className="font-medium">{classData.start_time} - {classData.end_time}</span>
                          </div>
                          
                          <div className="flex items-center text-sm text-gray-500">
                            <Users className="h-4 w-4 mr-2 text-gray-400" />
                            <span className="font-medium">{getDayName(classData.day_of_week)}</span>
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Button 
                          size="sm" 
                          variant="outline"
                          className="text-gray-500 border-gray-300"
                          disabled
                        >
                          Class Completed
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="p-6 text-center">
                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Calendar className="h-8 w-8 text-gray-400" />
                </div>
                <p className="text-gray-500 font-medium">No past class records found</p>
                <p className="text-gray-400 text-sm mt-1">Your class history will appear here</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ClassSchedules;
