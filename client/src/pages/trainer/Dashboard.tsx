import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { Calendar, Users, Video, BookOpen, Clock, BarChart3, ClipboardList, Play, ExternalLink, Eye, EyeOff, Copy } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTrainerDashboardStats, useTrainerUpcomingClasses, useTrainerRecentRecordings, useTrainerStudentProgress } from '@/hooks/useTrainerDashboard';
import { format } from 'date-fns';
import { toast } from 'sonner';

const TrainerDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>({});
  
  // Fetch dashboard data using React Query hooks
  const { data: stats, isLoading: statsLoading, error: statsError } = useTrainerDashboardStats();
  const { data: upcomingClasses, isLoading: upcomingLoading, error: upcomingError } = useTrainerUpcomingClasses(5);
  const { data: recentRecordings, isLoading: recordingsLoading, error: recordingsError } = useTrainerRecentRecordings(5);
  const { data: studentProgress, isLoading: progressLoading, error: progressError } = useTrainerStudentProgress();

  const loading = statsLoading || upcomingLoading || recordingsLoading || progressLoading;
  const error = statsError || upcomingError || recordingsError || progressError;

  const handlePlayRecording = (recording: any) => {
    if (recording.recordingUrl) {
      window.open(recording.recordingUrl, '_blank');
    }
  };

  const handleStartClass = (classData: any) => {
    if (classData.zoomStartUrl) {
      window.open(classData.zoomStartUrl, '_blank');
    } else if (classData.zoomJoinUrl) {
      window.open(classData.zoomJoinUrl, '_blank');
    }
  };

  const togglePasswordVisibility = (recordingId: string) => {
    setShowPasswords(prev => ({
      ...prev,
      [recordingId]: !prev[recordingId]
    }));
  };

  const copyPassword = async (password: string) => {
    try {
      // Try modern clipboard API first
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(password);
        toast.success('Password copied to clipboard');
      } else {
        // Fallback for older browsers or non-secure contexts
        const textArea = document.createElement('textarea');
        textArea.value = password;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        
        try {
          const successful = document.execCommand('copy');
          if (successful) {
            toast.success('Password copied to clipboard');
          } else {
            throw new Error('Copy command failed');
          }
        } catch (err) {
          throw new Error('Copy command failed');
        } finally {
          document.body.removeChild(textArea);
        }
      }
    } catch (error) {
      console.error('Copy failed:', error);
      toast.error('Failed to copy password. Please try selecting and copying manually.');
    }
  };

  if (loading) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="mb-6">
          <Skeleton className="h-8 w-48 mb-2" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {[...Array(8)].map((_, i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-64 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="text-center py-12">
          <p className="text-red-600 mb-4">Error loading dashboard: {error.message}</p>
          <Button onClick={() => window.location.reload()} variant="outline">
            Try Again
          </Button>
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
            <div className="text-2xl font-bold">{stats?.totalBatches || 0}</div>
            <p className="text-xs text-gray-500">Active batches you're teaching</p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => navigate('/trainer/courses')}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Courses</CardTitle>
            <BookOpen className="h-4 w-4 text-pregnancy101-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.totalCourses || 0}</div>
            <p className="text-xs text-gray-500">Courses you're assigned to</p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-lg transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Students</CardTitle>
            <Users className="h-4 w-4 text-pregnancy101-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.totalStudents || 0}</div>
            <p className="text-xs text-gray-500">Students in your batches</p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => navigate('/trainer/schedule')}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Today's Classes</CardTitle>
            <Clock className="h-4 w-4 text-pregnancy101-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.todaysClasses || 0}</div>
            <p className="text-xs text-gray-500">Classes scheduled for today</p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => navigate('/trainer/schedule')}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Upcoming Classes</CardTitle>
            <Calendar className="h-4 w-4 text-pregnancy101-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.upcomingClasses || 0}</div>
            <p className="text-xs text-gray-500">Classes in the next 30 days</p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => navigate('/trainer/recordings')}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Recordings</CardTitle>
            <Video className="h-4 w-4 text-pregnancy101-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.totalRecordings || 0}</div>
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
          {upcomingClasses && upcomingClasses.length > 0 ? (
            <div className="space-y-4">
              {upcomingClasses.map((classItem) => (
                <div 
                  key={classItem._id} 
                  className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <div className="flex-1">
                    <h4 className="font-semibold text-gray-900">{classItem.courseName}</h4>
                    <p className="text-sm text-gray-600">Batch: {classItem.batchName}</p>
                    <p className="text-sm text-gray-500 mt-1">
                      {format(new Date(classItem.startDate), 'MMM dd, yyyy')} - {format(new Date(classItem.endDate), 'MMM dd, yyyy')}
                    </p>
                    <p className="text-sm text-gray-500">{classItem.schedule}</p>
                    <p className="text-sm text-gray-500">Students: {classItem.studentCount}</p>
                  </div>
                  {(classItem.zoomJoinUrl || classItem.zoomStartUrl) && (
                    <Button
                      size="sm"
                      onClick={() => handleStartClass(classItem)}
                    >
                      Start Class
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

      {/* Recent Recordings */}
      <Card className="mt-6">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Recent Recordings</CardTitle>
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => navigate('/trainer/recordings')}
          >
            View All
          </Button>
        </CardHeader>
        <CardContent>
          {recentRecordings && recentRecordings.length > 0 ? (
            <div className="space-y-4">
              {recentRecordings.map((recording) => (
                <div 
                  key={recording._id} 
                  className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <div className="flex-1">
                    <h4 className="font-semibold text-gray-900">{recording.courseName}</h4>
                    <p className="text-sm text-gray-600">Batch: {recording.batchName}</p>
                    <p className="text-sm text-gray-500 mt-1">
                      Created: {format(new Date(recording.createdAt), 'MMM dd, yyyy')}
                    </p>
                    {recording.meetingPassword && (
                      <div className="mt-2">
                        <p className="text-sm font-medium text-gray-700 mb-1">Recording Password:</p>
                        <div className="flex items-center gap-2">
                          <span className="font-mono bg-gray-100 px-2 py-1 rounded text-xs">
                            {showPasswords[recording._id] ? recording.meetingPassword : '••••••••'}
                          </span>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => togglePasswordVisibility(recording._id)}
                            className="h-6 w-6 p-0"
                          >
                            {showPasswords[recording._id] ? (
                              <EyeOff className="h-3 w-3" />
                            ) : (
                              <Eye className="h-3 w-3" />
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => copyPassword(recording.meetingPassword)}
                            className="h-6 w-6 p-0"
                          >
                            <Copy className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                  {recording.recordingUrl && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handlePlayRecording(recording)}
                      className="flex items-center gap-1"
                      title={recording.meetingPassword ? "You may need to enter the recording password to access this recording" : ""}
                    >
                      <Play className="h-4 w-4" />
                      Play
                    </Button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500 text-center py-8">No recent recordings available</p>
          )}
        </CardContent>
      </Card>

      {/* Quick Actions */}
      <div className="mt-8">
        <h2 className="text-xl font-semibold mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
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
            onClick={() => navigate('/trainer/batches')}
          >
            <Users className="h-5 w-5" />
            <span>Manage Batches</span>
          </Button>
          <Button 
            variant="outline" 
            className="h-auto py-4 flex flex-col items-center gap-2"
            onClick={() => navigate('/trainer/courses')}
          >
            <BookOpen className="h-5 w-5" />
            <span>View Courses</span>
          </Button>
        </div>
      </div>
    </div>
  );
};

export default TrainerDashboard;
