import { useState, useEffect, useCallback } from "react";
import { usePagination } from "@/hooks/usePagination";
import { PaginationControls } from "@/components/admin/PaginationControls";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Calendar, 
  Search, 
  Users, 
  Clock,
  Video,
  ExternalLink,
  Copy,
  CheckCircle2
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api-config";
import { useAppSelector } from "@/store/hooks";
import { getISTDateNumber, createISTDate, getNowIST } from "@/utils/istTimeUtils";

interface ExtraClass {
  _id?: string;
  id?: string;
  date?: string | Date;
  start_time?: string;
  end_time?: string;
  trainer_id?: any;
  student_id?: any[];
  class_type?: "temporary" | "permanent";
  parent_extra_class_id?: string | null;
  zoom_join_url?: string;
  zoom_start_url?: string;
  zoom_meeting_id?: string;
  zoom_meeting_password?: string;
  emailForTheMeeting?: string;
  recordings?: any[];
  createdAt?: string;
  updatedAt?: string;
}

// Combine an occurrence's date + "HH:MM" into an IST Date for comparison.
const sessionDateTime = (c: ExtraClass, time?: string): Date | null => {
  if (!c.date || !time) return null;
  const [h, m] = time.split(":").map(Number);
  return createISTDate(new Date(c.date), h, m);
};

// Collapse permanent (recurring) classes to ONE row each — the backend materializes a
// rolling window of occurrences, but the trainer only needs the current/next session.
// Priority: ongoing or within its 30-min join window → most recent session that ended in
// the last 72h (so its recording stays visible) → next upcoming. Temporary classes are
// left untouched (each stays its own row). Mirrors the student page behaviour.
const collapsePermanent = (items: ExtraClass[]): ExtraClass[] => {
  const nowMs = getNowIST().getTime();
  const THIRTY_MIN = 30 * 60 * 1000;
  const SEVENTYTWO_H = 72 * 60 * 60 * 1000;

  const temporary = items.filter((i) => i.class_type !== "permanent");
  const groups = new Map<string, ExtraClass[]>();
  for (const i of items.filter((i) => i.class_type === "permanent")) {
    const key = String(i.parent_extra_class_id || i._id || i.id);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(i);
  }

  const collapsed: ExtraClass[] = [];
  for (const group of groups.values()) {
    group.sort((a, b) => (sessionDateTime(a, a.start_time)?.getTime() ?? 0) - (sessionDateTime(b, b.start_time)?.getTime() ?? 0));
    const ongoing = group.find((g) => {
      const s = sessionDateTime(g, g.start_time);
      const e = sessionDateTime(g, g.end_time);
      return !!s && !!e && nowMs >= s.getTime() - THIRTY_MIN && nowMs <= e.getTime();
    });
    const recentlyCompleted = [...group].reverse().find((g) => {
      const e = sessionDateTime(g, g.end_time);
      return e ? e.getTime() < nowMs && nowMs - e.getTime() <= SEVENTYTWO_H : false;
    });
    const upcoming = group.find((g) => {
      const e = sessionDateTime(g, g.end_time);
      return e ? e.getTime() >= nowMs : true;
    });
    const chosen = ongoing || recentlyCompleted || upcoming || group[group.length - 1];

    // Keep all sessions' recordings (latest first) on the surviving row.
    const allRecordings = group
      .flatMap((g) => g.recordings || [])
      .sort((a: any, b: any) => new Date(b.recorded_at || 0).getTime() - new Date(a.recorded_at || 0).getTime());

    collapsed.push({ ...chosen, recordings: allRecordings.length ? allRecordings : chosen.recordings });
  }

  return [...temporary, ...collapsed];
};

const TrainerSupplementaryClasses = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [extraClasses, setExtraClasses] = useState<ExtraClass[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  
  // Get user from Redux store for access token
  const user = useAppSelector((state) => state.user.user);

  // Fetch extra classes for current trainer
  const fetchExtraClasses = useCallback(async () => {
    if (!user?.accessToken) {
      console.warn("No access token available for fetching extra classes");
      return;
    }
    
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.extraClass.trainerMyClasses}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${user.accessToken}`,
          'Content-Type': 'application/json'
        },
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error('Failed to fetch extra classes');
      }

      const data = await response.json();
      console.log("Trainer extra classes fetched:", data);
      // Collapse recurring classes to one row each; temporary classes stay individual rows.
      setExtraClasses(collapsePermanent(data.data || []));
    } catch (error) {
      console.error("Error fetching extra classes:", error);
      toast.error("Failed to load supplementary classes");
    } finally {
      setLoading(false);
    }
  }, [user?.accessToken]);

  // Fetch extra classes on mount
  useEffect(() => {
    if (user?.accessToken) {
      fetchExtraClasses();
    }
  }, [user?.accessToken, fetchExtraClasses]);

  // Filter extra classes based on search term
  const filteredExtraClasses = extraClasses.filter((extraClass) => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    const studentNames = Array.isArray(extraClass.student_id) 
      ? extraClass.student_id.map((s: any) => `${s.first_name || ''} ${s.last_name || ''}`).join(' ').toLowerCase()
      : '';
    const dateStr = extraClass.date ? formatDate(extraClass.date).toLowerCase() : '';
    return studentNames.includes(search) || dateStr.includes(search);
  });

  // Pagination
  const {
    currentPage,
    totalPages,
    paginatedData: paginatedExtraClasses,
    goToPage,
    canGoNext,
    canGoPrevious,
    startIndex,
    endIndex,
    totalItems,
  } = usePagination({ data: filteredExtraClasses, itemsPerPage: 10 });

  // Format date helper
  const formatDate = (date: string | Date | undefined) => {
    if (!date) return "N/A";
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    return dateObj.toLocaleDateString("en-US", { 
      weekday: 'short',
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  };

  // Format time helper
  const formatTime = (time: string | undefined) => {
    if (!time) return "N/A";
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes} ${ampm}`;
  };

  // Check if class is upcoming (today or future, by IST calendar day)
  const isUpcoming = (date: string | Date | undefined) => {
    if (!date) return false;
    return getISTDateNumber(new Date(date)) >= getISTDateNumber(new Date());
  };

  // Check if class is happening today (by IST calendar day)
  const isToday = (date: string | Date | undefined) => {
    if (!date) return false;
    return getISTDateNumber(new Date(date)) === getISTDateNumber(new Date());
  };

  // Copy link to clipboard
  const copyToClipboard = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success("Link copied to clipboard");
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      toast.error("Failed to copy link");
    }
  };

  // Open meeting link
  const openMeetingLink = (url: string) => {
    window.open(url, '_blank');
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Supplementary Classes</h1>
          <p className="text-sm text-gray-500">
            View your assigned extra classes and meeting links
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">My Extra Classes</CardTitle>
          <CardDescription>
            Classes assigned to you with Zoom meeting details
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative w-full md:w-72 mb-6">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <Input 
              placeholder="Search by date or students..." 
              className="pl-9" 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Students</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Meeting Link</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8">
                    Loading supplementary classes...
                  </TableCell>
                </TableRow>
              ) : paginatedExtraClasses.length > 0 ? (
                paginatedExtraClasses.map((extraClass, index) => {
                  const students = Array.isArray(extraClass.student_id) ? extraClass.student_id : [];
                  const hasZoomLink = !!extraClass.zoom_start_url;
                  const upcoming = isUpcoming(extraClass.date);
                  const today = isToday(extraClass.date);
                  const classId = extraClass._id || extraClass.id || `extraclass-${index}`;
                  
                  return (
                    <TableRow key={classId} className={today ? "bg-green-50" : ""}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <Calendar className={`h-4 w-4 ${today ? 'text-green-600' : 'text-gray-500'}`} />
                          <div>
                            <div className={`flex items-center gap-2 ${today ? "text-green-700 font-semibold" : ""}`}>
                              {formatDate(extraClass.date)}
                              {extraClass.class_type === 'permanent' && (
                                <Badge variant="outline" className="text-purple-600 border-purple-300 text-[10px] px-1.5 py-0">
                                  Recurring
                                </Badge>
                              )}
                            </div>
                            {today && (
                              <span className="text-xs text-green-600 font-medium">Today</span>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1 text-sm">
                          <Clock className="h-3 w-3 text-gray-400" />
                          {formatTime(extraClass.start_time)} - {formatTime(extraClass.end_time)}
                        </div>
                      </TableCell>
                      <TableCell>
                        {students.length > 0 ? (
                          <div>
                            <Badge variant="secondary" className="mb-1">
                              <Users className="h-3 w-3 mr-1" />
                              {students.length} {students.length === 1 ? 'student' : 'students'}
                            </Badge>
                            <div className="text-xs text-gray-500 mt-1 max-w-48 truncate">
                              {students.slice(0, 2).map((s: any) => `${s.first_name} ${s.last_name}`).join(', ')}
                              {students.length > 2 && ` +${students.length - 2} more`}
                            </div>
                          </div>
                        ) : (
                          <span className="text-gray-400 text-sm">No students assigned</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {upcoming ? (
                          today ? (
                            <Badge className="bg-green-600">
                              <Video className="h-3 w-3 mr-1" />
                              Today
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-blue-600 border-blue-600">
                              Upcoming
                            </Badge>
                          )
                        ) : (
                          <Badge variant="secondary" className="text-gray-500">
                            Completed
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {hasZoomLink ? (
                          <div className="flex items-center gap-2">
                            <Badge variant="default" className="bg-green-600">
                              <Video className="h-3 w-3 mr-1" />
                              Ready
                            </Badge>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2"
                              onClick={() => copyToClipboard(extraClass.zoom_start_url!, classId)}
                            >
                              {copiedId === classId ? (
                                <CheckCircle2 className="h-3 w-3 text-green-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </Button>
                          </div>
                        ) : (
                          <Badge variant="outline" className="text-gray-500">
                            Pending
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {hasZoomLink && upcoming && (
                          <Button
                            variant="default"
                            size="sm"
                            className="bg-blue-600 hover:bg-blue-700"
                            onClick={() => openMeetingLink(extraClass.zoom_start_url!)}
                          >
                            <ExternalLink className="h-3 w-3 mr-1" />
                            Start Meeting
                          </Button>
                        )}
                        {!hasZoomLink && upcoming && (
                          <span className="text-xs text-gray-400">Link will be generated</span>
                        )}
                        {!upcoming && extraClass.recordings && extraClass.recordings.length > 0 && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              const recording = extraClass.recordings![0];
                              if (recording.recording_url) {
                                window.open(recording.recording_url, '_blank');
                              }
                            }}
                          >
                            <Video className="h-3 w-3 mr-1" />
                            View Recording
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                    No supplementary classes assigned to you.
                    {searchTerm && (
                      <span> Try adjusting your search.</span>
                    )}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          {filteredExtraClasses.length > 0 && (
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
        </CardContent>
      </Card>

      {/* Meeting Password Info Card */}
      {extraClasses.some(ec => ec.zoom_meeting_password) && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-lg">Meeting Passwords</CardTitle>
            <CardDescription>
              Use these passwords if prompted when starting the meeting
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {extraClasses.filter(ec => ec.zoom_meeting_password && isUpcoming(ec.date)).map((ec) => (
                <div key={ec._id || ec.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div className="flex items-center gap-3">
                    <Calendar className="h-4 w-4 text-gray-500" />
                    <span className="text-sm">{formatDate(ec.date)}</span>
                    <span className="text-sm text-gray-500">
                      {formatTime(ec.start_time)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="px-2 py-1 bg-white rounded border text-sm font-mono">
                      {ec.zoom_meeting_password}
                    </code>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2"
                      onClick={() => copyToClipboard(ec.zoom_meeting_password!, `pwd-${ec._id}`)}
                    >
                      {copiedId === `pwd-${ec._id}` ? (
                        <CheckCircle2 className="h-3 w-3 text-green-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default TrainerSupplementaryClasses;

