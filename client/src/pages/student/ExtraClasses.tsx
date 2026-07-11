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
  EyeOff,
  Calendar
} from 'lucide-react';
import SubBatchService, { SubBatch } from '@/services/SubBatchService';
import {
  createISTDate,
  getNowIST,
  getCurrentISTTime,
  getCurrentISTDayOfWeek,
  createISTDateWithOffset,
  getISTDateNumber
} from '@/utils/istTimeUtils';

// Unified interface for both SubBatch and ExtraClass display
interface UnifiedExtraClass {
  id: string;
  type: 'subbatch' | 'extraclass'; // To distinguish the source
  displayTitle: string; // Batch title or "Extra Class"
  courseName?: string;
  date?: Date; // For extra classes (specific date)
  startTime?: string;
  endTime?: string;
  schedule?: any[]; // For sub-batches (weekly schedule)
  zoomJoinUrl?: string;
  zoomStartUrl?: string;
  recordingUrl?: string;
  recordingPassword?: string;
  recordings?: any[];
  trainerName?: string;
  isRecurring?: boolean; // true for occurrences of a permanent (recurring) class
  parentId?: string; // template id for permanent occurrences (used to collapse to one row)
  originalData: any; // Keep original data for popup details
}

const ExtraClasses = () => {
  const { user } = useAuth();
  const reduxUser = useAppSelector((state) => state.user.user);
  const [unifiedClasses, setUnifiedClasses] = useState<UnifiedExtraClass[]>([]);
  const [loading, setLoading] = useState(true);
  // Distinguishes a genuine "no classes" from a failed load (auth/network). Without this,
  // a 401/expired session silently rendered the "No Extra Classes" empty state.
  const [loadFailed, setLoadFailed] = useState(false);
  const [schedulePopupOpen, setSchedulePopupOpen] = useState(false);
  const [selectedClassForSchedule, setSelectedClassForSchedule] = useState<UnifiedExtraClass | null>(null);
  const [recordingDialogOpen, setRecordingDialogOpen] = useState(false);
  const [selectedRecording, setSelectedRecording] = useState<{ url: string; password?: string; title?: string } | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [demoClassJoinUrl, setDemoClassJoinUrl] = useState<string | null>(null);

  // Check if it's Thursday and past 6:30 PM IST (server-independent IST check)
  const isDemoClassJoinable = (): boolean => {
    const nowISTDay = getCurrentISTDayOfWeek();
    if (nowISTDay !== 4) return false; // Not Thursday
    const nowISTTime = getCurrentISTTime(); // HH:MM in IST
    return nowISTTime >= '18:30';
  };

  useEffect(() => {
    if (user && reduxUser?.userId) {
      fetchAllClasses();
    }
  }, [user, reduxUser?.userId]);

  const fetchAllClasses = async () => {
    // Only require a logged-in user. Auth rides the httpOnly `accessToken` cookie
    // (sent via credentials:'include'), so we must NOT gate on reduxUser.accessToken —
    // Google-login users have no token in Redux/localStorage (it's cookie-only), and
    // this guard was silently blocking their fetch, showing "No Extra Classes".
    if (!reduxUser?.userId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setLoadFailed(false);

      // Fetch both SubBatches and ExtraClasses in parallel
      const [subBatchesResult, extraClassesResult] = await Promise.all([
        fetchSubBatches(),
        fetchExtraClasses()
      ]);

      // If student is enrolled in any subBatch, fetch the Demo Class join link
      if (subBatchesResult.length > 0) {
        try {
          const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.dashboard.getDemoClassMeeting}`, {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${reduxUser?.accessToken}`,
              'Content-Type': 'application/json',
            },
            credentials: 'include',
          });
          if (response.ok) {
            const data = await response.json();
            if (data.data?.join_url) {
              setDemoClassJoinUrl(data.data.join_url);
            }
          }
        } catch (error) {
          console.error('Error fetching demo class meeting:', error);
        }
      }

      // Merge both results
      const allClasses = [...subBatchesResult, ...extraClassesResult];
      
      // Sort by date (extra classes) or by creation date
      allClasses.sort((a, b) => {
        // Put upcoming classes first
        if (a.date && b.date) {
          return new Date(a.date).getTime() - new Date(b.date).getTime();
        }
        if (a.date) return -1;
        if (b.date) return 1;
        return 0;
      });

      setUnifiedClasses(allClasses);
    } catch (error) {
      console.error("Error fetching classes:", error);
      setLoadFailed(true);
      toast.error("Couldn't load your classes. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const fetchSubBatches = async (): Promise<UnifiedExtraClass[]> => {
    try {
      const response = await SubBatchService.getAllSubBatches();
      
      if (response.success && response.data) {
        const allSubBatches = Array.isArray(response.data) 
          ? response.data 
          : (response.data as any).subBatches || [];
        
        const studentId = reduxUser?.userId;
        // Compare by IST calendar day so access flips at IST midnight for every viewer.
        const todayNum = getISTDateNumber(new Date());

        // Filter subBatches where the current student is enrolled
        const enrolledSubBatches = allSubBatches.filter((subBatch: SubBatch) => {
          const studentIds = Array.isArray(subBatch.studentId) 
            ? subBatch.studentId.map((s: any) => {
                if (typeof s === 'string') return s;
                return s._id || s.id || s;
              })
            : [];
          
          const isEnrolled = studentIds.includes(studentId);
          
          // Check if endDate is in the future or today (by IST calendar day)
          if (subBatch.endDate) {
            const isNotExpired = getISTDateNumber(new Date(subBatch.endDate)) >= todayNum;
            return isEnrolled && isNotExpired;
          }
          
          return isEnrolled;
        });

        // Helper to calculate the next upcoming class instance (in IST) from a list of schedules
        const getNextScheduleInstance = (schedules: any[]): { date: Date; startTime: string; endTime?: string } | null => {
          if (!Array.isArray(schedules) || schedules.length === 0) return null;

          const now = new Date(); // Base date for calculations
          const currentISTDayOfWeek = getCurrentISTDayOfWeek(); // Day of week in IST
          const currentISTTime = getCurrentISTTime(); // Time in IST (HH:MM)

          let best: { date: Date; startTime: string; endTime?: string } | null = null;

          schedules.forEach((schedule: any) => {
            const scheduleData = typeof schedule === 'object' && schedule !== null
              ? schedule
              : null;

            if (!scheduleData || scheduleData.day_of_week === undefined || !scheduleData.start_time) {
              return;
            }

            const scheduleDay = scheduleData.day_of_week;
            const scheduleTime: string = scheduleData.start_time || '00:00';
            const scheduleEndTime: string = scheduleData.end_time || scheduleTime;
            const [hours, minutes] = scheduleTime.split(':').map(Number);

            // Calculate days until this schedule day (in IST)
            let daysUntil = scheduleDay - currentISTDayOfWeek;

            // Skip to next week only if the day has passed OR class has already ended today
            if (daysUntil < 0 || (daysUntil === 0 && scheduleEndTime <= currentISTTime)) {
              daysUntil += 7;
            }

            // Create the class date in IST
            const classDate = createISTDateWithOffset(now, daysUntil, hours, minutes);

            if (!best || classDate.getTime() < best.date.getTime()) {
              best = {
                date: classDate,
                startTime: scheduleData.start_time,
                endTime: scheduleData.end_time
              };
            }
          });

          return best;
        };

        // Format to unified structure
        return enrolledSubBatches.map((subBatch: SubBatch): UnifiedExtraClass => {
          const batch = subBatch.batchId as any;
          const schedules = Array.isArray(subBatch.schedule) ? subBatch.schedule : [];

          // Calculate next upcoming class instance from schedules (for join button timing)
          const nextInstance = getNextScheduleInstance(schedules);
          
          let courseName = 'Unknown Course';
          if (batch?.course_id) {
            if (typeof batch.course_id === 'object' && batch.course_id.title) {
              courseName = batch.course_id.title;
            }
          }
          
          return {
            id: (subBatch as any)._id || subBatch.id || `subbatch-${Math.random()}`,
            type: 'subbatch',
            displayTitle: batch?.title || 'Extra Batch',
            courseName: courseName,
            date: nextInstance?.date,
            startTime: nextInstance?.startTime,
            endTime: nextInstance?.endTime,
            schedule: schedules,
            zoomJoinUrl: batch?.zoom_join_url,
            recordingUrl: batch?.zoom_meeting_recording_url,
            recordingPassword: batch?.zoom_meeting_recording_password,
            recordings: batch?.recordings,
            originalData: subBatch
          };
        });
      }
      return [];
    } catch (error) {
      console.error("Error fetching sub-batches:", error);
      return [];
    }
  };

  const fetchExtraClasses = async (): Promise<UnifiedExtraClass[]> => {
    try {
      // Send the Bearer token only when we actually have one; auth otherwise rides the
      // httpOnly cookie (credentials:'include'). Avoids sending "Bearer undefined" for
      // Google-login users whose token is cookie-only.
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (reduxUser?.accessToken) headers['Authorization'] = `Bearer ${reduxUser.accessToken}`;
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.extraClass.studentMyClasses}`, {
        method: 'GET',
        headers,
        credentials: 'include'
      });

      if (!response.ok) {
        // Surface the failure (auth/network) instead of silently returning [] — that
        // made an expired session look identical to "you have no extra classes".
        console.error('Failed to fetch extra classes:', response.status);
        throw new Error(`extra-class fetch failed (${response.status})`);
      }

      const data = await response.json();
      const extraClasses = data.data || [];
      
      // Format to unified structure
      const mapped: UnifiedExtraClass[] = extraClasses.map((ec: any): UnifiedExtraClass => {
        const trainer = ec.trainer_id;
        const trainerName = trainer 
          ? `${trainer.first_name || ''} ${trainer.last_name || ''}`.trim() 
          : undefined;
        
        // Get the latest recording if available
        const latestRecording = ec.recordings && ec.recordings.length > 0 
          ? ec.recordings[ec.recordings.length - 1] 
          : null;
        
        // Debug: Log the URLs from API
        console.log('Student ExtraClass API data:', {
          id: ec._id,
          zoom_join_url: ec.zoom_join_url,
          zoom_start_url: ec.zoom_start_url,
          areEqual: ec.zoom_join_url === ec.zoom_start_url
        });
        
        return {
          id: ec._id || ec.id || `extraclass-${Math.random()}`,
          type: 'extraclass',
          displayTitle: 'Supplementary Class',
          date: ec.date ? new Date(ec.date) : undefined,
          startTime: ec.start_time,
          endTime: ec.end_time,
          zoomJoinUrl: ec.zoom_join_url,
          zoomStartUrl: ec.zoom_start_url,
          recordingUrl: latestRecording?.recording_url,
          recordingPassword: latestRecording?.recording_password || ec.zoom_meeting_password,
          recordings: ec.recordings,
          trainerName: trainerName,
          isRecurring: ec.class_type === 'permanent',
          parentId: ec.parent_extra_class_id || undefined,
          originalData: ec
        };
      });

      // Collapse permanent (recurring) classes to ONE row each: the backend materializes a
      // rolling 45-day window of occurrences, but showing all of them is confusing. We show
      // a single row per recurring class whose date/time/join-link is the current-or-next
      // session (and it rolls forward as sessions pass). Temporary classes are untouched —
      // each temporary class stays its own row.
      return collapsePermanentOccurrences(mapped);
    } catch (error) {
      // Re-throw so fetchAllClasses can show a distinct "couldn't load" state and retry,
      // rather than masking a failed load as an empty class list.
      console.error("Error fetching extra classes:", error);
      throw error;
    }
  };

  // Combine a UnifiedExtraClass's date + "HH:MM" into an IST Date for comparison.
  const sessionDateTime = (c: UnifiedExtraClass, time?: string): Date | null => {
    if (!c.date || !time) return null;
    const [h, m] = time.split(':').map(Number);
    return createISTDate(new Date(c.date), h, m);
  };

  // Keep temporary classes as-is; for each permanent class (grouped by template) keep only
  // the current/next session (earliest one that hasn't ended), falling back to the most
  // recent past session. Recordings from all sessions are merged onto the surviving row so
  // students can still watch previous sessions.
  const collapsePermanentOccurrences = (items: UnifiedExtraClass[]): UnifiedExtraClass[] => {
    const now = getNowIST();
    const temporary = items.filter((i) => !i.isRecurring);
    const groups = new Map<string, UnifiedExtraClass[]>();
    for (const i of items.filter((i) => i.isRecurring)) {
      const key = i.parentId || i.id;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(i);
    }

    const nowMs = now.getTime();
    const THIRTY_MIN = 30 * 60 * 1000;
    const SEVENTYTWO_H = 72 * 60 * 60 * 1000;

    const collapsed: UnifiedExtraClass[] = [];
    for (const group of groups.values()) {
      group.sort((a, b) => (sessionDateTime(a, a.startTime)?.getTime() ?? 0) - (sessionDateTime(b, b.startTime)?.getTime() ?? 0));

      // Which single session to surface, in priority order:
      //  1) a session that's ongoing or within its 30-min join window (so Join is live),
      //  2) the most recent session that ended within the last 72h (keep it visible so the
      //     student can still watch its recording — matches the 72h recording retention),
      //  3) otherwise the next upcoming session.
      const ongoing = group.find((g) => {
        const s = sessionDateTime(g, g.startTime);
        const e = sessionDateTime(g, g.endTime);
        return s && e && nowMs >= s.getTime() - THIRTY_MIN && nowMs <= e.getTime();
      });
      const recentlyCompleted = [...group].reverse().find((g) => {
        const e = sessionDateTime(g, g.endTime);
        return e ? e.getTime() < nowMs && nowMs - e.getTime() <= SEVENTYTWO_H : false;
      });
      const upcoming = group.find((g) => {
        const e = sessionDateTime(g, g.endTime);
        return e ? e.getTime() >= nowMs : true;
      });
      const currentOrNext = ongoing || recentlyCompleted || upcoming || group[group.length - 1];

      // Merge every session's recordings (latest first) so past recordings stay accessible.
      const allRecordings = group
        .flatMap((g) => g.recordings || [])
        .sort((a: any, b: any) => new Date(b.recorded_at || 0).getTime() - new Date(a.recorded_at || 0).getTime());
      const latest = allRecordings[0];

      collapsed.push({
        ...currentOrNext,
        recordings: allRecordings,
        recordingUrl: latest?.recording_url || currentOrNext.recordingUrl,
        recordingPassword: latest?.recording_password || currentOrNext.recordingPassword,
      });
    }

    return [...temporary, ...collapsed];
  };

  // Format time helper
  const formatTime = (time: string) => {
    if (!time) return "";
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes} ${ampm}`;
  };

  // Format date helper
  const formatDate = (date: Date | string | undefined) => {
    if (!date) return "";
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    return dateObj.toLocaleDateString("en-US", { 
      weekday: 'short',
      month: 'short', 
      day: 'numeric' 
    });
  };

  // Get day name helper
  const getDayName = (dayNumber: number) => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[dayNumber] || 'Unknown';
  };

  // Check if class is today (by IST calendar day)
  const isToday = (date: Date | undefined) => {
    if (!date) return false;
    return getISTDateNumber(new Date(date)) === getISTDateNumber(new Date());
  };

  // Check if class is upcoming (today or later, by IST calendar day)
  const isUpcoming = (date: Date | undefined) => {
    if (!date) return true; // Sub-batches are considered ongoing
    return getISTDateNumber(new Date(date)) >= getISTDateNumber(new Date());
  };

  // Helper function to check if meeting is within 15 minutes of starting or is ongoing (in IST)
  const canJoinMeeting = (classItem: UnifiedExtraClass) => {
    if (!classItem.date || !classItem.startTime) return false;

    // Combine date and startTime to create full datetime in IST
    const baseDate = new Date(classItem.date);
    const [startHours, startMinutes] = classItem.startTime.split(':').map(Number);

    // Create the class start date in IST
    const classStart = createISTDate(baseDate, startHours, startMinutes);

    // If end time is available, calculate end time and allow joining while class is ongoing
    const nowIST = getNowIST(); // Current time in IST
    if (classItem.endTime) {
      const [endHours, endMinutes] = classItem.endTime.split(':').map(Number);
      const classEnd = createISTDate(baseDate, endHours, endMinutes);

      // Allow joining if current time is between start and end
      if (nowIST >= classStart && nowIST <= classEnd) {
        return true;
      }
    }

    const timeDiff = classStart.getTime() - nowIST.getTime();
    // Reveal the join link 30 min before start to match the backend, which creates the
    // Zoom meeting ~30 min ahead. A tighter 15-min gate hid the link during the window
    // where it already existed, so students saw "Pending" while the class was ready.
    const thirtyMinutesInMs = 30 * 60 * 1000;

    // Return true if meeting is within 30 minutes (and not in the past)
    return timeDiff >= 0 && timeDiff <= thirtyMinutesInMs;
  };

  // Handle view schedule/details
  const handleViewSchedule = (classItem: UnifiedExtraClass) => {
    setSelectedClassForSchedule(classItem);
    setSchedulePopupOpen(true);
  };

  // Handle view recording
  const handleViewRecording = (classItem: UnifiedExtraClass) => {
    const recordingUrl = classItem.recordingUrl;
    const recordingPassword = classItem.recordingPassword;
    
    if (recordingUrl) {
      setSelectedRecording({
        url: recordingUrl,
        password: recordingPassword,
        title: classItem.displayTitle
      });
      setShowPassword(false);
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
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
            toast.success('Password copied to clipboard');
      }
    } catch (error) {
      toast.error('Failed to copy password');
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
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
            toast.success('Recording URL copied to clipboard');
      }
    } catch (error) {
      toast.error('Failed to copy URL');
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto w-full max-w-6xl min-w-0 px-4 py-6 sm:py-8">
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
    <div className="container mx-auto w-full max-w-6xl min-w-0 px-4 py-6 sm:py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-2 sm:text-3xl">Extra Classes</h1>
        <p className="text-gray-600">
          View all your extra classes, supplementary sessions, and their schedules
        </p>
      </div>

      {loadFailed ? (
        <Card>
          <CardContent className="py-12">
            <div className="text-center">
              <GraduationCap className="h-16 w-16 mx-auto mb-4 text-gray-400" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Couldn't load your classes</h3>
              <p className="text-gray-500 mb-4">
                Something went wrong loading your extra classes. If this keeps happening, try signing out and back in.
              </p>
              <Button variant="outline" onClick={() => fetchAllClasses()}>Retry</Button>
            </div>
          </CardContent>
        </Card>
      ) : unifiedClasses.length === 0 ? (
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
            <div className="w-full overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Class</TableHead>
                  <TableHead>Date/Schedule</TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Recording</TableHead>
                  <TableHead className="text-right">Join</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {unifiedClasses.map((classItem) => {
                  const hasRecording = !!classItem.recordingUrl || (classItem.recordings && classItem.recordings.length > 0);
                  const today = classItem.type === 'extraclass' && isToday(classItem.date);
                  const upcoming = isUpcoming(classItem.date);
                  // Has this class's end time already passed (in IST)? Used so a class that
                  // ended earlier TODAY shows "Completed" instead of a misleading "Pending"
                  // (isUpcoming is calendar-day based, so same-day-but-ended read as upcoming).
                  const hasEnded = (() => {
                    if (classItem.type !== 'extraclass' || !classItem.date || !classItem.endTime) return false;
                    const [eh, em] = classItem.endTime.split(':').map(Number);
                    return getNowIST() > createISTDate(new Date(classItem.date), eh, em);
                  })();

                  return (
                    <TableRow 
                      key={classItem.id}
                      className={today ? "bg-green-50" : ""}
                    >
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          {classItem.type === 'extraclass' ? (
                            <Calendar className={`h-4 w-4 ${today ? 'text-green-600' : 'text-blue-500'}`} />
                          ) : (
                          <GraduationCap className="h-4 w-4 text-gray-500" />
                          )}
                          <div>
                            <div className={`flex items-center gap-2 ${today ? "text-green-700 font-semibold" : ""}`}>
                              {classItem.displayTitle}
                              {classItem.isRecurring && (
                                <Badge variant="outline" className="text-purple-600 border-purple-300 text-[10px] px-1.5 py-0">
                                  Recurring
                                </Badge>
                              )}
                            </div>
                            {classItem.courseName && (
                              <div className="text-xs text-gray-500">{classItem.courseName}</div>
                            )}
                            {classItem.trainerName && (
                              <div className="text-xs text-gray-500">with {classItem.trainerName}</div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {classItem.type === 'extraclass' && classItem.date ? (
                          <div className="flex items-center gap-2">
                            <span className={today ? "text-green-700 font-medium" : ""}>
                              {formatDate(classItem.date)}
                            </span>
                            {today && (
                              <Badge className="bg-green-600 text-xs">Today</Badge>
                            )}
                          </div>
                        ) : (
                        <Button
                          variant="outline"
                          size="sm"
                            onClick={() => handleViewSchedule(classItem)}
                          className="h-8 px-3 text-xs"
                        >
                          <Clock className="h-3 w-3 mr-1" />
                          View Schedule
                        </Button>
                        )}
                      </TableCell>
                      <TableCell>
                        {classItem.startTime && classItem.endTime ? (
                          <span className="text-sm">
                            {formatTime(classItem.startTime)} - {formatTime(classItem.endTime)}
                          </span>
                        ) : classItem.type === 'subbatch' ? (
                          <span className="text-sm text-gray-500">See schedule</span>
                        ) : (
                          <span className="text-sm text-gray-500">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {hasRecording ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleViewRecording(classItem)}
                            className="h-8 px-3 text-xs"
                          >
                            <Video className="h-3 w-3 mr-1" />
                            Watch
                          </Button>
                        ) : (
                          <span className="text-sm text-gray-500 italic">No recording</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {classItem.zoomJoinUrl && upcoming && canJoinMeeting(classItem) ? (
                          <Button
                            size="sm"
                            className="bg-edmingle-primary hover:bg-edmingle-primary/90 text-white font-medium"
                            onClick={() => {
                              const joinUrl = classItem.zoomJoinUrl;
                              if (joinUrl) {
                                window.open(joinUrl, '_blank');
                              }
                            }}
                          >
                            <Play className="h-4 w-4 mr-2" />
                            Join Class
                            <ExternalLink className="h-4 w-4 ml-2" />
                          </Button>
                        ) : classItem.type === 'subbatch' && !classItem.zoomJoinUrl && demoClassJoinUrl && isDemoClassJoinable() ? (
                          <Button
                            size="sm"
                            className="bg-edmingle-primary hover:bg-edmingle-primary/90 text-white font-medium"
                            onClick={() => window.open(demoClassJoinUrl, '_blank')}
                          >
                            <Play className="h-4 w-4 mr-2" />
                            Join Class
                            <ExternalLink className="h-4 w-4 ml-2" />
                          </Button>
                        ) : hasEnded ? (
                          <Badge variant="secondary" className="text-gray-500">
                            Completed
                          </Badge>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled
                            className="text-gray-500 border-gray-300"
                            title="Join URL not available yet"
                          >
                            <Video className="h-4 w-4 mr-2" />
                            Pending
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Schedule/Details Popup Dialog */}
      <Dialog open={schedulePopupOpen} onOpenChange={setSchedulePopupOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedClassForSchedule?.type === 'extraclass' ? 'Class Details' : 'Schedule Details'}
            </DialogTitle>
            <DialogDescription>
              {selectedClassForSchedule?.displayTitle}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            {selectedClassForSchedule?.type === 'extraclass' ? (
              // Extra class details
              <div className="space-y-4">
                <div className="flex items-center gap-3 p-3 border rounded-lg">
                  <Calendar className="h-5 w-5 text-blue-500" />
                  <div>
                    <div className="font-medium text-gray-900">
                      {formatDate(selectedClassForSchedule.date)}
                    </div>
                    <div className="text-sm text-gray-600">
                      {formatTime(selectedClassForSchedule.startTime || '')} - {formatTime(selectedClassForSchedule.endTime || '')}
                    </div>
                  </div>
                </div>
                {selectedClassForSchedule.trainerName && (
                  <div className="text-sm text-gray-600">
                    <span className="font-medium">Trainer:</span> {selectedClassForSchedule.trainerName}
                  </div>
                )}
              </div>
            ) : (
              // Sub-batch schedule
              selectedClassForSchedule?.schedule && Array.isArray(selectedClassForSchedule.schedule) && selectedClassForSchedule.schedule.length > 0 ? (
              <ul className="space-y-3">
                  {selectedClassForSchedule.schedule.map((schedule: any, index: number) => {
                  const scheduleData = typeof schedule === 'object' && schedule !== null 
                    ? schedule 
                    : null;
                  
                  if (!scheduleData || scheduleData.day_of_week === undefined) {
                      return null;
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
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="text-center py-8 text-gray-500">
                <Clock className="h-12 w-12 mx-auto mb-3 opacity-50" />
                  <p>No schedule defined for this class</p>
              </div>
              )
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
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Recording Details</DialogTitle>
            <DialogDescription>
              {selectedRecording?.title || "Class Recording"}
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
