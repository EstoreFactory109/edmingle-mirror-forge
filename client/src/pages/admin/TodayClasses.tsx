import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import BatchService, { TodaySchedule } from '@/services/BatchService';
import { usePagination } from '@/hooks/usePagination';
import { PaginationControls } from '@/components/admin/PaginationControls';
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from '@/components/ui/table';
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle 
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Calendar, 
  Clock, 
  Video, 
  ExternalLink, 
  RefreshCw,
  Users,
  BookOpen,
  Copy,
  Check
} from 'lucide-react';
import { toast } from 'sonner';

const TodayClasses: React.FC = () => {
  const { userRole } = useAuth();
  const [schedules, setSchedules] = useState<TodaySchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedItems, setCopiedItems] = useState<Set<string>>(new Set());

  // Check if user has admin access
  if (userRole !== 'admin') {
    return (
      <div className="flex items-center justify-center h-full">
        <h1 className="text-2xl font-bold text-red-500">
          You don't have permission to access this page
        </h1>
      </div>
    );
  }

  const fetchTodaySchedules = async (showRefreshLoader = false) => {
    try {
      if (showRefreshLoader) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const response = await BatchService.getTodaySchedules();
      
      if (response.success && response.data) {
        setSchedules(response.data.schedules || []);
        if (response.data.schedules?.length === 0) {
          toast.info('No classes scheduled for today');
        }
      } else {
        toast.error(response.message || 'Failed to fetch today\'s schedules');
        setSchedules([]);
      }
    } catch (error) {
      console.error('Error fetching today\'s schedules:', error);
      toast.error('An error occurred while fetching today\'s schedules');
      setSchedules([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchTodaySchedules();
  }, []);

  const handleRefresh = () => {
    fetchTodaySchedules(true);
  };

  const copyToClipboard = async (text: string, itemId: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedItems(prev => new Set(prev).add(itemId));
      toast.success('Copied to clipboard');
      
      // Remove the copied state after 2 seconds
      setTimeout(() => {
        setCopiedItems(prev => {
          const newSet = new Set(prev);
          newSet.delete(itemId);
          return newSet;
        });
      }, 2000);
    } catch (error) {
      console.error('Failed to copy to clipboard:', error);
      toast.error('Failed to copy to clipboard');
    }
  };

  // Pagination
  const {
    currentPage,
    totalPages,
    paginatedData: paginatedSchedules,
    goToPage,
    canGoNext,
    canGoPrevious,
    startIndex,
    endIndex,
    totalItems,
  } = usePagination({ data: schedules, itemsPerPage: 10 });

  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${displayHour}:${minutes} ${ampm}`;
  };

  const getCurrentTimeStatus = (startTime: string, endTime: string) => {
    const now = new Date();
    const currentTime = now.toTimeString().slice(0, 5);
    
    if (currentTime < startTime) {
      return { status: 'upcoming', color: 'bg-blue-100 text-blue-800' };
    } else if (currentTime >= startTime && currentTime <= endTime) {
      return { status: 'ongoing', color: 'bg-green-100 text-green-800' };
    } else {
      return { status: 'completed', color: 'bg-gray-100 text-gray-800' };
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex items-center space-x-2">
          <RefreshCw className="h-4 w-4 animate-spin" />
          <span>Loading today's classes...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Calendar className="h-6 w-6" />
            Today's Classes
          </h1>
          <p className="text-gray-600 mt-1">
            {new Date().toLocaleDateString('en-US', { 
              weekday: 'long', 
              year: 'numeric', 
              month: 'long', 
              day: 'numeric' 
            })}
          </p>
        </div>
        <Button 
          onClick={handleRefresh} 
          disabled={refreshing}
          variant="outline"
          className="flex items-center gap-2"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Classes</CardTitle>
            <BookOpen className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{schedules.length}</div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Ongoing Classes</CardTitle>
            <Video className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {schedules.filter(schedule => {
                const status = getCurrentTimeStatus(schedule.start_time, schedule.end_time);
                return status.status === 'ongoing';
              }).length}
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Upcoming Classes</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {schedules.filter(schedule => {
                const status = getCurrentTimeStatus(schedule.start_time, schedule.end_time);
                return status.status === 'upcoming';
              }).length}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Classes Table */}
      <Card>
        <CardHeader>
          <CardTitle>Class Schedule</CardTitle>
          <CardDescription>
            All classes scheduled for today - buttons are enabled/disabled based on Zoom meeting availability
          </CardDescription>
        </CardHeader>
        <CardContent>
          {schedules.length === 0 ? (
            <div className="text-center py-8">
              <Calendar className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No classes today</h3>
              <p className="text-gray-500">There are no classes scheduled for today.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Course & Batch</TableHead>
                    <TableHead>Time</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Meeting ID</TableHead>
                    <TableHead>Join Link</TableHead>
                    <TableHead>Start Link</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedSchedules.map((schedule) => {
                    const timeStatus = getCurrentTimeStatus(schedule.start_time, schedule.end_time);
                    const joinLinkId = `join-${schedule._id}`;
                    const startLinkId = `start-${schedule._id}`;
                    const meetingIdId = `meeting-${schedule._id}`;
                    
                    return (
                      <TableRow key={schedule._id}>
                        <TableCell>
                          <div>
                            <div className="font-medium">{schedule.course_title}</div>
                            <div className="text-sm text-gray-500">{schedule.batch_title}</div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Clock className="h-4 w-4 text-gray-400" />
                            <div>
                              <div className="font-medium">{formatTime(schedule.start_time)}</div>
                              <div className="text-sm text-gray-500">to {formatTime(schedule.end_time)}</div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge className={timeStatus.color}>
                            {timeStatus.status.charAt(0).toUpperCase() + timeStatus.status.slice(1)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {schedule.zoom_meeting_id ? (
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm">{schedule.zoom_meeting_id}</span>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => copyToClipboard(schedule.zoom_meeting_id!, meetingIdId)}
                                className="h-6 w-6 p-0"
                              >
                                {copiedItems.has(meetingIdId) ? (
                                  <Check className="h-3 w-3 text-green-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </Button>
                            </div>
                          ) : (
                            <span className="text-gray-400">Not available</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {schedule.zoom_join_url ? (
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  console.log('Join URL:', schedule.zoom_join_url);
                                  window.open(schedule.zoom_join_url!, '_blank');
                                }}
                                className="flex items-center gap-1"
                              >
                                <ExternalLink className="h-3 w-3" />
                                Join
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => copyToClipboard(schedule.zoom_join_url!, joinLinkId)}
                                className="h-6 w-6 p-0"
                              >
                                {copiedItems.has(joinLinkId) ? (
                                  <Check className="h-3 w-3 text-green-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                disabled
                                className="flex items-center gap-1 opacity-50"
                              >
                                <ExternalLink className="h-3 w-3" />
                                Join
                              </Button>
                              <span className="text-xs text-gray-400">No meeting</span>
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          {schedule.zoom_start_url ? (
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  console.log('Start URL:', schedule.zoom_start_url);
                                  window.open(schedule.zoom_start_url!, '_blank');
                                }}
                                className="flex items-center gap-1"
                              >
                                <Video className="h-3 w-3" />
                                Start
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => copyToClipboard(schedule.zoom_start_url!, startLinkId)}
                                className="h-6 w-6 p-0"
                              >
                                {copiedItems.has(startLinkId) ? (
                                  <Check className="h-3 w-3 text-green-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                disabled
                                className="flex items-center gap-1 opacity-50"
                              >
                                <Video className="h-3 w-3" />
                                Start
                              </Button>
                              <span className="text-xs text-gray-400">No meeting</span>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {schedules.length > 0 && (
                <PaginationControls
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPageChange={goToPage}
                  canGoNext={canGoNext}
                  canGoPrevious={canGoPrevious}
                  startIndex={startIndex}
                  endIndex={endIndex}
                  totalItems={totalItems}
                />
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default TodayClasses;
