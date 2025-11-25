import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useAppSelector } from '@/store/hooks';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { 
  Clock, 
  GraduationCap,
  ExternalLink,
  Video,
  Play,
  Copy,
  Eye,
  EyeOff
} from 'lucide-react';
import SubBatchService, { SubBatch } from '@/services/SubBatchService';

interface ExtraClass extends SubBatch {
  batchTitle?: string;
  courseName?: string;
  scheduleCount?: number;
}

const ExtraClasses = () => {
  const { user } = useAuth();
  const reduxUser = useAppSelector((state) => state.user.user);
  const [extraClasses, setExtraClasses] = useState<ExtraClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [schedulePopupOpen, setSchedulePopupOpen] = useState(false);
  const [selectedExtraClassForSchedule, setSelectedExtraClassForSchedule] = useState<ExtraClass | null>(null);
  const [recordingDialogOpen, setRecordingDialogOpen] = useState(false);
  const [selectedRecording, setSelectedRecording] = useState<{ url: string; password?: string; batchTitle?: string } | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (user && reduxUser?.userId) {
      fetchExtraClasses();
    }
  }, [user, reduxUser?.userId]);

  const fetchExtraClasses = async () => {
    if (!reduxUser?.userId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      
      // Fetch all subBatches
      const response = await SubBatchService.getAllSubBatches();
      
      if (response.success && response.data) {
        const allSubBatches = Array.isArray(response.data) 
          ? response.data 
          : (response.data as any).subBatches || [];
        
        // Filter subBatches where the current student is enrolled and endDate is in the future
        const studentId = reduxUser.userId;
        const currentDate = new Date();
        // Set time to midnight for date comparison (only compare dates, not times)
        currentDate.setHours(0, 0, 0, 0);
        
        const enrolledExtraClasses = allSubBatches.filter((subBatch: SubBatch) => {
          // Check if student is enrolled
          const studentIds = Array.isArray(subBatch.studentId) 
            ? subBatch.studentId.map((s: any) => {
                // Handle both populated objects and IDs
                if (typeof s === 'string') return s;
                return s._id || s.id || s;
              })
            : [];
          
          const isEnrolled = studentIds.includes(studentId);
          
          // Check if endDate is in the future or today
          const endDate = subBatch.endDate ? new Date(subBatch.endDate) : null;
          if (endDate) {
            endDate.setHours(0, 0, 0, 0);
            const isNotExpired = endDate >= currentDate;
            return isEnrolled && isNotExpired;
          }
          
          // If no endDate, only check enrollment
          return isEnrolled;
        });

        // Format the data for display
        const formattedExtraClasses: ExtraClass[] = enrolledExtraClasses.map((subBatch: SubBatch) => {
          const batch = subBatch.batchId as any;
          const schedules = Array.isArray(subBatch.schedule) ? subBatch.schedule : [];
          
          // Extract course name - handle both populated object and ID string
          let courseName = 'Unknown Course';
          if (batch?.course_id) {
            if (typeof batch.course_id === 'object' && batch.course_id.title) {
              courseName = batch.course_id.title;
            } else if (typeof batch.course_id === 'string') {
              // If it's still a string ID, we can't get the title without another query
              // But with nested populate, it should be an object
              courseName = 'Unknown Course';
            }
          }
          
          return {
            ...subBatch,
            batchTitle: batch?.title || 'Unknown Batch',
            courseName: courseName,
            scheduleCount: schedules.length
          };
        });

        setExtraClasses(formattedExtraClasses);
      } else {
        toast.error(response.message || "Failed to load extra classes");
        setExtraClasses([]);
      }
    } catch (error) {
      console.error("Error fetching extra classes:", error);
      toast.error("Error loading extra classes");
      setExtraClasses([]);
    } finally {
      setLoading(false);
    }
  };

  // Format time helper
  const formatTime = (time: string) => {
    if (!time) return "";
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes}${ampm}`;
  };

  // Get day name helper
  const getDayName = (dayNumber: number) => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[dayNumber] || 'Unknown';
  };

  // Handle view schedule
  const handleViewSchedule = (extraClass: ExtraClass) => {
    setSelectedExtraClassForSchedule(extraClass);
    setSchedulePopupOpen(true);
  };

  // Handle view recording
  const handleViewRecording = (extraClass: ExtraClass) => {
    const batch = extraClass.batchId as any;
    const recordingUrl = batch?.zoom_meeting_recording_url;
    const recordingPassword = batch?.zoom_meeting_recording_password;
    
    if (recordingUrl) {
      setSelectedRecording({
        url: recordingUrl,
        password: recordingPassword,
        batchTitle: extraClass.batchTitle
      });
      setShowPassword(false); // Reset password visibility when opening dialog
      setRecordingDialogOpen(true);
    }
  };

  // Copy password to clipboard
  const copyPassword = async (password: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(password);
        toast.success('Password copied to clipboard');
      } else {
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

  // Copy URL to clipboard
  const copyUrl = async (url: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
        toast.success('Recording URL copied to clipboard');
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = url;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        
        try {
          const successful = document.execCommand('copy');
          if (successful) {
            toast.success('Recording URL copied to clipboard');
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
      toast.error('Failed to copy URL. Please try selecting and copying manually.');
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-pregnancy101-primary mx-auto mb-4"></div>
            <p className="text-gray-500">Loading extra classes...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Extra Classes</h1>
        <p className="text-gray-600">
          View all your extra classes and their schedules
        </p>
      </div>

      {extraClasses.length === 0 ? (
        <Card>
          <CardContent className="py-12">
            <div className="text-center">
              <GraduationCap className="h-16 w-16 mx-auto mb-4 text-gray-400" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">No Extra Classes</h3>
              <p className="text-gray-500">
                You are not enrolled in any extra classes at the moment.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Batch</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Schedule</TableHead>
                  <TableHead>Recording</TableHead>
                  <TableHead className="text-right">Join</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {extraClasses.map((extraClass, index) => {
                  const schedules = Array.isArray(extraClass.schedule) ? extraClass.schedule : [];
                  const batch = extraClass.batchId as any;
                  const zoomJoinUrl = batch?.zoom_join_url;
                  const recordingUrl = batch?.zoom_meeting_recording_url;
                  const recordingPassword = batch?.zoom_meeting_recording_password;
                  
                  return (
                    <TableRow key={(extraClass as any)._id || extraClass.id || `extra-class-${index}`}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <GraduationCap className="h-4 w-4 text-gray-500" />
                          {extraClass.batchTitle || "N/A"}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm text-gray-600">{extraClass.courseName || "N/A"}</span>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleViewSchedule(extraClass)}
                          className="h-8 px-3 text-xs"
                        >
                          <Clock className="h-3 w-3 mr-1" />
                          View Schedule
                        </Button>
                      </TableCell>
                      <TableCell>
                        {recordingUrl ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleViewRecording(extraClass)}
                            className="h-8 px-3 text-xs"
                          >
                            <Video className="h-3 w-3 mr-1" />
                            Watch Recording
                          </Button>
                        ) : (
                          <span className="text-sm text-gray-500 italic">No recording</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {zoomJoinUrl ? (
                          <Button
                            size="sm"
                            className="bg-edmingle-primary hover:bg-edmingle-primary/90 text-white font-medium"
                            onClick={() => window.open(zoomJoinUrl, '_blank')}
                          >
                            <Play className="h-4 w-4 mr-2" />
                            Join
                            <ExternalLink className="h-4 w-4 ml-2" />
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled
                            className="text-gray-500 border-gray-300"
                            title="Join URL not available"
                          >
                            <Video className="h-4 w-4 mr-2" />
                            Join
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Schedule Popup Dialog */}
      <Dialog open={schedulePopupOpen} onOpenChange={setSchedulePopupOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Schedule Details</DialogTitle>
            <DialogDescription>
              {selectedExtraClassForSchedule?.batchTitle || "Extra Class Schedule"}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            {selectedExtraClassForSchedule?.schedule && Array.isArray(selectedExtraClassForSchedule.schedule) && selectedExtraClassForSchedule.schedule.length > 0 ? (
              <ul className="space-y-3">
                {selectedExtraClassForSchedule.schedule.map((schedule: any, index: number) => {
                  // Handle both populated objects and IDs
                  const scheduleData = typeof schedule === 'object' && schedule !== null 
                    ? schedule 
                    : null;
                  
                  if (!scheduleData || scheduleData.day_of_week === undefined) {
                    return null; // Skip invalid schedule entries
                  }

                  const dayName = getDayName(scheduleData.day_of_week);
                  const startTime = formatTime(scheduleData.start_time || '');
                  const endTime = formatTime(scheduleData.end_time || '');
                  
                  return (
                    <li key={scheduleData._id || scheduleData.id || index} className="flex items-start gap-3 p-3 border rounded-lg hover:bg-gray-50">
                      <Clock className="h-5 w-5 text-gray-500 mt-0.5" />
                      <div className="flex-1">
                        <div className="font-medium text-gray-900">{dayName}</div>
                        <div className="text-sm text-gray-600 mt-1">
                          {startTime} - {endTime}
                        </div>
                        {scheduleData.emailforTheMeeting && (
                          <div className="text-xs text-gray-500 mt-1">
                            Email: {scheduleData.emailforTheMeeting}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="text-center py-8 text-gray-500">
                <Clock className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>No schedule defined for this extra class</p>
                <p className="text-sm mt-1">Schedules are automatically fetched from the associated batch</p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSchedulePopupOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Recording Dialog */}
      <Dialog open={recordingDialogOpen} onOpenChange={setRecordingDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Recording Details</DialogTitle>
            <DialogDescription>
              {selectedRecording?.batchTitle || "Extra Class Recording"}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            {/* Recording URL */}
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Recording URL</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={selectedRecording?.url || ''}
                  className="flex-1 px-3 py-2 text-sm border rounded-md bg-gray-50 text-gray-700"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => selectedRecording?.url && copyUrl(selectedRecording.url)}
                  className="shrink-0"
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Recording Password */}
            {selectedRecording?.password && (
              <div>
                <label className="text-sm font-medium text-gray-700 mb-2 block">Recording Password</label>
                <div className="flex items-center gap-2">
                  <input
                    type={showPassword ? "text" : "password"}
                    readOnly
                    value={selectedRecording.password}
                    className="flex-1 px-3 py-2 text-sm border rounded-md bg-gray-50 text-gray-700 font-mono"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowPassword(!showPassword)}
                    className="shrink-0"
                    title={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => selectedRecording.password && copyPassword(selectedRecording.password)}
                    className="shrink-0"
                    title="Copy password"
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {!selectedRecording?.password && (
              <p className="text-sm text-gray-500 italic">No password required for this recording</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecordingDialogOpen(false)}>
              Close
            </Button>
            <Button
              onClick={() => {
                if (selectedRecording?.url) {
                  window.open(selectedRecording.url, '_blank');
                }
              }}
              className="bg-edmingle-primary hover:bg-edmingle-primary/90 text-white"
            >
              <Video className="h-4 w-4 mr-2" />
              Open Recording
              <ExternalLink className="h-4 w-4 ml-2" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ExtraClasses;

