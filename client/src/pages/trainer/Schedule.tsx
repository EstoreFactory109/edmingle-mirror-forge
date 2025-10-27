import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { useAppSelector } from '@/store/hooks';
import { useSearchParams } from 'react-router-dom';
import { Calendar, Clock, Video, Users, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';

interface BatchSchedule {
  _id: string;
  batch_id: string | {
    _id: string;
    title: string;
    course_id: {
      _id: string;
      title: string;
    };
  };
  day_of_week: number; // 0=Sunday, 1=Monday, etc.
  start_time: string; // HH:MM format
  end_time: string; // HH:MM format
  emailforTheMeeting?: string;
  createdAt?: string;
  __v?: number;
}

interface BatchInfo {
  _id: string;
  title: string;
  course_id: {
    _id: string;
    title: string;
  };
  start_date: string;
  end_date: string;
}

interface ScheduledSession {
  id: string;
  batch_id: string;
  batch_name: string;
  course_name: string;
  day_of_week: number;
  day_name: string;
  start_time: string;
  end_time: string;
  duration: number;
  status: 'upcoming' | 'ongoing' | 'completed';
  emailforTheMeeting?: string;
}

const TrainerSchedule = () => {
  const { user } = useAuth();
  const reduxUser = useAppSelector(state => state.user.user);
  const [searchParams] = useSearchParams();
  const batchFilter = searchParams.get('batch');
  
  const [sessions, setSessions] = useState<ScheduledSession[]>([]);
  const [batchInfo, setBatchInfo] = useState<BatchInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState<'month' | 'week' | 'list'>('list');

  useEffect(() => {
    if (user) {
      fetchSchedule();
    }
  }, [user, batchFilter, currentDate, view]);

  const fetchSchedule = async () => {
    try {
      setLoading(true);
      
      if (!reduxUser?.accessToken) {
        toast.error('Please log in to access your schedule');
        return;
      }

      if (!batchFilter) {
        toast.error('Batch ID is required to view schedule');
        return;
      }

      // Fetch batch schedules from server
      const scheduleResponse = await fetch(`${API_BASE_URL}${API_ENDPOINTS.batchSchedule.getByBatchId}/${batchFilter}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${reduxUser.accessToken}`
        },
        credentials: 'include'
      });

      const scheduleData = await scheduleResponse.json();
      
      console.log('=== SCHEDULE API RESPONSE ===');
      console.log('Response status:', scheduleResponse.status);
      console.log('Response data:', scheduleData);
      
      if (scheduleResponse.status === 200) {
        // Handle the specific response structure: data.batchSchedules
        let schedules: BatchSchedule[] = [];
        
        if (scheduleData.data && Array.isArray(scheduleData.data.batchSchedules)) {
          schedules = scheduleData.data.batchSchedules;
        } else if (Array.isArray(scheduleData.data)) {
          schedules = scheduleData.data;
        } else if (Array.isArray(scheduleData)) {
          schedules = scheduleData;
        } else {
          console.log('Unexpected response structure:', scheduleData);
          toast.error('Unexpected response format from server');
          return;
        }
        
        console.log('Processed schedules:', schedules);
        
        // Extract batch information from the first schedule (all schedules belong to the same batch)
        let batch: BatchInfo | null = null;
        if (schedules.length > 0 && typeof schedules[0].batch_id === 'object') {
          const populatedBatch = schedules[0].batch_id as any;
          batch = {
            _id: populatedBatch._id,
            title: populatedBatch.title,
            course_id: populatedBatch.course_id,
            start_date: '', // Not available in schedule data
            end_date: '' // Not available in schedule data
          };
          setBatchInfo(batch);
        }

        // Convert schedules to sessions
        const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        
        if (!Array.isArray(schedules)) {
          console.error('Schedules is not an array:', schedules);
          toast.error('Invalid schedule data received from server');
          return;
        }
        
        const sessions: ScheduledSession[] = schedules.map(schedule => {
          const now = new Date();
          const today = now.getDay();
          const currentTime = now.getHours() * 60 + now.getMinutes();
          
          // Calculate duration in minutes
          const [startHour, startMin] = schedule.start_time.split(':').map(Number);
          const [endHour, endMin] = schedule.end_time.split(':').map(Number);
          const startMinutes = startHour * 60 + startMin;
          const endMinutes = endHour * 60 + endMin;
          const duration = endMinutes - startMinutes;
          
          let status: 'upcoming' | 'ongoing' | 'completed' = 'upcoming';
          
          // Determine status based on current day and time
          if (schedule.day_of_week === today) {
            if (currentTime >= startMinutes && currentTime <= endMinutes) {
              status = 'ongoing';
            } else if (currentTime > endMinutes) {
              status = 'completed';
            }
          } else if (schedule.day_of_week < today) {
            status = 'completed';
          }

          // Extract batch and course names from populated data
          let batchName = 'Unknown Batch';
          let courseName = 'Unknown Course';
          let batchId = '';

          if (typeof schedule.batch_id === 'object') {
            batchName = schedule.batch_id.title || 'Unknown Batch';
            courseName = schedule.batch_id.course_id?.title || 'Unknown Course';
            batchId = schedule.batch_id._id;
          } else {
            batchName = batch?.title || 'Unknown Batch';
            courseName = batch?.course_id?.title || 'Unknown Course';
            batchId = schedule.batch_id;
          }

          return {
            id: schedule._id,
            batch_id: batchId,
            batch_name: batchName,
            course_name: courseName,
            day_of_week: schedule.day_of_week,
            day_name: dayNames[schedule.day_of_week],
            start_time: schedule.start_time,
            end_time: schedule.end_time,
            duration: duration,
            status: status,
            emailforTheMeeting: schedule.emailforTheMeeting
          };
        });

        setSessions(sessions);
        
        if (sessions.length === 0) {
          toast.info('No schedule found for this batch');
        } else {
          toast.success(`Found ${sessions.length} schedule${sessions.length > 1 ? 's' : ''} for this batch`);
        }
      } else {
        console.log('Schedule API error:', scheduleData);
        toast.error(scheduleData.message || `Failed to fetch schedule (Status: ${scheduleResponse.status})`);
      }
    } catch (error) {
      console.error('Error fetching schedule:', error);
      toast.error('Failed to load schedule');
    } finally {
      setLoading(false);
    }
  };

  const getStartDate = () => {
    const date = new Date(currentDate);
    if (view === 'week') {
      const day = date.getDay();
      const diff = date.getDate() - day;
      return new Date(date.setDate(diff));
    } else if (view === 'month') {
      return new Date(date.getFullYear(), date.getMonth(), 1);
    }
    return date;
  };

  const getEndDate = () => {
    const date = new Date(currentDate);
    if (view === 'week') {
      const day = date.getDay();
      const diff = date.getDate() - day + 6;
      return new Date(date.setDate(diff));
    } else if (view === 'month') {
      return new Date(date.getFullYear(), date.getMonth() + 1, 0);
    }
    return new Date(date.setMonth(date.getMonth() + 1));
  };

  const navigateDate = (direction: 'prev' | 'next') => {
    const newDate = new Date(currentDate);
    if (view === 'week') {
      newDate.setDate(newDate.getDate() + (direction === 'next' ? 7 : -7));
    } else if (view === 'month') {
      newDate.setMonth(newDate.getMonth() + (direction === 'next' ? 1 : -1));
    }
    setCurrentDate(newDate);
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    });
  };

  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':').map(Number);
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'ongoing':
        return 'bg-green-100 text-green-800';
      case 'upcoming':
        return 'bg-blue-100 text-blue-800';
      case 'completed':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const groupSessionsByDay = () => {
    const grouped: { [key: string]: ScheduledSession[] } = {};
    sessions.forEach(session => {
      if (!grouped[session.day_name]) {
        grouped[session.day_name] = [];
      }
      grouped[session.day_name].push(session);
    });
    return grouped;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-pregnancy101-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading schedule...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">
          {batchInfo ? `${batchInfo.title || 'Unknown Batch'} Schedule` : 'Batch Schedule'}
        </h1>
        <p className="text-gray-600 mt-2">
          {batchInfo 
            ? `Schedule for ${batchInfo.course_id?.title || 'Unknown Course'} - ${batchInfo.title || 'Unknown Batch'}`
            : 'View and manage your batch schedule'
          }
        </p>
        {batchInfo && (
          <div className="mt-3 flex gap-4 text-sm text-gray-500">
            <span>Duration: {new Date(batchInfo.start_date).toLocaleDateString()} - {new Date(batchInfo.end_date).toLocaleDateString()}</span>
          </div>
        )}
      </div>

      {/* View Controls */}
      <div className="mb-6 flex flex-col md:flex-row justify-between items-center gap-4">
        <div className="flex items-center gap-4">
          <Button
            variant="outline"
            size="icon"
            onClick={() => navigateDate('prev')}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          
          <h2 className="text-lg font-semibold">
            {view === 'week' && `Week of ${getStartDate().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`}
            {view === 'month' && currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            {view === 'list' && 'All Upcoming Sessions'}
          </h2>
          
          <Button
            variant="outline"
            size="icon"
            onClick={() => navigateDate('next')}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex gap-2">
          <Button
            variant={view === 'week' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setView('week')}
          >
            Week
          </Button>
          <Button
            variant={view === 'month' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setView('month')}
          >
            Month
          </Button>
          <Button
            variant={view === 'list' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setView('list')}
          >
            List
          </Button>
        </div>
      </div>

      {/* Schedule Display */}
      {view === 'list' ? (
        <div className="space-y-4">
          {Object.entries(groupSessionsByDay()).map(([dayName, daySessions]) => (
            <div key={dayName}>
              <h3 className="text-lg font-semibold mb-3">{dayName}</h3>
              <div className="grid gap-4">
                {daySessions.map(session => (
                  <Card key={session.id}>
                    <CardContent className="p-4">
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <h4 className="font-semibold">{session.course_name}</h4>
                            <Badge className={getStatusColor(session.status)}>
                              {session.status}
                            </Badge>
                          </div>
                          <p className="text-sm text-gray-600 mb-1">{session.batch_name}</p>
                          <div className="flex items-center gap-4 text-sm text-gray-500">
                            <span className="flex items-center">
                              <Clock className="h-4 w-4 mr-1" />
                              {formatTime(session.start_time)} - {formatTime(session.end_time)} ({session.duration} min)
                            </span>
                          </div>
                          {session.emailforTheMeeting && (
                            <div className="mt-2 text-sm text-gray-500">
                              <span className="font-medium">Meeting Email:</span> {session.emailforTheMeeting}
                            </div>
                          )}
                        </div>
                        
                        {session.status === 'ongoing' && (
                          <Button
                            size="sm"
                            className="bg-green-600 hover:bg-green-700"
                          >
                            <Video className="h-4 w-4 mr-1" />
                            Join Now
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ))}
          
          {sessions.length === 0 && (
            <Card>
              <CardContent className="text-center py-12">
                <Calendar className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-500">No schedule found for this batch</p>
              </CardContent>
            </Card>
          )}
        </div>
      ) : (
        <Card>
          <CardContent className="p-6">
            <div className="text-center text-gray-500">
              Calendar view coming soon. Please use List view for now.
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default TrainerSchedule;
