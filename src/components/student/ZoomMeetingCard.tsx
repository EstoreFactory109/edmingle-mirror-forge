
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ExternalLink, Video } from 'lucide-react';
import { formatDistanceToNow, isPast, parseISO } from 'date-fns';
import { useAuth } from '@/contexts/AuthContext';

interface ZoomMeeting {
  id: string;
  topic: string;
  start_time: string;
  join_url: string;
  password: string;
  batch_title?: string;
  batch_id?: string;
  course_title?: string;
}

interface ZoomMeetingCardProps {
  meeting: ZoomMeeting;
  isCompact?: boolean;
}

const ZoomMeetingCard = ({ meeting, isCompact = false }: ZoomMeetingCardProps) => {
  const { user } = useAuth();
  const isInstructor = user?.user_metadata?.role === 'admin' || user?.user_metadata?.role === 'instructor';
  const meetingDate = parseISO(meeting.start_time);
  const isPastMeeting = isPast(meetingDate);
  
  const handleJoin = (url: string) => {
    window.open(url, '_blank');
  };

  return (
    <Card className={`border shadow-sm ${isPastMeeting ? 'bg-gray-50' : 'border-edmingle-light'}`}>
      <CardHeader className={`pb-2 ${isCompact ? 'p-3' : 'p-4'}`}>
        <CardTitle className={`${isCompact ? 'text-base' : 'text-lg'} line-clamp-1`}>
          {meeting.topic}
        </CardTitle>
        {!isCompact && meeting.course_title && (
          <div className="text-sm text-gray-500">{meeting.course_title}</div>
        )}
      </CardHeader>
      <CardContent className={`${isCompact ? 'p-3 pt-0' : 'p-4 pt-0'}`}>
        <div className="mb-3">
          <div className="text-sm">
            <span className="font-medium">Time:</span> {new Date(meeting.start_time).toLocaleString()}
          </div>
          {!isPastMeeting && (
            <div className="text-sm text-edmingle-primary">
              Starts {formatDistanceToNow(meetingDate, { addSuffix: true })}
            </div>
          )}
          {isPastMeeting && (
            <div className="text-sm text-gray-500">
              Ended {formatDistanceToNow(meetingDate, { addSuffix: true })}
            </div>
          )}
          {meeting.password && (
            <div className="text-sm mt-1">
              <span className="font-medium">Password:</span> {meeting.password}
            </div>
          )}
        </div>

        <div className="flex justify-end space-x-2">
          {!isPastMeeting && (
            <Button 
              onClick={() => handleJoin(meeting.join_url)}
              className="bg-edmingle-primary hover:bg-edmingle-dark"
              size={isCompact ? "sm" : "default"}
            >
              <ExternalLink className="h-4 w-4 mr-1" /> Join Meeting
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default ZoomMeetingCard;
