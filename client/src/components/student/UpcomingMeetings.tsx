
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useZoomMeetings } from '@/hooks/useZoomMeetings';
import ZoomMeetingCard from './ZoomMeetingCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

interface UpcomingMeetingsProps {
  limit?: number;
  showViewAll?: boolean;
  courseId?: string;
}

const UpcomingMeetings = ({ limit = 3, showViewAll = true, courseId }: UpcomingMeetingsProps) => {
  const { user, loading: authLoading, userRole } = useAuth();
  const { meetings, loading, error } = useZoomMeetings(
    courseId ? { courseId } : undefined
  );
  const navigate = useNavigate();
  
  console.log('UpcomingMeetings - Debug Info:', {
    user: user?.id,
    userRole,
    authLoading,
    meetingsLoading: loading,
    meetingsCount: meetings.length,
    meetings: meetings.map(m => ({
      id: m.id,
      topic: m.topic,
      start_time: m.start_time,
      batch_id: m.batch_id,
      batch_title: m.batch_title
    })),
    error
  });
  
  const upcomingMeetings = meetings.slice(0, limit);

  // Show loading state while auth is loading or meetings are loading
  if (authLoading || loading) {
    return (
      <Card className="border-0 shadow-md">
        <CardHeader className="pb-2">
          <CardTitle>Upcoming Guided Classes</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="space-y-4">
            {[...Array(2)].map((_, i) => (
              <div key={i} className="flex flex-col space-y-2">
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-10 w-1/3 ml-auto" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  // Show message if user is not authenticated
  if (!user) {
    return (
      <Card className="border-0 shadow-md">
        <CardHeader className="pb-2">
          <CardTitle>Upcoming Guided Classes</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="text-center p-4">
            <p className="text-gray-500">Please log in to view your upcoming classes.</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Show error state if there's an error
  if (error) {
    console.error('UpcomingMeetings - Error details:', error);
    return (
      <Card className="border-0 shadow-md">
        <CardHeader className="pb-2">
          <CardTitle>Upcoming Guided Classes</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="text-center p-4">
            <p className="text-red-500 mb-2">Error loading meetings</p>
            <p className="text-sm text-gray-500">{error}</p>
            {userRole === 'student' && (
              <p className="text-xs text-gray-400 mt-2">
                Make sure you are enrolled in courses with scheduled meetings.
              </p>
            )}
            {userRole === 'trainer' && (
              <p className="text-xs text-gray-400 mt-2">
                Make sure you have batches assigned to you with scheduled meetings.
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (upcomingMeetings.length === 0) {
    return (
      <Card className="border-0 shadow-md">
        <CardHeader className="pb-2">
          <CardTitle>Upcoming Guided Classes</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="text-center p-4">
            <p className="text-gray-500">
              {userRole === 'student' 
                ? "No upcoming classes scheduled for your enrolled courses." 
                : userRole === 'trainer'
                ? "No upcoming classes scheduled for your assigned batches."
                : "No upcoming classes scheduled."
              }
            </p>
            {userRole === 'student' && (
              <p className="text-xs text-gray-400 mt-2">
                Make sure you are enrolled in courses with 'Approved' status and that meetings are scheduled for your batches.
              </p>
            )}
            {userRole === 'trainer' && (
              <p className="text-xs text-gray-400 mt-2">
                Contact admin to get batches assigned to you.
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-0 shadow-md">
      <CardHeader className="pb-2">
        <CardTitle>Upcoming Guided Classes</CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="space-y-4">
          {upcomingMeetings.map(meeting => (
            <ZoomMeetingCard key={meeting.id} meeting={meeting} isCompact={true} />
          ))}

          {showViewAll && meetings.length > limit && (
            <div className="text-center">
              <Button 
                variant="outline" 
                onClick={() => navigate('/student/calendar')}
                className="mt-2"
              >
                View All Classes
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default UpcomingMeetings;
