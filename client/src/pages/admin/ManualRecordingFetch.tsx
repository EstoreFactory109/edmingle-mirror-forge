import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { 
  RefreshCw, 
  Download,
  Clock,
  Calendar,
  FileVideo,
  CheckCircle2
} from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import BatchService from '@/services/BatchService';

interface FinishedMeeting {
  batchId: string;
  batchTitle: string;
  courseName: string;
  trainerName: string;
  scheduleId: string;
  dayOfWeek: number;
  dayName: string;
  startTime: string;
  endTime: string;
  meetingEndDate: string;
  hoursSinceEnd: number;
  zoomMeetingId: string;
  status: 'ongoing' | 'finished';
  canFetch: boolean;
}

const ManualRecordingFetch: React.FC = () => {
  const [meetings, setMeetings] = useState<FinishedMeeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchingBatchId, setFetchingBatchId] = useState<string | null>(null);

  const fetchFinishedMeetings = async () => {
    setLoading(true);
    try {
      const response = await BatchService.getFinishedMeetingsWithoutRecordings();
      if (response.success && response.data) {
        setMeetings(response.data.meetings || []);
      } else {
        toast.error(response.message || 'Failed to fetch finished meetings');
        setMeetings([]);
      }
    } catch (error) {
      console.error('Error fetching finished meetings:', error);
      toast.error('Failed to fetch finished meetings');
      setMeetings([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFinishedMeetings();
  }, []);

  const handleFetchRecording = async (batchId: string) => {
    setFetchingBatchId(batchId);
    try {
      const response = await BatchService.manuallyFetchRecording(batchId);
      console.log('Fetch recording response:', response);
      
      if (response.success) {
        toast.success(response.message || 'Recording fetched and saved successfully!', {
          duration: 4000,
        });
        // Refresh the list to remove the fetched meeting
        await fetchFinishedMeetings();
      } else {
        toast.error(response.message || 'Failed to fetch recording. Please try again.', {
          duration: 5000,
        });
      }
    } catch (error) {
      console.error('Error fetching recording:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      toast.error(`Failed to fetch recording: ${errorMessage}`, {
        duration: 5000,
      });
    } finally {
      setFetchingBatchId(null);
    }
  };

  const formatTime = (time: string): string => {
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours, 10);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${displayHour}:${minutes} ${ampm}`;
  };

  const getStatusBadge = (meeting: FinishedMeeting) => {
    if (meeting.status === 'ongoing') {
      return (
        <Badge variant="default" className="bg-blue-100 text-blue-800">
          <CheckCircle2 className="h-3 w-3 mr-1" />
          Ongoing - Ready
        </Badge>
      );
    } else if (meeting.canFetch) {
      return (
        <Badge variant="default" className="bg-green-100 text-green-800">
          <CheckCircle2 className="h-3 w-3 mr-1" />
          Ready
        </Badge>
      );
    } else {
      return (
        <Badge variant="secondary" className="bg-yellow-100 text-yellow-800">
          <Clock className="h-3 w-3 mr-1" />
          Not Ready
        </Badge>
      );
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Manual Recording Fetch</h1>
          <p className="text-gray-600">
            Manually fetch recordings for finished and ongoing meetings. Buttons become active 1 hour after the meeting ended.
          </p>
        </div>

        {/* Controls */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileVideo className="h-5 w-5" />
              Finished Meetings
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex justify-end">
              <Button
                variant="outline"
                onClick={fetchFinishedMeetings}
                disabled={loading}
                className="flex items-center gap-2"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Loading State */}
        {loading && (
          <Card>
            <CardContent className="pt-6">
              <div className="space-y-4">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="flex items-center space-x-4">
                    <Skeleton className="h-12 w-12 rounded" />
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Meetings Content */}
        {!loading && (
          <>
            {meetings.length === 0 ? (
              <Card>
                <CardContent className="pt-6">
                    <div className="text-center py-12">
                    <FileVideo className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">
                      No meetings found
                    </h3>
                    <p className="text-gray-500">
                      All meetings either have recordings or are not scheduled.
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                    <FileVideo className="h-5 w-5" />
                    Meetings Without Recordings
                    <Badge variant="secondary">
                      {meetings.length} meeting{meetings.length !== 1 ? 's' : ''}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Course</TableHead>
                        <TableHead>Batch</TableHead>
                        <TableHead>Schedule</TableHead>
                        <TableHead>Trainer</TableHead>
                        <TableHead>Meeting ID</TableHead>
                        <TableHead>Ended</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {meetings.map((meeting) => (
                        <TableRow key={`${meeting.batchId}-${meeting.scheduleId}`}>
                          <TableCell>
                            <div>
                              <p className="font-medium">{meeting.courseName}</p>
                            </div>
                          </TableCell>
                          <TableCell>
                            {meeting.batchTitle}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Calendar className="h-4 w-4 text-gray-400" />
                              <div>
                                <p className="text-sm font-medium">{meeting.dayName}</p>
                                <p className="text-xs text-gray-500">
                                  {formatTime(meeting.startTime)} - {formatTime(meeting.endTime)}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            {meeting.trainerName}
                          </TableCell>
                          <TableCell>
                            <div className="font-mono text-sm text-gray-600">
                              {meeting.zoomMeetingId}
                            </div>
                          </TableCell>
                          <TableCell>
                            {meeting.status === 'ongoing' ? (
                              <div className="flex items-center gap-2">
                                <Clock className="h-4 w-4 text-blue-500" />
                                <div>
                                  <p className="text-sm font-medium text-blue-600">
                                    Ongoing
                                  </p>
                                  <p className="text-xs text-gray-500">
                                    Ends at {formatTime(meeting.endTime)}
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <Clock className="h-4 w-4 text-gray-400" />
                                <div>
                                  <p className="text-sm">
                                    {format(new Date(meeting.meetingEndDate), 'MMM d, yyyy h:mm a')}
                                  </p>
                                  <p className="text-xs text-gray-500">
                                    {meeting.hoursSinceEnd.toFixed(1)} hours ago
                                  </p>
                                </div>
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            {getStatusBadge(meeting)}
                          </TableCell>
                          <TableCell>
                            <Button
                              size="sm"
                              variant={meeting.canFetch ? "default" : "outline"}
                              onClick={() => handleFetchRecording(meeting.batchId)}
                              disabled={!meeting.canFetch || fetchingBatchId === meeting.batchId}
                              className="flex items-center gap-1"
                            >
                              {fetchingBatchId === meeting.batchId ? (
                                <>
                                  <RefreshCw className="h-3 w-3 animate-spin" />
                                  Fetching...
                                </>
                              ) : (
                                <>
                                  <Download className="h-3 w-3" />
                                  Fetch Recording
                                </>
                              )}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ManualRecordingFetch;

