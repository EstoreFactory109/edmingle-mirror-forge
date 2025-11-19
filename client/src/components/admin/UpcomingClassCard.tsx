import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Clock, 
  Video, 
  ExternalLink, 
  Users, 
  Calendar,
  ArrowRight,
  Copy,
  Check
} from 'lucide-react';
import { toast } from 'sonner';
import BatchService, { TodaySchedule } from '@/services/BatchService';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';

const UpcomingClassCard: React.FC = () => {
  const [schedules, setSchedules] = useState<TodaySchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedItems, setCopiedItems] = useState<Set<string>>(new Set());

  const fetchTodaySchedules = async () => {
    try {
      setLoading(true);
      const response = await BatchService.getTodaySchedules();
      
      if (response.success && response.data) {
        setSchedules(response.data.schedules || []);
      } else {
        setSchedules([]);
      }
    } catch (error) {
      console.error('Error fetching today\'s schedules:', error);
      setSchedules([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTodaySchedules();
  }, []);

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

  const getNextClass = () => {
    const now = new Date();
    const currentTime = now.toTimeString().slice(0, 5);
    
    // First, check for ongoing classes (current time is between start and end time)
    const ongoingClasses = schedules.filter(schedule => {
      return currentTime >= schedule.start_time && currentTime <= schedule.end_time;
    });
    
    // If there are ongoing classes, return the first one
    if (ongoingClasses.length > 0) {
      // Sort by start time and return the first one
      return {
        class: ongoingClasses.sort((a, b) => a.start_time.localeCompare(b.start_time))[0],
        type: 'ongoing' as const
      };
    }
    
    // If no ongoing classes, filter for upcoming classes (start time is after current time)
    const upcomingClasses = schedules.filter(schedule => {
      return schedule.start_time > currentTime;
    });
    
    // Sort by start time and return the first one (next upcoming)
    if (upcomingClasses.length > 0) {
      return {
        class: upcomingClasses.sort((a, b) => a.start_time.localeCompare(b.start_time))[0],
        type: 'upcoming' as const
      };
    }
    
    return null;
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

  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${displayHour}:${minutes} ${ampm}`;
  };

  const getTimeUntilClass = (startTime: string) => {
    const now = new Date();
    const [hours, minutes] = startTime.split(':');
    const classTime = new Date();
    classTime.setHours(parseInt(hours), parseInt(minutes), 0, 0);
    
    const diffMs = classTime.getTime() - now.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffMinutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    
    if (diffHours > 0) {
      return `${diffHours}h ${diffMinutes}m`;
    } else if (diffMinutes > 0) {
      return `${diffMinutes}m`;
    } else {
      return 'Starting now';
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Current Class
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
            <span className="ml-2">Loading...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  const classData = getNextClass();
  const nextClass = classData?.class;

  if (!nextClass) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Current Class
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <Calendar className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No classes today</h3>
            <p className="text-gray-500 mb-4">There are no ongoing or upcoming classes for today.</p>
            <Link to="/admin/today-classes">
              <Button variant="outline" className="flex items-center gap-2">
                View All Today's Classes
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  const timeStatus = getCurrentTimeStatus(nextClass.start_time, nextClass.end_time);
  const timeUntilClass = classData?.type === 'ongoing' 
    ? 'Class in progress' 
    : getTimeUntilClass(nextClass.start_time);
  const cardTitle = classData?.type === 'ongoing' 
    ? 'Ongoing Class' 
    : 'Next Upcoming Class';
  const joinLinkId = `join-${nextClass._id}`;
  const startLinkId = `start-${nextClass._id}`;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {classData?.type === 'ongoing' ? (
            <Video className="h-5 w-5" />
          ) : (
            <Clock className="h-5 w-5" />
          )}
          {cardTitle}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {/* Header Section - Class Info and Status */}
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <h3 className="font-semibold text-lg text-gray-900">{nextClass.course_title}</h3>
              <p className="text-sm text-gray-600 mt-1">{nextClass.batch_title}</p>
            </div>
            <Badge className={timeStatus.color}>
              {timeStatus.status.charAt(0).toUpperCase() + timeStatus.status.slice(1)}
            </Badge>
          </div>

          {/* Time Information Row */}
          <div className="flex items-center justify-between bg-gray-50 p-3 rounded-lg">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-gray-500" />
              <span className="font-medium text-gray-900">
                {formatTime(nextClass.start_time)} - {formatTime(nextClass.end_time)}
              </span>
            </div>
            <div className="text-right">
              <p className={`text-sm font-medium ${
                classData?.type === 'ongoing' 
                  ? 'text-green-600' 
                  : 'text-blue-600'
              }`}>
                {classData?.type === 'ongoing' ? 'Status: ' : 'Starts in: '}
                {timeUntilClass}
              </p>
            </div>
          </div>

          {/* Meeting Links Section */}
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-gray-700">Meeting Links</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {nextClass.zoom_join_url && (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => window.open(nextClass.zoom_join_url!, '_blank')}
                    className="flex items-center gap-2 flex-1"
                  >
                    <Users className="h-4 w-4" />
                    Join Class
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => copyToClipboard(nextClass.zoom_join_url!, joinLinkId)}
                    className="px-2"
                  >
                    {copiedItems.has(joinLinkId) ? (
                      <Check className="h-4 w-4 text-green-600" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              )}

              {nextClass.zoom_start_url && (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      try {
                        // Create attendance record
                        const token = localStorage.getItem('authToken');
                        const batchId = nextClass.batch_id;
                        
                        if (batchId) {
                          const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.batch.createAttendance}`, {
                            method: 'POST',
                            headers: {
                              'Content-Type': 'application/json',
                              ...(token && { 'Authorization': `Bearer ${token}` }),
                            },
                            credentials: 'include',
                            body: JSON.stringify({ batch_id: batchId }),
                          });
                          
                          if (!response.ok) {
                            console.error('Failed to create attendance');
                          }
                        }
                      } catch (error) {
                        console.error('Error creating attendance:', error);
                      }
                      
                      // Open Zoom link
                      window.open(nextClass.zoom_start_url!, '_blank');
                    }}
                    className="flex items-center gap-2 flex-1"
                  >
                    <Video className="h-4 w-4" />
                    Start Meeting
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => copyToClipboard(nextClass.zoom_start_url!, startLinkId)}
                    className="px-2"
                  >
                    {copiedItems.has(startLinkId) ? (
                      <Check className="h-4 w-4 text-green-600" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              )}

              {!nextClass.zoom_join_url && !nextClass.zoom_start_url && (
                <div className="col-span-2">
                  <p className="text-sm text-gray-500 text-center py-3 bg-gray-50 rounded-lg">
                    No meeting links available
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Footer - View All Classes Link */}
          <div className="pt-3 border-t border-gray-200">
            <Link to="/admin/today-classes">
              <Button variant="ghost" className="flex items-center gap-2 text-sm">
                View All Today's Classes
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default UpcomingClassCard;
