
import React from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import ZoomMeetingCard from '@/components/student/ZoomMeetingCard';

interface ZoomTabProps {
  meetings: any[];
  loading: boolean;
}

const ZoomTab = ({ meetings, loading }: ZoomTabProps) => {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-medium mb-4">Live Classes for this Course</h2>
      
      {loading ? (
        <div className="space-y-6">
          {[...Array(2)].map((_, i) => (
            <Skeleton key={i} className="h-40 w-full" />
          ))}
        </div>
      ) : meetings.length > 0 ? (
        <div className="space-y-4">
          {meetings.map(meeting => (
            <ZoomMeetingCard key={meeting.id} meeting={meeting} />
          ))}
        </div>
      ) : (
        <div className="bg-gray-50 p-8 rounded-lg text-center">
          <p className="text-gray-500">No live classes have been scheduled for this course yet.</p>
        </div>
      )}
    </div>
  );
};

export default ZoomTab;
