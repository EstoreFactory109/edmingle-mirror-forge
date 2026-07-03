import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { useAppSelector } from '@/store/hooks';
import { Calendar, Clock, Video, Users, ChevronLeft, ChevronRight, ExternalLink, Filter, CalendarDays } from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { getCurrentISTDayOfWeek, createISTDateWithOffset } from '@/utils/istTimeUtils';

interface ScheduleData {
  batchId: string;
  batchName: string;
  courseName: string;
  startDate: string;
  endDate: string;
  schedules: {
    dayOfWeek: number;
    dayName: string;
    startTime: string;
    endTime: string;
    emailforTheMeeting?: string;
    formattedTime: string;
  }[];
  zoomJoinUrl?: string;
  zoomStartUrl?: string;
  studentCount: number;
}

interface ScheduledSession {
  id: string;
  batchId: string;
  batchName: string;
  courseName: string;
  dayOfWeek: number;
  dayName: string;
  startTime: string;
  endTime: string;
  status: 'upcoming' | 'ongoing' | 'completed';
  emailforTheMeeting?: string;
  zoomJoinUrl?: string;
  zoomStartUrl?: string;
  studentCount: number;
}

const TrainerSchedule = () => {
  const { user } = useAuth();
  const reduxUser = useAppSelector(state => state.user.user);
  
  const [scheduleData, setScheduleData] = useState<ScheduleData[]>([]);
  const [sessions, setSessions] = useState<ScheduledSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState<'month' | 'week' | 'list'>('list');
  const [filter, setFilter] = useState<'all' | 'upcoming' | 'ongoing' | 'completed'>('all');
  const [selectedBatch, setSelectedBatch] = useState<string>('all');

  useEffect(() => {
    if (user) {
      fetchSchedule();
    }
  }, [user, currentDate, view, filter, selectedBatch]);

  const fetchSchedule = async () => {
    try {
      setLoading(true);
      
      if (!reduxUser?.accessToken) {
        toast.error('Please log in to access your schedule');
        return;
      }

      // Fetch trainer schedule from server
      const scheduleResponse = await fetch(`${API_BASE_URL}${API_ENDPOINTS.trainerDashboard.getSchedule}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${reduxUser.accessToken}`
        },
        credentials: 'include'
      });

      const responseData = await scheduleResponse.json();
      
      console.log('=== TRAINER SCHEDULE API RESPONSE ===');
      console.log('Response status:', scheduleResponse.status);
      console.log('Response data:', responseData);
      
      if (scheduleResponse.status === 200 && responseData.status === 200) {
        setScheduleData(responseData.data || []);
        processScheduleData(responseData.data || []);
      } else {
        toast.error(responseData.message || 'Failed to fetch schedule');
        setScheduleData([]);
        setSessions([]);
      }
    } catch (error) {
      console.error('Error fetching schedule:', error);
      toast.error('Failed to fetch schedule');
      setScheduleData([]);
      setSessions([]);
    } finally {
      setLoading(false);
    }
  };

  const processScheduleData = (data: ScheduleData[]) => {
    console.log('=== PROCESSING SCHEDULE DATA ===');
    console.log('Data received:', data);
    
    const allSessions: ScheduledSession[] = [];
    const today = new Date();
    
    data.forEach(batch => {
      console.log('Processing batch:', batch);
      console.log('Batch schedules:', batch.schedules);
      
      if (!batch.schedules || batch.schedules.length === 0) {
        console.log('No schedules found for batch:', batch.batchName);
        return;
      }
      
      batch.schedules.forEach(schedule => {
        console.log('Processing schedule:', schedule);
        const [startHour, startMin] = schedule.startTime.split(':').map(Number);
        const [endHour, endMin] = schedule.endTime.split(':').map(Number);

        // Days until the next occurrence of this schedule's weekday, in IST.
        const daysUntilTarget = (schedule.dayOfWeek - getCurrentISTDayOfWeek() + 7) % 7;
        // Build session start/end as IST datetimes so status (upcoming/ongoing/
        // completed) is correct for every viewer, not the browser's local zone.
        const sessionDateTime = createISTDateWithOffset(today, daysUntilTarget, startHour, startMin);
        const endDateTime = createISTDateWithOffset(today, daysUntilTarget, endHour, endMin);

        let status: 'upcoming' | 'ongoing' | 'completed' = 'upcoming';
        const now = new Date();
        
        if (sessionDateTime <= now && endDateTime >= now) {
          status = 'ongoing';
        } else if (endDateTime < now) {
          status = 'completed';
        }
        
        allSessions.push({
          id: `${batch.batchId}-${schedule.dayOfWeek}`,
          batchId: batch.batchId,
          batchName: batch.batchName,
          courseName: batch.courseName,
          dayOfWeek: schedule.dayOfWeek,
          dayName: schedule.dayName,
          startTime: schedule.startTime,
          endTime: schedule.endTime,
          status,
          emailforTheMeeting: schedule.emailforTheMeeting,
          zoomJoinUrl: batch.zoomJoinUrl,
          zoomStartUrl: batch.zoomStartUrl,
          studentCount: batch.studentCount
        });
      });
    });
    
    // Sort sessions by day and time
    allSessions.sort((a, b) => {
      const dayOrder = a.dayOfWeek - b.dayOfWeek;
      if (dayOrder !== 0) return dayOrder;
      return a.startTime.localeCompare(b.startTime);
    });
    
    console.log('=== FINAL SESSIONS ===');
    console.log('Total sessions created:', allSessions.length);
    console.log('Sessions:', allSessions);
    
    setSessions(allSessions);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'ongoing':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'upcoming':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'completed':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'ongoing':
        return <Clock className="h-4 w-4 text-green-600" />;
      case 'upcoming':
        return <Calendar className="h-4 w-4 text-blue-600" />;
      case 'completed':
        return <CalendarDays className="h-4 w-4 text-gray-600" />;
      default:
        return <Calendar className="h-4 w-4 text-gray-600" />;
    }
  };

  const filteredSessions = sessions.filter(session => {
    if (filter !== 'all' && session.status !== filter) return false;
    if (selectedBatch !== 'all' && session.batchId !== selectedBatch) return false;
    return true;
  });

  console.log('=== RENDER DEBUG ===');
  console.log('Loading:', loading);
  console.log('Sessions:', sessions);
  console.log('Filtered sessions:', filteredSessions);
  console.log('Schedule data:', scheduleData);

  const uniqueBatches = Array.from(new Set(scheduleData.map(batch => batch.batchId)));

  if (loading) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-pregnancy101-primary"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">My Schedule</h1>
        <p className="text-gray-600 mt-2">
          View and manage all your scheduled classes and sessions
        </p>
      </div>

      {/* Filters and Controls */}
      <div className="mb-6 flex flex-col md:flex-row justify-between items-center gap-4">
        <div className="flex flex-wrap gap-2">
          <Button
            variant={filter === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('all')}
          >
            All Sessions
          </Button>
          <Button
            variant={filter === 'upcoming' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('upcoming')}
          >
            Upcoming
          </Button>
          <Button
            variant={filter === 'ongoing' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('ongoing')}
          >
            Ongoing
          </Button>
          <Button
            variant={filter === 'completed' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('completed')}
          >
            Completed
          </Button>
        </div>

        <div className="flex gap-2">
          <select
            value={selectedBatch}
            onChange={(e) => setSelectedBatch(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-pregnancy101-primary"
          >
            <option value="all">All Batches</option>
            {uniqueBatches.map(batchId => {
              const batch = scheduleData.find(b => b.batchId === batchId);
              return (
                <option key={batchId} value={batchId}>
                  {batch?.batchName || 'Unknown Batch'}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Debug Info */}
      {process.env.NODE_ENV === 'development' && (
        <div className="mb-4 p-4 bg-gray-100 rounded-lg">
          <h3 className="font-semibold mb-2">Debug Info:</h3>
          <p>Schedule Data: {scheduleData.length} batches</p>
          <p>Sessions: {sessions.length}</p>
          <p>Filtered Sessions: {filteredSessions.length}</p>
          <details className="mt-2">
            <summary className="cursor-pointer">Raw Data</summary>
            <pre className="text-xs mt-2 overflow-auto">{JSON.stringify(scheduleData, null, 2)}</pre>
          </details>
        </div>
      )}

      {/* Schedule Content */}
      {filteredSessions.length > 0 ? (
        <div className="grid gap-4">
          {filteredSessions.map((session) => (
            <Card key={session.id} className="hover:shadow-md transition-shadow">
              <CardContent className="p-6">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      {getStatusIcon(session.status)}
                      <h3 className="text-lg font-semibold text-gray-900">
                        {session.batchName}
                      </h3>
                      <Badge className={getStatusColor(session.status)}>
                        {session.status.charAt(0).toUpperCase() + session.status.slice(1)}
                      </Badge>
                    </div>
                    
                    <div className="text-sm text-gray-600 mb-2">
                      <span className="font-medium">Course:</span> {session.courseName}
                    </div>
                    
                    <div className="flex flex-wrap gap-4 text-sm text-gray-600">
                      <div className="flex items-center gap-1">
                        <Calendar className="h-4 w-4" />
                        <span>{session.dayName}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Clock className="h-4 w-4" />
                        <span>{session.startTime} - {session.endTime}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Users className="h-4 w-4" />
                        <span>{session.studentCount} students</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    {session.zoomStartUrl && (
                      <Button
                        size="sm"
                        className="bg-pregnancy101-primary hover:bg-pregnancy101-dark text-white"
                        onClick={() => window.open(session.zoomStartUrl, '_blank')}
                      >
                        <Video className="h-4 w-4 mr-1" />
                        Start Meeting
                      </Button>
                    )}
                    
                    {session.zoomJoinUrl && !session.zoomStartUrl && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-pregnancy101-primary text-pregnancy101-primary hover:bg-pregnancy101-light"
                        onClick={() => window.open(session.zoomJoinUrl, '_blank')}
                      >
                        <Video className="h-4 w-4 mr-1" />
                        Join Meeting
                      </Button>
                    )}
                    
                    {session.emailforTheMeeting && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => window.open(`mailto:${session.emailforTheMeeting}`, '_blank')}
                      >
                        <ExternalLink className="h-4 w-4 mr-1" />
                        Email
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : scheduleData.length > 0 ? (
        <div className="text-center py-12">
          <Calendar className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No sessions found</h3>
          <p className="text-gray-600">
            You have {scheduleData.length} batch(es) but no scheduled sessions yet.
          </p>
          <div className="mt-4">
            <p className="text-sm text-gray-500">Available batches:</p>
            <ul className="mt-2 space-y-1">
              {scheduleData.map(batch => (
                <li key={batch.batchId} className="text-sm">
                  {batch.batchName} - {batch.courseName}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <div className="text-center py-12">
          <Calendar className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No sessions found</h3>
          <p className="text-gray-600">
            {filter !== 'all' 
              ? `No ${filter} sessions found for the selected criteria.`
              : 'You don\'t have any scheduled sessions yet.'
            }
          </p>
        </div>
      )}

      {/* Summary Stats */}
      {scheduleData.length > 0 && (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="text-2xl font-bold text-pregnancy101-primary">
                {scheduleData.length}
              </div>
              <div className="text-sm text-gray-600">Total Batches</div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-4">
              <div className="text-2xl font-bold text-blue-600">
                {sessions.filter(s => s.status === 'upcoming').length}
              </div>
              <div className="text-sm text-gray-600">Upcoming Sessions</div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-4">
              <div className="text-2xl font-bold text-green-600">
                {sessions.filter(s => s.status === 'ongoing').length}
              </div>
              <div className="text-sm text-gray-600">Ongoing Sessions</div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-4">
              <div className="text-2xl font-bold text-gray-600">
                {sessions.filter(s => s.status === 'completed').length}
              </div>
              <div className="text-sm text-gray-600">Completed Sessions</div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

export default TrainerSchedule;
