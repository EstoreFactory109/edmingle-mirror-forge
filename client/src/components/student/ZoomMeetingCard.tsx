
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ExternalLink, Video } from 'lucide-react';
import { formatDistanceToNow, isPast, parseISO } from 'date-fns';
import { useAuth } from '@/contexts/AuthContext';
import JoinMeetingButton from './JoinMeetingButton';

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

  return (
    <Card className={`border shadow-sm ${isPastMeeting ? 'bg-gray-50' : 'border-pregnancy101-light'}`}>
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
            <div className="text-sm text-pregnancy101-primary">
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
            <JoinMeetingButton 
              joinUrl={meeting.join_url}
              startTime={meeting.start_time}
              size={isCompact ? "sm" : "default"}
            />
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default ZoomMeetingCard;
