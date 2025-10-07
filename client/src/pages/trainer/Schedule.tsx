import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Calendar, Clock, Video, Users, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';

interface ScheduledSession {
  id: string;
  batch_id: string;
  batch_name: string;
  course_name: string;
  meeting_date: string;
  meeting_time: string;
  meeting_link?: string;
  topic?: string;
  duration: number;
  status: 'upcoming' | 'ongoing' | 'completed';
}

const TrainerSchedule = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const batchFilter = searchParams.get('batch');
  
  const [sessions, setSessions] = useState<ScheduledSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState<'month' | 'week' | 'list'>('week');

  useEffect(() => {
    if (user) {
      fetchSchedule();
    }
  }, [user, batchFilter, currentDate, view]);

  const fetchSchedule = async () => {
    try {
      setLoading(true);
      
      // Get date range based on view
      const startDate = getStartDate();
      const endDate = getEndDate();

      let query = supabase
        .from('batch_meetings')
        .select(`
          *,
          batches (
            name,
            trainer_id,
            courses (name)
          )
        `)
        .gte('meeting_date', startDate.toISOString().split('T')[0])
        .lte('meeting_date', endDate.toISOString().split('T')[0])
        .order('meeting_date', { ascending: true })
        .order('meeting_time', { ascending: true });

      if (batchFilter) {
        query = query.eq('batch_id', batchFilter);
      }

      const { data: meetings, error } = await query;

      if (error) throw error;

      // Filter for trainer's batches and format data
      const trainerSessions = (meetings || [])
        .filter(meeting => meeting.batches?.trainer_id === user?.id)
        .map(meeting => {
          const now = new Date();
          const meetingDateTime = new Date(`${meeting.meeting_date}T${meeting.meeting_time}`);
          const meetingEndTime = new Date(meetingDateTime.getTime() + (meeting.duration || 60) * 60000);
          
          let status: 'upcoming' | 'ongoing' | 'completed' = 'upcoming';
          if (now >= meetingDateTime && now <= meetingEndTime) {
            status = 'ongoing';
          } else if (now > meetingEndTime) {
            status = 'completed';
          }

          return {
            id: meeting.id,
            batch_id: meeting.batch_id,
            batch_name: meeting.batches?.name || '',
            course_name: meeting.batches?.courses?.name || '',
            meeting_date: meeting.meeting_date,
            meeting_time: meeting.meeting_time,
            meeting_link: meeting.meeting_link,
            topic: meeting.topic,
            duration: meeting.duration || 60,
            status
          };
        });

      setSessions(trainerSessions);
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
    return new Date(`2000-01-01T${time}`).toLocaleTimeString('en-US', {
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

  const groupSessionsByDate = () => {
    const grouped: { [key: string]: ScheduledSession[] } = {};
    sessions.forEach(session => {
      if (!grouped[session.meeting_date]) {
        grouped[session.meeting_date] = [];
      }
      grouped[session.meeting_date].push(session);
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
        <h1 className="text-3xl font-bold text-gray-900">My Schedule</h1>
        <p className="text-gray-600 mt-2">View and manage your teaching schedule</p>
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
          {Object.entries(groupSessionsByDate()).map(([date, dateSessions]) => (
            <div key={date}>
              <h3 className="text-lg font-semibold mb-3">{formatDate(date)}</h3>
              <div className="grid gap-4">
                {dateSessions.map(session => (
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
                          {session.topic && (
                            <p className="text-sm text-gray-600 mb-2">Topic: {session.topic}</p>
                          )}
                          <div className="flex items-center gap-4 text-sm text-gray-500">
                            <span className="flex items-center">
                              <Clock className="h-4 w-4 mr-1" />
                              {formatTime(session.meeting_time)} ({session.duration} min)
                            </span>
                          </div>
                        </div>
                        
                        {session.meeting_link && session.status !== 'completed' && (
                          <Button
                            size="sm"
                            onClick={() => window.open(session.meeting_link, '_blank')}
                          >
                            <Video className="h-4 w-4 mr-1" />
                            {session.status === 'ongoing' ? 'Join Now' : 'Meeting Link'}
                            <ExternalLink className="h-3 w-3 ml-1" />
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
                <p className="text-gray-500">No sessions scheduled for this period</p>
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
