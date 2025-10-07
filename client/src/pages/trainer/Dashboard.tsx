import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Calendar, Users, Video, BookOpen, Clock, BarChart3, ClipboardList } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface DashboardStats {
  totalBatches: number;
  totalStudents: number;
  upcomingClasses: number;
  totalCourses: number;
  todaysClasses: number;
  totalRecordings: number;
}

interface UpcomingClass {
  id: string;
  batch_name: string;
  course_name: string;
  meeting_date: string;
  meeting_time: string;
  meeting_link?: string;
}

const TrainerDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats>({
    totalBatches: 0,
    totalStudents: 0,
    upcomingClasses: 0,
    totalCourses: 0,
    todaysClasses: 0,
    totalRecordings: 0
  });
  const [upcomingClasses, setUpcomingClasses] = useState<UpcomingClass[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchDashboardData();
    }
  }, [user]);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      
      // Fetch trainer's batches
      const { data: batches, error: batchError } = await supabase
        .from('batches')
        .select('*, courses(name)')
        .eq('trainer_id', user?.id);

      if (batchError) throw batchError;

      // Calculate stats
      const batchCount = batches?.length || 0;
      
      // Get unique courses
      const uniqueCourses = new Set(batches?.map(b => b.course_id) || []);
      const courseCount = uniqueCourses.size;

      // Fetch upcoming meetings
      const today = new Date().toISOString().split('T')[0];
      const { data: meetings, error: meetingError } = await supabase
        .from('batch_meetings')
        .select(`
          *,
          batches(name, courses(name))
        `)
        .in('batch_id', batches?.map(b => b.id) || [])
        .gte('meeting_date', today)
        .order('meeting_date', { ascending: true })
        .order('meeting_time', { ascending: true });

      if (meetingError) throw meetingError;

      // Calculate upcoming and today's classes
      const upcomingCount = meetings?.length || 0;
      const todaysCount = meetings?.filter(m => m.meeting_date === today).length || 0;

      // Get total students in trainer's batches
      const { count: studentCount, error: enrollmentError } = await supabase
        .from('enrollments')
        .select('*', { count: 'exact', head: true })
        .in('batch_id', batches?.map(b => b.id) || []);

      if (enrollmentError) throw enrollmentError;

      // Get recordings count
      const { count: recordingCount, error: recordingError } = await supabase
        .from('recordings')
        .select('*', { count: 'exact', head: true })
        .in('batch_id', batches?.map(b => b.id) || []);

      if (recordingError) throw recordingError;

      setStats({
        totalBatches: batchCount,
        totalStudents: studentCount || 0,
        upcomingClasses: upcomingCount,
        totalCourses: courseCount,
        todaysClasses: todaysCount,
        totalRecordings: recordingCount || 0
      });

      // Set upcoming classes for display
      setUpcomingClasses(meetings?.slice(0, 5).map(m => ({
        id: m.id,
        batch_name: m.batches?.name || '',
        course_name: m.batches?.courses?.name || '',
        meeting_date: m.meeting_date,
        meeting_time: m.meeting_time,
        meeting_link: m.meeting_link
      })) || []);

    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-pregnancy101-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Trainer Dashboard</h1>
        <p className="text-gray-600 mt-2">Welcome back! Here's an overview of your teaching activities.</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => navigate('/trainer/batches')}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Batches</CardTitle>
            <Users className="h-4 w-4 text-pregnancy101-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalBatches}</div>
            <p className="text-xs text-gray-500">Active batches you're teaching</p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => navigate('/trainer/courses')}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Courses</CardTitle>
            <BookOpen className="h-4 w-4 text-pregnancy101-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalCourses}</div>
            <p className="text-xs text-gray-500">Courses you're assigned to</p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-lg transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Students</CardTitle>
            <Users className="h-4 w-4 text-pregnancy101-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalStudents}</div>
            <p className="text-xs text-gray-500">Students in your batches</p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => navigate('/trainer/schedule')}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Today's Classes</CardTitle>
            <Clock className="h-4 w-4 text-pregnancy101-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.todaysClasses}</div>
            <p className="text-xs text-gray-500">Classes scheduled for today</p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => navigate('/trainer/schedule')}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Upcoming Classes</CardTitle>
            <Calendar className="h-4 w-4 text-pregnancy101-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.upcomingClasses}</div>
            <p className="text-xs text-gray-500">Classes in the next 30 days</p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => navigate('/trainer/recordings')}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Recordings</CardTitle>
            <Video className="h-4 w-4 text-pregnancy101-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalRecordings}</div>
            <p className="text-xs text-gray-500">Class recordings available</p>
          </CardContent>
        </Card>
      </div>

      {/* Upcoming Classes */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Upcoming Classes</CardTitle>
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => navigate('/trainer/schedule')}
          >
            View All
          </Button>
        </CardHeader>
        <CardContent>
          {upcomingClasses.length > 0 ? (
            <div className="space-y-4">
              {upcomingClasses.map((classItem) => (
                <div 
                  key={classItem.id} 
                  className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <div className="flex-1">
                    <h4 className="font-semibold text-gray-900">{classItem.course_name}</h4>
                    <p className="text-sm text-gray-600">Batch: {classItem.batch_name}</p>
                    <p className="text-sm text-gray-500 mt-1">
                      {formatDate(classItem.meeting_date)} at {formatTime(classItem.meeting_time)}
                    </p>
                  </div>
                  {classItem.meeting_link && (
                    <Button
                      size="sm"
                      onClick={() => window.open(classItem.meeting_link, '_blank')}
                    >
                      Join Class
                    </Button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500 text-center py-8">No upcoming classes scheduled</p>
          )}
        </CardContent>
      </Card>

      {/* Quick Actions */}
      <div className="mt-8">
        <h2 className="text-xl font-semibold mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Button 
            variant="outline" 
            className="h-auto py-4 flex flex-col items-center gap-2"
            onClick={() => navigate('/trainer/attendance')}
          >
            <ClipboardList className="h-5 w-5" />
            <span>Mark Attendance</span>
          </Button>
          <Button 
            variant="outline" 
            className="h-auto py-4 flex flex-col items-center gap-2"
            onClick={() => navigate('/trainer/recordings')}
          >
            <Video className="h-5 w-5" />
            <span>View Recordings</span>
          </Button>
          <Button 
            variant="outline" 
            className="h-auto py-4 flex flex-col items-center gap-2"
            onClick={() => navigate('/trainer/schedule')}
          >
            <Calendar className="h-5 w-5" />
            <span>View Schedule</span>
          </Button>
          <Button 
            variant="outline" 
            className="h-auto py-4 flex flex-col items-center gap-2"
            onClick={() => navigate('/trainer/reports')}
          >
            <BarChart3 className="h-5 w-5" />
            <span>View Reports</span>
          </Button>
        </div>
      </div>
    </div>
  );
};

export default TrainerDashboard;
