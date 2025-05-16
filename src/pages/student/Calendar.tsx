
import React, { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useZoomMeetings } from '@/hooks/useZoomMeetings';
import ZoomMeetingCard from '@/components/student/ZoomMeetingCard';
import { Skeleton } from '@/components/ui/skeleton';

const Calendar = () => {
  const [showPastMeetings, setShowPastMeetings] = useState(false);
  const { meetings, loading } = useZoomMeetings(undefined, showPastMeetings);

  const upcomingMeetings = meetings.filter(meeting => 
    new Date(meeting.start_time) >= new Date(Date.now() - 24 * 60 * 60 * 1000)
  );
  
  const pastMeetings = meetings.filter(meeting => 
    new Date(meeting.start_time) < new Date(Date.now() - 24 * 60 * 60 * 1000)
  );

  return (
    <div className="container p-6 max-w-6xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Class Calendar</h1>
        <p className="text-gray-600">View your upcoming and past live classes</p>
      </div>

      <Tabs defaultValue="upcoming" className="w-full" onValueChange={(value) => setShowPastMeetings(value === 'past')}>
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
          ) : upcomingMeetings.length > 0 ? (
            <div className="space-y-6">
              {upcomingMeetings.map(meeting => (
                <ZoomMeetingCard key={meeting.id} meeting={meeting} />
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="p-6 text-center">
                <p className="text-gray-500">No upcoming classes scheduled.</p>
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
          ) : pastMeetings.length > 0 ? (
            <div className="space-y-6">
              {pastMeetings.map(meeting => (
                <ZoomMeetingCard key={meeting.id} meeting={meeting} />
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="p-6 text-center">
                <p className="text-gray-500">No past class records found.</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Calendar;
