import { useState, useEffect, useCallback, useRef } from "react";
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
  Plus, 
  Users, 
  Pencil, 
  Trash2,
  MoreVertical,
  Clock,
  X,
  Check,
  Video,
  ExternalLink,
  Copy,
  Play,
  Link as LinkIcon
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { CalendarIcon } from "lucide-react";
import { format } from "date-fns";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTrainers } from "@/hooks/useTrainers";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api-config";
import { useAppSelector } from "@/store/hooks";

// Form schema for extra class creation
const extraClassFormSchema = z.object({
  date: z.date({
    required_error: "Date is required",
  }),
  startTime: z.string().min(1, "Start time is required").regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Invalid time format (HH:MM)"),
  endTime: z.string().min(1, "End time is required").regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Invalid time format (HH:MM)"),
  trainerId: z.string().min(1, "Trainer is required"),
  studentId: z.array(z.string()).optional(),
}).refine((data) => {
  const start = data.startTime.split(':').map(Number);
  const end = data.endTime.split(':').map(Number);
  const startMinutes = start[0] * 60 + start[1];
  const endMinutes = end[0] * 60 + end[1];
  return endMinutes > startMinutes;
}, {
  message: "End time must be after start time",
  path: ["endTime"],
});

type ExtraClassFormValues = z.infer<typeof extraClassFormSchema>;

// Weekday labels (Sunday = 0), matching the server's recurrence day numbering.
const DAYS_OF_WEEK = [
  { value: 0, label: "Sun" },
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
];

type RecurrenceRule =
  | "WEEKLY_ALL" | "WEEKLY_ALTERNATE" | "WEEKLY_PER_DAY"
  | "MONTHLY_ALL" | "MONTHLY_ALTERNATE" | "MONTHLY_PER_DAY";

const RULE_LABELS: Record<RecurrenceRule, string> = {
  WEEKLY_ALL: "Weekly — all timings every week",
  WEEKLY_ALTERNATE: "Weekly — alternate timings each week",
  WEEKLY_PER_DAY: "Weekly — one timing per day",
  MONTHLY_ALL: "Monthly — all timings (first weekday of month)",
  MONTHLY_ALTERNATE: "Monthly — alternate timings each month",
  MONTHLY_PER_DAY: "Monthly — one timing per day",
};

// Which rules are valid for the current day/timing counts (mirrors the server).
const getApplicableRules = (numDays: number, numTimings: number): RecurrenceRule[] => {
  const rules: RecurrenceRule[] = ["WEEKLY_ALL", "MONTHLY_ALL"];
  if (numTimings === 2) rules.push("WEEKLY_ALTERNATE", "MONTHLY_ALTERNATE");
  if (numDays === 2 && numTimings === 2) rules.push("WEEKLY_PER_DAY", "MONTHLY_PER_DAY");
  return rules;
};

interface RecurrenceTiming { start_time: string; end_time: string; }
interface Recurrence {
  days: number[];
  timings: RecurrenceTiming[];
  rule: RecurrenceRule;
  anchor_date?: string | Date;
}

// Short human summary of a template's recurrence for the list view.
const summarizeRecurrence = (rec?: Recurrence): string => {
  if (!rec) return "Recurring";
  const dayLabels = [...(rec.days || [])].sort((a, b) => a - b)
    .map((d) => DAYS_OF_WEEK.find((x) => x.value === d)?.label || d).join(", ");
  const n = rec.timings?.length || 0;
  const cadence = rec.rule?.startsWith("MONTHLY") ? "Monthly" : "Weekly";
  return `${dayLabels} · ${n} timing${n === 1 ? "" : "s"} · ${cadence}`;
};

interface ExtraClass {
  _id?: string;
  id?: string;
  date?: string | Date;
  start_time?: string;
  end_time?: string;
  trainer_id?: any;
  student_id?: any[];
  batch_ids?: string[];
  class_type?: "temporary" | "permanent";
  parent_extra_class_id?: string | null;
  recurrence?: Recurrence;
  student_selection_mode?: "all" | "batch" | "course" | "manual";
  selection_course_ids?: string[];
  qa_form_enabled?: boolean;
  qa_form_link?: string;
  zoom_join_url?: string;
  zoom_start_url?: string;
  zoom_meeting_id?: string;
  zoom_meeting_password?: string;
  emailForTheMeeting?: string;
  recordings?: any[];
  // For permanent templates: the current/next occurrence whose Zoom links are surfaced
  // on the template row so the admin can Start/Join the imminent recurring session.
  active_occurrence_id?: string;
  occurrence_date?: string | Date;
  occurrence_start_time?: string;
  occurrence_end_time?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface Trainer {
  id: string;
  _id?: string;
  first_name: string;
  last_name: string;
  email: string;
}

interface Student {
  _id: string;
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
}

interface Batch {
  _id: string;
  id?: string;
  title: string;
  course_id?: any;
  students?: any[];
  start_date?: string;
  end_date?: string;
}

interface Course {
  _id: string;
  id?: string;
  title: string;
  description?: string;
}

type StudentFilterType = "all" | "batch" | "course";

const ExtraClassesPage = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [extraClasses, setExtraClasses] = useState<ExtraClass[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [openModal, setOpenModal] = useState<"create" | "edit" | "delete" | null>(null);
  const [selectedExtraClass, setSelectedExtraClass] = useState<ExtraClass | null>(null);
  
  // Get user from Redux store for access token
  const user = useAppSelector((state) => state.user.user);
  
  // Get trainers
  const { trainers, loading: trainersLoading } = useTrainers();
  
  // Trainer search state
  const [trainerSearchQuery, setTrainerSearchQuery] = useState("");
  const [trainerSearchResults, setTrainerSearchResults] = useState<Trainer[]>([]);
  const [selectedTrainer, setSelectedTrainer] = useState<Trainer | null>(null);
  const [trainerSearchOpen, setTrainerSearchOpen] = useState(false);
  
  // Student search state
  const [studentSearchQuery, setStudentSearchQuery] = useState("");
  const [studentSearchResults, setStudentSearchResults] = useState<Student[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<Student[]>([]);
  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [studentSearchOpen, setStudentSearchOpen] = useState(false);
  const [selectAllStudents, setSelectAllStudents] = useState(false);
  
  // Ref to track the latest selected students (avoids stale closure issues)
  const selectedStudentsRef = useRef<Student[]>([]);
  
  // Keep the ref in sync with the state
  useEffect(() => {
    selectedStudentsRef.current = selectedStudents;
    console.log("=== SELECTED STUDENTS REF UPDATED ===");
    console.log("selectedStudents count:", selectedStudents.length);
  }, [selectedStudents]);
  
  // Student filter state
  const [studentFilterType, setStudentFilterType] = useState<StudentFilterType>("all");
  const [allBatches, setAllBatches] = useState<Batch[]>([]);
  const [selectedBatches, setSelectedBatches] = useState<Batch[]>([]);
  const [batchSearchQuery, setBatchSearchQuery] = useState("");
  const [batchSearchResults, setBatchSearchResults] = useState<Batch[]>([]);
  const [batchSearchOpen, setBatchSearchOpen] = useState(false);
  const [batchStudents, setBatchStudents] = useState<Student[]>([]);
  
  // Course filter state
  const [allCourses, setAllCourses] = useState<Course[]>([]);
  const [selectedCourses, setSelectedCourses] = useState<Course[]>([]);
  const [courseSearchQuery, setCourseSearchQuery] = useState("");
  const [courseSearchResults, setCourseSearchResults] = useState<Course[]>([]);
  const [courseSearchOpen, setCourseSearchOpen] = useState(false);
  const [courseStudents, setCourseStudents] = useState<Student[]>([]);

  // Permanent (recurring) class state
  const [classType, setClassType] = useState<"temporary" | "permanent">("temporary");
  const [recurDays, setRecurDays] = useState<number[]>([]);
  const [recurTimings, setRecurTimings] = useState<{ startTime: string; endTime: string }[]>([{ startTime: "", endTime: "" }]);
  const [recurRule, setRecurRule] = useState<RecurrenceRule>("WEEKLY_ALL");
  const [ruleOpen, setRuleOpen] = useState(false);
  // Q&A question-form reminder (permanent classes)
  const [qaEnabled, setQaEnabled] = useState(false);
  const [qaFormLink, setQaFormLink] = useState("");

  // If the chosen days/timings make the current combination rule invalid, snap to a valid one.
  useEffect(() => {
    const numTimings = recurTimings.filter((t) => t.startTime && t.endTime).length;
    const applicable = getApplicableRules(recurDays.length, numTimings);
    if (!applicable.includes(recurRule)) {
      setRecurRule(applicable[0]);
    }
  }, [recurDays, recurTimings, recurRule]);

  const form = useForm<ExtraClassFormValues>({
    resolver: zodResolver(extraClassFormSchema),
    defaultValues: {
      date: new Date(),
      startTime: "",
      endTime: "",
      trainerId: "",
      studentId: [],
    },
  });

  // Fetch all extra classes
  // `silent` = background refresh: no loading flash and no error toast, so the list can
  // poll for links the server generates ~30 min before class without disturbing the admin.
  const fetchExtraClasses = useCallback(async (silent: boolean = false) => {
    if (!user?.accessToken) {
      console.warn("No access token available for fetching extra classes");
      return;
    }

    if (!silent) setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.extraClass.getAll}`, {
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
      console.log("Extra classes fetched:", data);
      // The backend returns { data: extraClasses[] } where extraClasses is the array
      const extraClassesArray = Array.isArray(data.data) ? data.data : [];
      console.log("Extra classes array:", extraClassesArray);
      setExtraClasses(extraClassesArray);
    } catch (error) {
      console.error("Error fetching extra classes:", error);
      if (!silent) toast.error("Failed to load extra classes");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user?.accessToken]);

  // On-demand: guarantee a live Zoom meeting exists for this session, then open the given
  // URL kind. Works for temporary classes and (via active_occurrence_id) permanent
  // occurrences. This is the admin's reliability backstop — if the cron missed/failed,
  // clicking Start creates the meeting (with a fresh host ZAK) right now.
  const openMeeting = useCallback(async (extraClass: ExtraClass, kind: 'start' | 'join') => {
    const targetId = extraClass.active_occurrence_id || extraClass._id || extraClass.id;
    if (!targetId || !user?.accessToken) return;
    // Open the tab NOW, inside the tap, and point it at the meeting once the server
    // answers. Mobile browsers (iPhone Safari especially) block a window.open that only
    // happens after an await, so opening it later would silently do nothing on a phone.
    const popup = window.open('', '_blank');
    const goTo = (url: string) => {
      if (popup && !popup.closed) popup.location.href = url;
      else window.location.href = url; // popup was blocked anyway: navigate this tab
    };
    const toastId = toast.loading(kind === 'start' ? 'Starting class…' : 'Opening meeting…');
    try {
      const resp = await fetch(`${API_BASE_URL}${API_ENDPOINTS.extraClass.ensureMeeting}/${targetId}/ensure-meeting`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${user.accessToken}`, 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      const json = await resp.json();
      const url = kind === 'start' ? json?.data?.start_url : json?.data?.join_url;
      if (resp.ok && url) {
        goTo(url);
        toast.dismiss(toastId);
        fetchExtraClasses(); // refresh so the row reflects the now-live meeting
      } else {
        popup?.close();
        toast.error(json?.message || 'Could not open the meeting. Please try again.', { id: toastId });
      }
    } catch {
      popup?.close();
      toast.error('Could not open the meeting. Please try again.', { id: toastId });
    }
  }, [user?.accessToken, fetchExtraClasses]);

  // Fetch extra classes on mount
  useEffect(() => {
    if (user?.accessToken) {
      fetchExtraClasses();
    }
  }, [user?.accessToken, fetchExtraClasses]);

  // Keep links fresh without a manual reload: the server creates each meeting ~30 min
  // before class, so an admin who opened this page earlier (e.g. on a phone) would
  // otherwise keep seeing "Pending". Refresh quietly every minute while the page is
  // visible, and immediately when the admin comes back to the tab / unlocks the phone.
  useEffect(() => {
    if (!user?.accessToken) return;
    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') fetchExtraClasses(true);
    };
    const timer = window.setInterval(refreshIfVisible, 60 * 1000);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [user?.accessToken, fetchExtraClasses]);

  // Filter extra classes based on search term
  const filteredExtraClasses = extraClasses.filter((extraClass) => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    const trainer = extraClass.trainer_id;
    const trainerName = trainer ? `${trainer.first_name || ''} ${trainer.last_name || ''}`.toLowerCase() : '';
    const studentNames = Array.isArray(extraClass.student_id) 
      ? extraClass.student_id.map((s: any) => `${s.first_name || ''} ${s.last_name || ''}`).join(' ').toLowerCase()
      : '';
    const dateStr = extraClass.date ? formatDate(extraClass.date).toLowerCase() : '';
    // Permanent templates are findable by their recurrence summary ("permanent", days, cadence).
    const recurStr = extraClass.class_type === "permanent"
      ? `permanent ${summarizeRecurrence(extraClass.recurrence)}`.toLowerCase()
      : '';
    return trainerName.includes(search) || studentNames.includes(search) || dateStr.includes(search) || recurStr.includes(search);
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

  // Fetch all students
  const fetchAllStudents = useCallback(async () => {
    if (!user?.accessToken) {
      console.warn("No access token available for fetching students");
      return;
    }
    
    try {
      let allStudentsData: Student[] = [];
      let nextToken: string | null = null;
      let hasMore = true;
      const maxIterations = 100;
      let iterations = 0;

      while (hasMore && iterations < maxIterations) {
        const url = nextToken 
          ? `${API_BASE_URL}${API_ENDPOINTS.student.getAll}?nextToken=${nextToken}`
          : `${API_BASE_URL}${API_ENDPOINTS.student.getAll}?reset=true`;
        
        const response = await fetch(url, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${user.accessToken}`,
            'Content-Type': 'application/json'
          },
          credentials: 'include'
        });

        if (!response.ok) {
          throw new Error('Failed to fetch students');
        }

        const data = await response.json();
        const students = data.data?.students || [];
        
        const mappedStudents = students.map((s: any) => ({
          _id: s._id || s.id,
          id: s._id || s.id,
          first_name: s.first_name || '',
          last_name: s.last_name || '',
          email: s.email || '',
          phone: s.phone || '',
        }));
        
        allStudentsData = [...allStudentsData, ...mappedStudents];
        
        nextToken = data.data?.nextToken || null;
        hasMore = !!nextToken && students.length > 0;
        iterations++;
      }

      setAllStudents(allStudentsData);
      console.log(`Fetched ${allStudentsData.length} students`);
    } catch (error) {
      console.error("Error fetching students:", error);
      toast.error("Failed to load students. Please refresh the page.");
    }
  }, [user?.accessToken]);

  // Fetch students when user token is available
  useEffect(() => {
    if (user?.accessToken) {
      fetchAllStudents();
    }
  }, [user?.accessToken, fetchAllStudents]);

  // Fetch all batches
  const fetchAllBatches = useCallback(async () => {
    if (!user?.accessToken) {
      console.warn("No access token available for fetching batches");
      return;
    }
    
    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.batch.getAll}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${user.accessToken}`,
          'Content-Type': 'application/json'
        },
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error('Failed to fetch batches');
      }

      const data = await response.json();
      const batches = (data.data || []).map((b: any) => ({
        _id: b._id || b.id,
        id: b._id || b.id,
        title: b.title || '',
        course_id: b.course_id,
        students: b.students || [],
        start_date: b.start_date,
        end_date: b.end_date,
      }));
      
      setAllBatches(batches);
      console.log(`Fetched ${batches.length} batches`);
    } catch (error) {
      console.error("Error fetching batches:", error);
      toast.error("Failed to load batches");
    }
  }, [user?.accessToken]);

  // Fetch batches when user token is available
  useEffect(() => {
    if (user?.accessToken) {
      fetchAllBatches();
    }
  }, [user?.accessToken, fetchAllBatches]);

  // Fetch all courses
  const fetchAllCourses = useCallback(async () => {
    if (!user?.accessToken) {
      console.warn("No access token available for fetching courses");
      return;
    }
    
    try {
      let allCoursesData: Course[] = [];
      let nextToken: string | null = null;
      let hasMore = true;
      const maxIterations = 100;
      let iterations = 0;

      while (hasMore && iterations < maxIterations) {
        const url = nextToken 
          ? `${API_BASE_URL}${API_ENDPOINTS.course.getAll}?nextToken=${nextToken}`
          : `${API_BASE_URL}${API_ENDPOINTS.course.getAll}?reset=true`;
        
        const response = await fetch(url, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${user.accessToken}`,
            'Content-Type': 'application/json'
          },
          credentials: 'include'
        });

        if (!response.ok) {
          throw new Error('Failed to fetch courses');
        }

        const data = await response.json();
        const courses = data.data?.courses || [];
        
        const mappedCourses = courses.map((c: any) => ({
          _id: c._id || c.id,
          id: c._id || c.id,
          title: c.title || '',
          description: c.description || '',
        }));
        
        allCoursesData = [...allCoursesData, ...mappedCourses];
        
        nextToken = data.data?.nextToken || null;
        hasMore = !!nextToken && courses.length > 0;
        iterations++;
      }

      setAllCourses(allCoursesData);
      console.log(`Fetched ${allCoursesData.length} courses`);
    } catch (error) {
      console.error("Error fetching courses:", error);
      toast.error("Failed to load courses");
    }
  }, [user?.accessToken]);

  // Fetch courses when user token is available
  useEffect(() => {
    if (user?.accessToken) {
      fetchAllCourses();
    }
  }, [user?.accessToken, fetchAllCourses]);

  // Batch search function
  const searchBatches = useCallback(() => {
    const query = batchSearchQuery.trim().toLowerCase();
    
    let filteredBatches: Batch[];
    if (!query) {
      filteredBatches = allBatches;
    } else {
      filteredBatches = allBatches.filter(batch => {
        const title = (batch.title || '').toLowerCase();
        const courseName = batch.course_id?.title?.toLowerCase() || '';
        return title.includes(query) || courseName.includes(query);
      });
    }

    setBatchSearchResults(filteredBatches);
  }, [batchSearchQuery, allBatches]);

  // Course search function
  const searchCourses = useCallback(() => {
    const query = courseSearchQuery.trim().toLowerCase();
    
    let filteredCourses: Course[];
    if (!query) {
      filteredCourses = allCourses;
    } else {
      filteredCourses = allCourses.filter(course => {
        const title = (course.title || '').toLowerCase();
        const description = (course.description || '').toLowerCase();
        return title.includes(query) || description.includes(query);
      });
    }

    setCourseSearchResults(filteredCourses);
  }, [courseSearchQuery, allCourses]);

  useEffect(() => {
    if (allCourses.length === 0) return;
    
    const timeoutId = setTimeout(() => {
      searchCourses();
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [courseSearchQuery, allCourses, searchCourses]);

  useEffect(() => {
    if (allBatches.length === 0) return;
    
    const timeoutId = setTimeout(() => {
      searchBatches();
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [batchSearchQuery, allBatches, searchBatches]);

  // Fetch students from multiple batches and merge (unique by _id)
  const fetchStudentsFromBatches = useCallback(async (batches: Batch[]): Promise<Student[]> => {
    if (!user?.accessToken || batches.length === 0) return [];
    const seenIds = new Set<string>();
    const merged: Student[] = [];
    try {
      await Promise.all(
        batches.map(async (batch) => {
          const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.batch.getById}/${batch._id}`, {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${user.accessToken}`,
              'Content-Type': 'application/json'
            },
            credentials: 'include'
          });
          if (!response.ok) return;
          const data = await response.json();
          const batchData = data.data?.batch || data.data;
          const students = (batchData?.students || [])
            // Exclude trainers / non-students, and students whose course access has expired.
            .filter((s: any) => (!s.role || s.role === 'student') && !s.is_expired)
            .map((s: any) => ({
              _id: s._id || s.id || s,
              id: s._id || s.id || s,
              first_name: s.first_name || '',
              last_name: s.last_name || '',
              email: s.email || '',
              phone: s.phone || '',
            })).filter((s: Student) => s.first_name || s.last_name || s.email);
          students.forEach((s: Student) => {
            const id = String(s._id || s.id);
            if (!seenIds.has(id)) {
              seenIds.add(id);
              merged.push(s);
            }
          });
        })
      );
      return merged;
    } catch (error) {
      console.error("Error fetching batch students:", error);
      toast.error("Failed to load students from batches");
      return [];
    }
  }, [user?.accessToken]);

  // Toggle batch in selection (add if not present, remove if present)
  const handleBatchSelect = async (batch: Batch) => {
    const isAlreadySelected = selectedBatches.some((b) => b._id === batch._id);
    let newSelected: Batch[];
    if (isAlreadySelected) {
      newSelected = selectedBatches.filter((b) => b._id !== batch._id);
    } else {
      newSelected = [...selectedBatches, batch];
    }
    setSelectedBatches(newSelected);
    if (newSelected.length === 0) {
      applyResolvedStudents([], setBatchStudents);
      return;
    }
    const merged = await fetchStudentsFromBatches(newSelected);
    applyResolvedStudents(merged, setBatchStudents);
    if (merged.length === 0 && newSelected.length > 0) {
      toast.info("No students found in selected batches.");
    }
  };

  // Remove a batch from selection
  const handleBatchRemove = async (batch: Batch) => {
    const newSelected = selectedBatches.filter((b) => b._id !== batch._id);
    setSelectedBatches(newSelected);
    if (newSelected.length === 0) {
      applyResolvedStudents([], setBatchStudents);
      return;
    }
    const merged = await fetchStudentsFromBatches(newSelected);
    applyResolvedStudents(merged, setBatchStudents);
  };

  // Fetch + merge (dedupe) students across multiple courses.
  const fetchStudentsFromCourses = useCallback(async (courses: Course[]): Promise<Student[]> => {
    if (!user?.accessToken || courses.length === 0) return [];
    const seenIds = new Set<string>();
    const merged: Student[] = [];
    try {
      await Promise.all(
        courses.map(async (course) => {
          const response = await fetch(`${API_BASE_URL}/batch/all-students-by-course/${course._id}`, {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${user.accessToken}`,
              'Content-Type': 'application/json'
            },
            credentials: 'include'
          });
          if (!response.ok) return;
          const data = await response.json();
          const studentsData = data.data?.students || [];
          studentsData.forEach((s: any) => {
            const studentId = String(s._id || s.id || s.student_id?._id || s.student_id?.id || s.student_id);
            const student: Student = {
              _id: studentId,
              id: studentId,
              first_name: s.first_name || s.student_id?.first_name || '',
              last_name: s.last_name || s.student_id?.last_name || '',
              email: s.email || s.student_id?.email || '',
              phone: s.phone || s.student_id?.phone || '',
            };
            if ((student.first_name || student.last_name || student.email) && !seenIds.has(studentId)) {
              seenIds.add(studentId);
              merged.push(student);
            }
          });
        })
      );
      return merged;
    } catch (error) {
      console.error("Error fetching course students:", error);
      toast.error("Failed to load course students");
      return [];
    }
  }, [user?.accessToken]);

  // Apply a freshly-resolved course/batch roster: load it AND select everyone by default
  // (turns on "Select All" → dynamic mode), so picking a course/batch includes its members.
  const applyResolvedStudents = (
    merged: Student[],
    setPool: (s: Student[]) => void,
  ) => {
    setPool(merged);
    if (merged.length > 0) {
      setSelectedStudents(merged);
      setSelectAllStudents(true);
      form.setValue("studentId", merged.map((s) => String(s._id || s.id)));
    } else {
      setSelectedStudents([]);
      setSelectAllStudents(false);
      form.setValue("studentId", []);
    }
  };

  // Toggle a course in the selection (multi-select), then refresh + auto-select the merged roster.
  const handleCourseSelect = async (course: Course) => {
    const isAlreadySelected = selectedCourses.some((c) => c._id === course._id);
    const newSelected = isAlreadySelected
      ? selectedCourses.filter((c) => c._id !== course._id)
      : [...selectedCourses, course];
    setSelectedCourses(newSelected);
    if (newSelected.length === 0) {
      applyResolvedStudents([], setCourseStudents);
      return;
    }
    const merged = await fetchStudentsFromCourses(newSelected);
    applyResolvedStudents(merged, setCourseStudents);
    if (merged.length === 0) {
      toast.info("No students found enrolled in the selected course(s).");
    }
  };

  // Remove a course from the selection.
  const handleCourseRemove = async (course: Course) => {
    const newSelected = selectedCourses.filter((c) => c._id !== course._id);
    setSelectedCourses(newSelected);
    if (newSelected.length === 0) {
      applyResolvedStudents([], setCourseStudents);
      return;
    }
    const merged = await fetchStudentsFromCourses(newSelected);
    applyResolvedStudents(merged, setCourseStudents);
  };

  // Handle filter type change
  const handleFilterTypeChange = (value: StudentFilterType) => {
    setStudentFilterType(value);
    setSelectedStudents([]);
    setSelectAllStudents(false);
    form.setValue("studentId", []);
    
    if (value === "all") {
      setSelectedBatches([]);
      setBatchSearchQuery("");
      setBatchStudents([]);
      setSelectedCourses([]);
      setCourseSearchQuery("");
      setCourseStudents([]);
    } else if (value === "batch") {
      setSelectedCourses([]);
      setCourseSearchQuery("");
      setCourseStudents([]);
    } else if (value === "course") {
      setSelectedBatches([]);
      setBatchSearchQuery("");
      setBatchStudents([]);
    }
  };

  // Get available students based on filter type
  const getAvailableStudents = useCallback((): Student[] => {
    if (studentFilterType === "batch" && selectedBatches.length > 0) {
      return batchStudents;
    }
    if (studentFilterType === "course" && selectedCourses.length > 0) {
      return courseStudents;
    }
    return allStudents;
  }, [studentFilterType, selectedBatches.length, batchStudents, selectedCourses.length, courseStudents, allStudents]);

  // Trainer search function
  const searchTrainers = useCallback(() => {
    const query = trainerSearchQuery.trim().toLowerCase();
    
    let filteredTrainers: Trainer[];
    if (!query) {
      filteredTrainers = trainers;
    } else {
      filteredTrainers = trainers.filter(trainer => {
        const name = `${trainer.first_name} ${trainer.last_name}`.toLowerCase();
        const email = (trainer.email || '').toLowerCase();
        return name.includes(query) || email.includes(query);
      });
    }

    setTrainerSearchResults(filteredTrainers);
  }, [trainerSearchQuery, trainers]);

  useEffect(() => {
    if (trainers.length === 0) return;
    
    const timeoutId = setTimeout(() => {
      searchTrainers();
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [trainerSearchQuery, trainers, searchTrainers]);

  // Student search function
  const searchStudents = useCallback(() => {
    const query = studentSearchQuery.trim().toLowerCase();
    const availableStudents = getAvailableStudents();
    
    let filteredStudents: Student[];
    if (!query) {
      filteredStudents = availableStudents;
    } else {
      filteredStudents = availableStudents.filter(student => {
        const name = `${student.first_name} ${student.last_name}`.toLowerCase();
        const email = (student.email || '').toLowerCase();
        return name.includes(query) || email.includes(query);
      });
    }

    setStudentSearchResults(filteredStudents);
  }, [studentSearchQuery, getAvailableStudents]);

  useEffect(() => {
    const availableStudents = getAvailableStudents();
    if (availableStudents.length === 0 && studentFilterType === "all") return;
    
    const timeoutId = setTimeout(() => {
      searchStudents();
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [studentSearchQuery, getAvailableStudents, searchStudents, studentFilterType]);

  // Handle trainer select
  const handleTrainerSelect = (trainer: Trainer) => {
    setSelectedTrainer(trainer);
    setTrainerSearchQuery(`${trainer.first_name} ${trainer.last_name}`);
    setTrainerSearchOpen(false);
    form.setValue("trainerId", trainer.id || trainer._id || "");
  };

  // Handle student toggle
  const handleStudentToggle = (student: Student) => {
    const isSelected = selectedStudents.some(s => s._id === student._id);
    let newSelected: Student[];
    
    if (isSelected) {
      newSelected = selectedStudents.filter(s => s._id !== student._id);
    } else {
      newSelected = [...selectedStudents, student];
    }
    
    setSelectedStudents(newSelected);
    setSelectAllStudents(false);
    form.setValue("studentId", newSelected.map(s => String(s._id || s.id)));
  };

  // Handle select all students
  const handleSelectAllStudents = () => {
    if (selectAllStudents) {
      console.log("=== DESELECTING ALL STUDENTS ===");
      setSelectedStudents([]);
      setSelectAllStudents(false);
      form.setValue("studentId", []);
    } else {
      const availableStudents = getAvailableStudents();
      const studentsToShow = studentSearchQuery.trim() === '' ? availableStudents : studentSearchResults;
      console.log("=== SELECTING ALL STUDENTS ===");
      console.log("availableStudents count:", availableStudents.length);
      console.log("studentsToShow count:", studentsToShow.length);
      console.log("studentsToShow:", studentsToShow);
      setSelectedStudents([...studentsToShow]);
      setSelectAllStudents(true);
      form.setValue("studentId", studentsToShow.map(s => String(s._id || s.id)));
    }
  };

  // Format date helper
  const formatDate = (date: string | Date | undefined) => {
    if (!date) return "N/A";
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    return dateObj.toLocaleDateString("en-US", { year: 'numeric', month: 'short', day: 'numeric' });
  };

  // Can the admin start the meeting on demand right now? Only within 30 min of start
  // (through end) — aligned with when the cron creates the link anyway. A wider window
  // let a just-created class show Start and mint a meeting far ahead. Outside this
  // window a class correctly shows "Pending" — no early link. Shared by table and cards.
  const canStartNowFor = (extraClass: ExtraClass): boolean => {
    // Admin list only returns parent-less docs, so any permanent row here is a template;
    // its concrete session is the template's next occurrence.
    const isTemplate = extraClass.class_type === "permanent";
    const sessionDate = isTemplate ? extraClass.occurrence_date : extraClass.date;
    const sessionStart = isTemplate ? extraClass.occurrence_start_time : extraClass.start_time;
    const sessionEnd = isTemplate ? extraClass.occurrence_end_time : extraClass.end_time;
    if (!sessionDate || !sessionStart || !sessionEnd) return false;
    const START_LEAD_MS = 30 * 60 * 1000;
    const now = new Date();
    const [sh, sm] = String(sessionStart).split(':').map(Number);
    const [eh, em] = String(sessionEnd).split(':').map(Number);
    const start = new Date(sessionDate); start.setHours(sh, sm, 0, 0);
    const end = new Date(sessionDate); end.setHours(eh, em, 0, 0);
    return now.getTime() >= start.getTime() - START_LEAD_MS && now.getTime() <= end.getTime();
  };

  const copyLink = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied to clipboard!`);
    } catch (err) {
      toast.error('Failed to copy link');
    }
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

  // Handle create extra class
  const handleCreateExtraClass = () => {
    setSelectedExtraClass(null);
    setSelectedTrainer(null);
    setSelectedStudents([]);
    setSelectAllStudents(false);
    setTrainerSearchQuery("");
    setStudentSearchQuery("");
    setStudentFilterType("all");
    setSelectedBatches([]);
    setBatchSearchQuery("");
    setBatchStudents([]);
    setSelectedCourses([]);
    setCourseSearchQuery("");
    setCourseStudents([]);
    form.reset({
      date: new Date(),
      startTime: "",
      endTime: "",
      trainerId: "",
      studentId: [],
    });
    // Reset permanent-class controls to defaults.
    setClassType("temporary");
    setRecurDays([]);
    setRecurTimings([{ startTime: "", endTime: "" }]);
    setRecurRule("WEEKLY_ALL");
    setQaEnabled(false);
    setQaFormLink("");
    setOpenModal("create");
  };

  // Handle edit extra class
  const handleEditExtraClass = async (extraClass: ExtraClass) => {
    setSelectedExtraClass(extraClass);
    
    const trainer = extraClass.trainer_id;
    if (trainer) {
      setSelectedTrainer({
        id: trainer._id || trainer.id,
        _id: trainer._id || trainer.id,
        first_name: trainer.first_name || '',
        last_name: trainer.last_name || '',
        email: trainer.email || '',
      });
      setTrainerSearchQuery(`${trainer.first_name || ''} ${trainer.last_name || ''}`);
    }
    
    const students = extraClass.student_id || [];
    const mappedStudents = students.map((s: any) => ({
      _id: s._id || s.id,
      id: s._id || s.id,
      first_name: s.first_name || '',
      last_name: s.last_name || '',
      email: s.email || '',
    }));
    setSelectedStudents(mappedStudents);
    
    form.reset({
      date: extraClass.date ? new Date(extraClass.date) : new Date(),
      startTime: extraClass.start_time || "",
      endTime: extraClass.end_time || "",
      trainerId: trainer?._id || trainer?.id || "",
      studentId: mappedStudents.map(s => s._id),
    });

    // Prefill permanent-class controls from the template's recurrence (if any).
    if (extraClass.class_type === "permanent" && extraClass.recurrence) {
      setClassType("permanent");
      setRecurDays(extraClass.recurrence.days || []);
      setRecurTimings(
        (extraClass.recurrence.timings || []).map((t) => ({ startTime: t.start_time, endTime: t.end_time }))
      );
      setRecurRule(extraClass.recurrence.rule || "WEEKLY_ALL");
      setQaEnabled(!!extraClass.qa_form_enabled);
      setQaFormLink(extraClass.qa_form_link || "");
    } else {
      setClassType("temporary");
      setRecurDays([]);
      setRecurTimings([{ startTime: "", endTime: "" }]);
      setRecurRule("WEEKLY_ALL");
      setQaEnabled(false);
      setQaFormLink("");
    }

    // Restore the student-selection mode so re-saving preserves dynamic behavior.
    const selMode = extraClass.student_selection_mode || "manual";
    setSelectAllStudents(selMode === "all" || selMode === "batch" || selMode === "course");
    setSelectedCourses([]);
    setCourseSearchQuery("");
    setCourseStudents([]);
    setSelectedBatches([]);
    setBatchSearchQuery("");
    setBatchStudents([]);

    const batchIds = extraClass.batch_ids || [];
    const courseIds = extraClass.selection_course_ids || [];
    // For DYNAMIC modes the members are the *live* resolved roster — select all of that
    // fresh pool (not the stored snapshot), so the form matches reality (e.g. 45/45).
    const selectAllFresh = (pool: Student[]) => {
      setSelectedStudents(pool);
      form.setValue("studentId", pool.map((s) => String(s._id || s.id)));
    };

    if (selMode === "course") {
      setStudentFilterType("course");
      const courses = allCourses.filter((c) => courseIds.includes(c._id));
      setSelectedCourses(courses);
      const merged = courses.length > 0 ? await fetchStudentsFromCourses(courses) : [];
      setCourseStudents(merged);
      selectAllFresh(merged);
    } else if (selMode === "batch") {
      setStudentFilterType("batch");
      const batches = allBatches.filter((b) => batchIds.includes(b._id));
      setSelectedBatches(batches);
      const merged = batches.length > 0 ? await fetchStudentsFromBatches(batches) : [];
      setBatchStudents(merged);
      selectAllFresh(merged);
    } else if (selMode === "all") {
      setStudentFilterType("all");
      selectAllFresh(allStudents);
    } else if (batchIds.length > 0 && allBatches.length > 0) {
      // Manual selection saved under a batch filter — show batch context, keep the snapshot selection.
      const batches = allBatches.filter((b) => batchIds.includes(b._id));
      setSelectedBatches(batches);
      const merged = await fetchStudentsFromBatches(batches);
      setBatchStudents(merged);
      setStudentFilterType("batch");
    } else {
      setStudentFilterType("all");
    }

    setOpenModal("edit");
  };

  // Handle delete confirmation
  const handleDeleteClick = (extraClass: ExtraClass) => {
    setSelectedExtraClass(extraClass);
    setOpenModal("delete");
  };

  // Actual delete function
  const handleDeleteExtraClass = async () => {
    if (!selectedExtraClass || !user?.accessToken) return;
    
    const extraClassId = selectedExtraClass._id || selectedExtraClass.id;
    if (!extraClassId) {
      toast.error("Invalid extra class ID");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.extraClass.delete}/${extraClassId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${user.accessToken}`,
          'Content-Type': 'application/json'
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to delete extra class');
      }

      toast.success("Extra class deleted successfully");
      setOpenModal(null);
      setSelectedExtraClass(null);
      fetchExtraClasses();
    } catch (error: any) {
      console.error("Error deleting extra class:", error);
      toast.error(error.message || "Failed to delete extra class");
    } finally {
      setSubmitting(false);
    }
  };

  // Form submission for create/edit
  const onSubmitExtraClass = async (values: ExtraClassFormValues) => {
    if (!user?.accessToken) {
      toast.error("Please log in to continue");
      return;
    }

    setSubmitting(true);
    try {
      const isEdit = openModal === "edit" && selectedExtraClass;
      const extraClassId = selectedExtraClass?._id || selectedExtraClass?.id;
      
      // Use the ref to get the latest selected students (avoids stale closure issues)
      const currentSelectedStudents = selectedStudentsRef.current;
      const studentIds = currentSelectedStudents.map(s => String(s._id || s.id)).filter(id => id && id !== 'undefined' && id !== 'null');
      
      console.log("=== FORM SUBMISSION DEBUG ===");
      console.log("selectAllStudents:", selectAllStudents);
      console.log("selectedStudents (state) count:", selectedStudents.length);
      console.log("selectedStudentsRef (ref) count:", currentSelectedStudents.length);
      console.log("currentSelectedStudents:", currentSelectedStudents);
      console.log("studentIds to send:", studentIds);
      console.log("form values.studentId:", values.studentId);
      
      const payload: Record<string, unknown> = {
        date: values.date.toISOString(),
        start_time: values.startTime,
        end_time: values.endTime,
        trainer_id: values.trainerId,
        student_id: studentIds,
      };
      payload.batch_ids = studentFilterType === "batch" ? selectedBatches.map((b) => b._id) : [];

      console.log("Submitting extra class:", payload);
      console.log("Student IDs being sent:", studentIds);
      console.log("Selected students:", selectedStudents);
      console.log("Form values studentId:", values.studentId);

      const url = isEdit 
        ? `${API_BASE_URL}${API_ENDPOINTS.extraClass.update}/${extraClassId}`
        : `${API_BASE_URL}${API_ENDPOINTS.extraClass.create}`;
      
      const response = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: {
          'Authorization': `Bearer ${user.accessToken}`,
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `Failed to ${isEdit ? 'update' : 'create'} extra class`);
      }

      const result = await response.json();
      console.log("Extra class saved:", result);

      toast.success(`Extra class ${isEdit ? 'updated' : 'created'} successfully`);
      setOpenModal(null);
      setSelectedExtraClass(null);
      fetchExtraClasses();
    } catch (error: any) {
      console.error("Error saving extra class:", error);
      toast.error(error.message || "Failed to save extra class");
    } finally {
      setSubmitting(false);
    }
  };

  // Submit handler for PERMANENT (recurring) classes. Validates the recurrence
  // controls manually (they live outside the react-hook-form schema) and posts a
  // template payload; the server materializes the concrete occurrences.
  const onSubmitPermanent = async () => {
    if (!user?.accessToken) {
      toast.error("Please log in to continue");
      return;
    }

    const trainerId = form.getValues("trainerId") || selectedTrainer?._id || selectedTrainer?.id;
    if (!trainerId) {
      toast.error("Trainer is required");
      return;
    }
    if (recurDays.length < 1 || recurDays.length > 7) {
      toast.error("Select 1 to 7 days");
      return;
    }
    const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
    const timings = recurTimings.filter((t) => t.startTime && t.endTime);
    if (timings.length < 1 || timings.length > 2) {
      toast.error("Add 1 or 2 timings");
      return;
    }
    for (const t of timings) {
      if (!timeRegex.test(t.startTime) || !timeRegex.test(t.endTime)) {
        toast.error("Timings must be in HH:MM (24-hour) format");
        return;
      }
      const [sh, sm] = t.startTime.split(":").map(Number);
      const [eh, em] = t.endTime.split(":").map(Number);
      if (eh * 60 + em <= sh * 60 + sm) {
        toast.error("Each timing's end time must be after its start time");
        return;
      }
    }
    if (!getApplicableRules(recurDays.length, timings.length).includes(recurRule)) {
      toast.error("The selected combination rule is not valid for the chosen days/timings");
      return;
    }
    if (qaEnabled && !/^https?:\/\/\S+$/i.test(qaFormLink.trim())) {
      toast.error("Enter a valid question-form link (http/https URL) or turn off Q&A reminders");
      return;
    }

    setSubmitting(true);
    try {
      const isEdit = openModal === "edit" && selectedExtraClass;
      const extraClassId = selectedExtraClass?._id || selectedExtraClass?.id;

      const studentIds = selectedStudentsRef.current
        .map((s) => String(s._id || s.id))
        .filter((id) => id && id !== "undefined" && id !== "null");

      const payload: Record<string, unknown> = {
        class_type: "permanent",
        trainer_id: trainerId,
        student_id: studentIds,
        batch_ids: studentFilterType === "batch" ? selectedBatches.map((b) => b._id) : [],
        recurrence: {
          days: [...recurDays].sort((a, b) => a - b),
          timings: timings.map((t) => ({ start_time: t.startTime, end_time: t.endTime })),
          rule: recurRule,
        },
        // Dynamic selection: when "All" is checked for a filter, future sessions auto-include
        // newly-added members of that scope (all students / selected batches / selected course).
        student_selection_mode: selectAllStudents
          ? (studentFilterType === "all" ? "all" : studentFilterType === "batch" ? "batch" : studentFilterType === "course" ? "course" : "manual")
          : "manual",
        selection_course_ids: (selectAllStudents && studentFilterType === "course") ? selectedCourses.map((c) => c._id) : [],
        qa_form_enabled: qaEnabled,
        qa_form_link: qaEnabled ? qaFormLink.trim() : "",
      };

      const url = isEdit
        ? `${API_BASE_URL}${API_ENDPOINTS.extraClass.update}/${extraClassId}`
        : `${API_BASE_URL}${API_ENDPOINTS.extraClass.create}`;

      const response = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: {
          Authorization: `Bearer ${user.accessToken}`,
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `Failed to ${isEdit ? "update" : "create"} permanent class`);
      }

      toast.success(`Permanent class ${isEdit ? "updated" : "created"} successfully`);
      setOpenModal(null);
      setSelectedExtraClass(null);
      fetchExtraClasses();
    } catch (error: any) {
      console.error("Error saving permanent class:", error);
      toast.error(error.message || "Failed to save permanent class");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Extra Classes</h1>
          <p className="text-sm text-gray-500">
            Create and manage supplementary classes
          </p>
        </div>
        <Button className="flex items-center gap-2" onClick={handleCreateExtraClass}>
          <Plus className="h-4 w-4" />
          <span>Add Extra Class</span>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Extra Classes Management</CardTitle>
          <CardDescription>
            View and manage your supplementary classes
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative w-full md:w-72 mb-6">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <Input 
              placeholder="Search extra classes..." 
              className="pl-9" 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {/* Phones: one card per class with the meeting link written out in full, so the
              link is on screen without scrolling a 7-column table sideways. */}
          <div className="md:hidden space-y-3">
            {loading ? (
              <p className="text-center py-8 text-sm text-gray-500">Loading extra classes...</p>
            ) : paginatedExtraClasses.length === 0 ? (
              <p className="text-center py-8 text-sm text-gray-500">
                No extra classes found.{searchTerm && <span> Try adjusting your search.</span>}
              </p>
            ) : (
              paginatedExtraClasses.map((extraClass, index) => {
                const trainer = extraClass.trainer_id;
                const students = Array.isArray(extraClass.student_id) ? extraClass.student_id : [];
                const isTemplate = extraClass.class_type === "permanent";
                const startUrl = extraClass.zoom_start_url;
                const joinUrl = extraClass.zoom_join_url;
                // Google Meet uses one URL for host and students; show it once.
                const sameLink = !!startUrl && startUrl === joinUrl;
                const canStartNow = canStartNowFor(extraClass);

                return (
                  <div
                    key={extraClass._id || extraClass.id || `extraclass-card-${index}`}
                    className="rounded-lg border p-3 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        {isTemplate ? (
                          <div className="flex flex-wrap items-center gap-1">
                            <Badge className="bg-purple-100 text-purple-700 hover:bg-purple-100">
                              <LinkIcon className="h-3 w-3 mr-1" />
                              Permanent
                            </Badge>
                            {extraClass.qa_form_enabled && (
                              <Badge variant="outline" className="text-purple-600 border-purple-300">Q&amp;A</Badge>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-sm font-medium">
                            <Calendar className="h-4 w-4 text-gray-500" />
                            {formatDate(extraClass.date)}
                          </div>
                        )}
                        <div className="flex items-center gap-1 text-sm text-gray-600">
                          <Clock className="h-3 w-3 text-gray-400 shrink-0" />
                          {isTemplate ? (
                            extraClass.occurrence_date
                              ? <span>Next: {formatDate(extraClass.occurrence_date)} {formatTime(extraClass.occurrence_start_time)}–{formatTime(extraClass.occurrence_end_time)}</span>
                              : <span>{summarizeRecurrence(extraClass.recurrence)}</span>
                          ) : (
                            <span>{formatTime(extraClass.start_time)} - {formatTime(extraClass.end_time)}</span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
                          <span>{trainer ? `${trainer.first_name} ${trainer.last_name}` : 'No trainer'}</span>
                          <Badge variant="secondary">
                            <Users className="h-3 w-3 mr-1" />
                            {students.length} {students.length === 1 ? 'student' : 'students'}
                          </Badge>
                        </div>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-8 w-8 p-0 shrink-0">
                            <MoreVertical className="h-4 w-4" />
                            <span className="sr-only">Open menu</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleEditExtraClass(extraClass)}>
                            <Pencil className="mr-2 h-4 w-4" />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleDeleteClick(extraClass)}
                            className="text-red-600 focus:text-red-600"
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    {joinUrl || startUrl ? (
                      <div className="space-y-2">
                        {(sameLink
                          ? [{ label: 'Meeting link', url: joinUrl!, tone: 'blue' }]
                          : [
                              ...(startUrl ? [{ label: 'Start link (host)', url: startUrl, tone: 'blue' }] : []),
                              ...(joinUrl ? [{ label: 'Join link (students)', url: joinUrl, tone: 'green' }] : []),
                            ]
                        ).map(({ label, url, tone }) => (
                          <div
                            key={label}
                            className={tone === 'blue'
                              ? 'rounded-md border border-blue-200 bg-blue-50 p-2'
                              : 'rounded-md border border-green-200 bg-green-50 p-2'}
                          >
                            <p className="text-xs font-medium text-gray-700 mb-1">{label}</p>
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block text-sm text-blue-700 underline break-all select-all"
                            >
                              {url}
                            </a>
                            <div className="mt-2 flex gap-2">
                              <Button size="sm" className="flex-1" onClick={() => window.open(url, '_blank')}>
                                <ExternalLink className="h-4 w-4 mr-1" />
                                Open
                              </Button>
                              <Button size="sm" variant="outline" className="flex-1" onClick={() => copyLink(url, label)}>
                                <Copy className="h-4 w-4 mr-1" />
                                Copy
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : canStartNow ? (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          className="flex-1"
                          onClick={() => openMeeting(extraClass, 'start')}
                        >
                          <Play className="h-4 w-4 mr-1" />
                          Start class
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          onClick={() => openMeeting(extraClass, 'join')}
                        >
                          <LinkIcon className="h-4 w-4 mr-1" />
                          Join
                        </Button>
                      </div>
                    ) : (
                      <p className="text-xs text-gray-500">
                        Meeting link appears here about 30 minutes before the class (this page refreshes by itself).
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Trainer</TableHead>
                <TableHead>Students</TableHead>
                <TableHead>Start Link</TableHead>
                <TableHead>Join Link</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8">
                    Loading extra classes...
                  </TableCell>
                </TableRow>
              ) : paginatedExtraClasses.length > 0 ? (
                paginatedExtraClasses.map((extraClass, index) => {
                  const trainer = extraClass.trainer_id;
                  const students = Array.isArray(extraClass.student_id) ? extraClass.student_id : [];
                  const hasStartLink = !!extraClass.zoom_start_url;
                  const hasJoinLink = !!extraClass.zoom_join_url;
                  // Admin list only returns parent-less docs, so any permanent row here is a template.
                  const isTemplate = extraClass.class_type === "permanent";

                  const canStartNow = canStartNowFor(extraClass);

                  // Debug: Log the URLs to verify they're different
                  console.log('Extra Class URLs:', {
                    id: extraClass._id,
                    start_url: extraClass.zoom_start_url,
                    join_url: extraClass.zoom_join_url,
                    areEqual: extraClass.zoom_start_url === extraClass.zoom_join_url
                  });
                  
                  const copyToClipboard = async (text: string, label: string) => {
                    try {
                      await navigator.clipboard.writeText(text);
                      toast.success(`${label} copied to clipboard!`);
                    } catch (err) {
                      toast.error('Failed to copy link');
                    }
                  };
                  
                  return (
                    <TableRow key={extraClass._id || extraClass.id || `extraclass-${index}`}>
                      <TableCell className="font-medium">
                        {isTemplate ? (
                          <div className="flex flex-wrap items-center gap-1">
                            <Badge className="bg-purple-100 text-purple-700 hover:bg-purple-100">
                              <LinkIcon className="h-3 w-3 mr-1" />
                              Permanent
                            </Badge>
                            {extraClass.qa_form_enabled && (
                              <Badge variant="outline" className="text-purple-600 border-purple-300">Q&amp;A</Badge>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-gray-500" />
                            {formatDate(extraClass.date)}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {isTemplate ? (
                          <div className="flex flex-col gap-0.5">
                            <span className="text-sm text-gray-600">{summarizeRecurrence(extraClass.recurrence)}</span>
                            {extraClass.occurrence_date && (
                              <span className="flex items-center gap-1 text-xs text-gray-500">
                                <Clock className="h-3 w-3 text-gray-400" />
                                Next: {formatDate(extraClass.occurrence_date)} {formatTime(extraClass.occurrence_start_time)}–{formatTime(extraClass.occurrence_end_time)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-sm">
                            <Clock className="h-3 w-3 text-gray-400" />
                            {formatTime(extraClass.start_time)} - {formatTime(extraClass.end_time)}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {trainer ? (
                          <span>{trainer.first_name} {trainer.last_name}</span>
                        ) : (
                          <span className="text-gray-400">N/A</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          <Users className="h-3 w-3 mr-1" />
                          {students.length} {students.length === 1 ? 'student' : 'students'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {hasStartLink ? (
                          <div className="flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-700"
                              onClick={() => {
                                console.log('START button clicked, URL:', extraClass.zoom_start_url);
                                window.open(extraClass.zoom_start_url, '_blank');
                              }}
                            >
                              <Play className="h-3 w-3 mr-1" />
                              Start
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0"
                              onClick={() => copyToClipboard(extraClass.zoom_start_url!, 'Start link')}
                            >
                              <Copy className="h-3 w-3 text-gray-500" />
                            </Button>
                          </div>
                        ) : canStartNow ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-700"
                            onClick={() => openMeeting(extraClass, 'start')}
                          >
                            <Play className="h-3 w-3 mr-1" />
                            Start
                          </Button>
                        ) : (
                          <Badge variant="outline" className="text-gray-400">
                            Pending
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {hasJoinLink ? (
                          <div className="flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs bg-green-50 hover:bg-green-100 border-green-200 text-green-700"
                              onClick={() => {
                                console.log('JOIN button clicked, URL:', extraClass.zoom_join_url);
                                window.open(extraClass.zoom_join_url, '_blank');
                              }}
                            >
                              <LinkIcon className="h-3 w-3 mr-1" />
                              Join
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0"
                              onClick={() => copyToClipboard(extraClass.zoom_join_url!, 'Join link')}
                            >
                              <Copy className="h-3 w-3 text-gray-500" />
                            </Button>
                          </div>
                        ) : canStartNow ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs bg-green-50 hover:bg-green-100 border-green-200 text-green-700"
                            onClick={() => openMeeting(extraClass, 'join')}
                          >
                            <LinkIcon className="h-3 w-3 mr-1" />
                            Join
                          </Button>
                        ) : (
                          <Badge variant="outline" className="text-gray-400">
                            Pending
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                              <MoreVertical className="h-4 w-4" />
                              <span className="sr-only">Open menu</span>
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleEditExtraClass(extraClass)}>
                              <Pencil className="mr-2 h-4 w-4" />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem 
                              onClick={() => handleDeleteClick(extraClass)}
                              className="text-red-600 focus:text-red-600"
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-gray-500">
                    No extra classes found. 
                    {searchTerm && (
                      <span> Try adjusting your search.</span>
                    )}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          </div>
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

      {/* Create/Edit Extra Class Dialog */}
      <Dialog open={openModal === "create" || openModal === "edit"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{openModal === "edit" ? "Edit Extra Class" : "Add Extra Class"}</DialogTitle>
            <DialogDescription>
              {openModal === "edit" 
                ? "Update the extra class details below."
                : "Fill out the form below to create a new extra class."}
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmitExtraClass)} className="space-y-6">
              {/* Class type toggle: temporary (default, one-off) vs permanent (recurring) */}
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">Permanent (recurring) class</p>
                  <p className="text-xs text-gray-500">
                    Off = a one-time class on a specific date. On = recurs on chosen days/timings.
                  </p>
                </div>
                <Switch
                  checked={classType === "permanent"}
                  onCheckedChange={(v) => setClassType(v ? "permanent" : "temporary")}
                />
              </div>

              {classType === "temporary" && (<>
              {/* Date Selection */}
              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Date</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            className="pl-3 text-left font-normal flex justify-start"
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {field.value ? (
                              format(field.value, "PPP")
                            ) : (
                              <span>Pick a date</span>
                            )}
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <CalendarComponent
                          mode="single"
                          selected={field.value}
                          onSelect={field.onChange}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Time Fields */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="startTime"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Start Time</FormLabel>
                      <FormControl>
                        <Input
                          type="time"
                          {...field}
                          placeholder="HH:MM"
                        />
                      </FormControl>
                      <FormDescription>24-hour format</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="endTime"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>End Time</FormLabel>
                      <FormControl>
                        <Input
                          type="time"
                          {...field}
                          placeholder="HH:MM"
                        />
                      </FormControl>
                      <FormDescription>24-hour format</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              </>)}

              {classType === "permanent" && (
                <div className="space-y-5">
                  {/* Days (1-7) */}
                  <div>
                    <FormLabel>Days</FormLabel>
                    <p className="text-xs text-gray-500 mb-2">Choose 1–7 weekdays</p>
                    <div className="flex flex-wrap gap-2">
                      {DAYS_OF_WEEK.map((d) => {
                        const active = recurDays.includes(d.value);
                        return (
                          <Button
                            key={d.value}
                            type="button"
                            size="sm"
                            variant={active ? "default" : "outline"}
                            onClick={() =>
                              setRecurDays((prev) =>
                                active ? prev.filter((x) => x !== d.value) : [...prev, d.value]
                              )
                            }
                          >
                            {d.label}
                          </Button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Timings (1-2) */}
                  <div>
                    <FormLabel>Timings</FormLabel>
                    <p className="text-xs text-gray-500 mb-2">Add 1 or 2 timings (24-hour)</p>
                    <div className="space-y-2">
                      {recurTimings.map((t, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <Input
                            type="time"
                            value={t.startTime}
                            onChange={(e) =>
                              setRecurTimings((prev) => prev.map((x, j) => (j === i ? { ...x, startTime: e.target.value } : x)))
                            }
                          />
                          <span className="text-gray-400 text-sm">to</span>
                          <Input
                            type="time"
                            value={t.endTime}
                            onChange={(e) =>
                              setRecurTimings((prev) => prev.map((x, j) => (j === i ? { ...x, endTime: e.target.value } : x)))
                            }
                          />
                          {recurTimings.length > 1 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0"
                              onClick={() => setRecurTimings((prev) => prev.filter((_, j) => j !== i))}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      ))}
                      {recurTimings.length < 2 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setRecurTimings((prev) => [...prev, { startTime: "", endTime: "" }])}
                        >
                          <Plus className="h-3 w-3 mr-1" /> Add timing
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Combination rule — searchable dropdown */}
                  <div className="flex flex-col">
                    <FormLabel>Combination rule</FormLabel>
                    <p className="text-xs text-gray-500 mb-2">
                      How sessions are scheduled across the chosen days/timings
                    </p>
                    <Popover open={ruleOpen} onOpenChange={setRuleOpen}>
                      <PopoverTrigger asChild>
                        <Button type="button" variant="outline" className="justify-between font-normal">
                          <span className="truncate">{RULE_LABELS[recurRule]}</span>
                          <Search className="h-4 w-4 opacity-50 shrink-0" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                        <Command>
                          <CommandInput placeholder="Search rules..." />
                          <CommandList>
                            <CommandEmpty>No matching rule.</CommandEmpty>
                            <CommandGroup>
                              {getApplicableRules(
                                recurDays.length,
                                recurTimings.filter((t) => t.startTime && t.endTime).length
                              ).map((r) => (
                                <CommandItem
                                  key={r}
                                  value={RULE_LABELS[r]}
                                  onSelect={() => { setRecurRule(r); setRuleOpen(false); }}
                                >
                                  <Check className={`mr-2 h-4 w-4 ${recurRule === r ? "opacity-100" : "opacity-0"}`} />
                                  {RULE_LABELS[r]}
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>

                  {/* Q&A question-form reminder */}
                  <div className="rounded-lg border p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">Send Q&amp;A question-form link (WhatsApp)</p>
                        <p className="text-xs text-gray-500">
                          Sent to selected students 2 days before each session. Submission cutoff = 2 hours before start.
                        </p>
                      </div>
                      <Switch checked={qaEnabled} onCheckedChange={setQaEnabled} />
                    </div>
                    {qaEnabled && (
                      <div>
                        <FormLabel>Question form link</FormLabel>
                        <Input
                          className="mt-1"
                          placeholder="https://docs.google.com/forms/..."
                          value={qaFormLink}
                          onChange={(e) => setQaFormLink(e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Trainer Selection */}
              <FormField
                control={form.control}
                name="trainerId"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Trainer</FormLabel>
                    <Popover open={trainerSearchOpen} onOpenChange={setTrainerSearchOpen}>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            role="combobox"
                            className="w-full justify-between"
                            disabled={trainersLoading}
                          >
                            {selectedTrainer 
                              ? `${selectedTrainer.first_name} ${selectedTrainer.last_name}`
                              : "Search and select trainer..."}
                            <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-full p-0" align="start">
                        <Command shouldFilter={false}>
                          <CommandInput
                            placeholder="Search trainers..."
                            value={trainerSearchQuery}
                            onValueChange={setTrainerSearchQuery}
                          />
                          <CommandList>
                            <CommandEmpty>No trainers found.</CommandEmpty>
                            <CommandGroup>
                              {(trainerSearchQuery.trim() === '' ? trainers : trainerSearchResults).map((trainer) => {
                                const trainerId = trainer.id || (trainer as any)._id;
                                const isSelected = selectedTrainer && (
                                  selectedTrainer.id === trainer.id || 
                                  (selectedTrainer as any)._id === (trainer as any)._id
                                );
                                return (
                                <CommandItem
                                  key={trainerId}
                                  value={trainerId}
                                  onSelect={() => handleTrainerSelect(trainer)}
                                >
                                  <Check
                                    className={`mr-2 h-4 w-4 ${
                                      isSelected ? "opacity-100" : "opacity-0"
                                    }`}
                                  />
                                  <div className="flex-1">
                                    <div className="font-medium">
                                      {trainer.first_name} {trainer.last_name}
                                    </div>
                                    <div className="text-sm text-gray-500">{trainer.email}</div>
                                  </div>
                                </CommandItem>
                                );
                              })}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Student Filter Type */}
              <div className="space-y-4">
                <div className="flex flex-col space-y-2">
                  <FormLabel>Student Selection Filter</FormLabel>
                  <Select
                    value={studentFilterType}
                    onValueChange={(value: StudentFilterType) => handleFilterTypeChange(value)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select filter type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Registered Students</SelectItem>
                      <SelectItem value="batch">Filter by Batch</SelectItem>
                      <SelectItem value="course">Filter by Course</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    {studentFilterType === "all" 
                      ? "Show all active registered students" 
                      : studentFilterType === "batch"
                      ? "Filter students by one or more batches"
                      : "Filter students by a specific course"}
                  </FormDescription>
                </div>

                {/* Batch Selection - Only shown when batch filter is selected (multi-select) */}
                {studentFilterType === "batch" && (
                  <div className="flex flex-col space-y-2">
                    <FormLabel>Select Batches</FormLabel>
                    <Popover open={batchSearchOpen} onOpenChange={setBatchSearchOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          role="combobox"
                          className="w-full justify-between"
                        >
                          {selectedBatches.length > 0
                            ? `${selectedBatches.length} batch${selectedBatches.length === 1 ? "" : "es"} selected`
                            : "Search and select batches..."}
                          <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-full p-0" align="start">
                        <Command shouldFilter={false}>
                          <CommandInput
                            placeholder="Search batches..."
                            value={batchSearchQuery}
                            onValueChange={setBatchSearchQuery}
                          />
                          <CommandList>
                            <CommandEmpty>No batches found.</CommandEmpty>
                            <CommandGroup>
                              {(batchSearchQuery.trim() === '' ? allBatches : batchSearchResults).map((batch) => (
                                <CommandItem
                                  key={batch._id}
                                  value={batch._id}
                                  onSelect={() => handleBatchSelect(batch)}
                                >
                                  <Check
                                    className={`mr-2 h-4 w-4 ${
                                      selectedBatches.some((b) => b._id === batch._id)
                                        ? "opacity-100"
                                        : "opacity-0"
                                    }`}
                                  />
                                  <div className="flex-1">
                                    <div className="font-medium">
                                      {batch.title}
                                    </div>
                                    {batch.course_id?.title && (
                                      <div className="text-sm text-gray-500">
                                        Course: {batch.course_id.title}
                                      </div>
                                    )}
                                    <div className="text-xs text-gray-400">
                                      {batch.students?.length || 0} students
                                    </div>
                                  </div>
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                    {selectedBatches.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedBatches.map((batch) => (
                          <Badge
                            key={batch._id}
                            variant="secondary"
                            className="pl-2 pr-1 py-1 gap-1"
                          >
                            {batch.title}
                            <button
                              type="button"
                              onClick={() => handleBatchRemove(batch)}
                              className="rounded-full hover:bg-muted p-0.5"
                              aria-label={`Remove ${batch.title}`}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                    {selectedBatches.length > 0 && (
                      <Badge variant="outline" className="w-fit">
                        {batchStudents.length} student{batchStudents.length === 1 ? "" : "s"} from selected batch{selectedBatches.length === 1 ? "" : "es"}
                      </Badge>
                    )}
                  </div>
                )}

                {/* Course Selection - Only shown when course filter is selected (multi-select) */}
                {studentFilterType === "course" && (
                  <div className="flex flex-col space-y-2">
                    <FormLabel>Select Courses</FormLabel>
                    <Popover open={courseSearchOpen} onOpenChange={setCourseSearchOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          role="combobox"
                          className="w-full justify-between"
                        >
                          {selectedCourses.length > 0
                            ? `${selectedCourses.length} course${selectedCourses.length === 1 ? "" : "s"} selected`
                            : "Search and select courses..."}
                          <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                        <Command shouldFilter={false}>
                          <CommandInput
                            placeholder="Search courses..."
                            value={courseSearchQuery}
                            onValueChange={setCourseSearchQuery}
                          />
                          <CommandList>
                            <CommandEmpty>No courses found.</CommandEmpty>
                            <CommandGroup>
                              {(courseSearchQuery.trim() === '' ? allCourses : courseSearchResults).map((course) => (
                                <CommandItem
                                  key={course._id}
                                  value={course._id}
                                  onSelect={() => handleCourseSelect(course)}
                                >
                                  <Check
                                    className={`mr-2 h-4 w-4 ${
                                      selectedCourses.some((c) => c._id === course._id)
                                        ? "opacity-100"
                                        : "opacity-0"
                                    }`}
                                  />
                                  <div className="flex-1">
                                    <div className="font-medium">
                                      {course.title}
                                    </div>
                                  </div>
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                    {selectedCourses.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedCourses.map((course) => (
                          <Badge
                            key={course._id}
                            variant="secondary"
                            className="pl-2 pr-1 py-1 gap-1"
                          >
                            {course.title}
                            <button
                              type="button"
                              onClick={() => handleCourseRemove(course)}
                              className="rounded-full hover:bg-muted p-0.5"
                              aria-label={`Remove ${course.title}`}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                    {selectedCourses.length > 0 && (
                      <Badge variant="outline" className="w-fit">
                        {courseStudents.length} student{courseStudents.length === 1 ? "" : "s"} from selected course{selectedCourses.length === 1 ? "" : "s"}
                      </Badge>
                    )}
                  </div>
                )}
              </div>

              {/* Student Multi-Select */}
              <FormField
                control={form.control}
                name="studentId"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Students (Optional)</FormLabel>
                    {studentFilterType === "batch" && selectedBatches.length === 0 ? (
                      <div className="text-sm text-gray-500 p-4 border rounded-md bg-gray-50">
                        Please select one or more batches to see suggested students.
                      </div>
                    ) : studentFilterType === "course" && selectedCourses.length === 0 ? (
                      <div className="text-sm text-gray-500 p-4 border rounded-md bg-gray-50">
                        Please select one or more courses to see available students.
                      </div>
                    ) : (
                    <Popover open={studentSearchOpen} onOpenChange={setStudentSearchOpen}>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            role="combobox"
                            className="w-full justify-between"
                          >
                            {selectAllStudents 
                              ? `All ${studentFilterType === "batch" ? "batch " : studentFilterType === "course" ? "course " : ""}students selected`
                              : selectedStudents.length > 0 
                              ? `${selectedStudents.length} student${selectedStudents.length === 1 ? '' : 's'} selected`
                              : "Search and select students..."}
                            <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-full p-0" align="start">
                        <Command shouldFilter={false}>
                          <CommandInput
                            placeholder="Search students..."
                            value={studentSearchQuery}
                            onValueChange={setStudentSearchQuery}
                          />
                          <CommandList>
                            <CommandEmpty>
                              {studentFilterType === "batch" && batchStudents.length === 0
                                ? (selectedBatches.length === 0 ? "Select batches first." : "No students in selected batches.")
                                : studentFilterType === "course" && courseStudents.length === 0
                                ? "No students enrolled in this course."
                                : "No students found."}
                            </CommandEmpty>
                            <CommandGroup>
                              {/* All option at the top */}
                              <CommandItem
                                onSelect={handleSelectAllStudents}
                                className="font-semibold"
                              >
                                <Checkbox
                                  checked={selectAllStudents}
                                  onCheckedChange={handleSelectAllStudents}
                                  className="mr-2"
                                />
                                All {studentFilterType === "batch" ? "Batch Students" : studentFilterType === "course" ? "Course Students" : "Students"}
                              </CommandItem>
                              {(studentSearchQuery.trim() === '' ? getAvailableStudents() : studentSearchResults).map((student) => {
                                const isSelected = selectedStudents.some(s => s._id === student._id);
                                return (
                                  <CommandItem
                                    key={student._id}
                                    value={student._id}
                                    onSelect={() => handleStudentToggle(student)}
                                  >
                                    <Checkbox
                                      checked={isSelected}
                                      onCheckedChange={() => handleStudentToggle(student)}
                                      className="mr-2"
                                    />
                                    <div className="flex-1">
                                      <div className="font-medium">
                                        {student.first_name} {student.last_name}
                                      </div>
                                      <div className="text-sm text-gray-500">{student.email}</div>
                                    </div>
                                  </CommandItem>
                                );
                              })}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                    )}
                    {selectedStudents.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {selectAllStudents && (
                          <Badge variant="secondary" className="flex items-center gap-1">
                            All Students
                            <X
                              className="h-3 w-3 cursor-pointer"
                              onClick={() => {
                                setSelectAllStudents(false);
                                setSelectedStudents([]);
                                form.setValue("studentId", []);
                              }}
                            />
                          </Badge>
                        )}
                        {!selectAllStudents && selectedStudents.slice(0, 5).map((student) => (
                          <Badge key={student._id} variant="secondary" className="flex items-center gap-1">
                            {student.first_name} {student.last_name}
                            <X
                              className="h-3 w-3 cursor-pointer"
                              onClick={() => handleStudentToggle(student)}
                            />
                          </Badge>
                        ))}
                        {!selectAllStudents && selectedStudents.length > 5 && (
                          <Badge variant="outline">
                            +{selectedStudents.length - 5} more
                          </Badge>
                        )}
                      </div>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpenModal(null)} disabled={submitting}>
                  Cancel
                </Button>
                {classType === "permanent" ? (
                  <Button type="button" disabled={submitting} onClick={onSubmitPermanent}>
                    {submitting ? "Saving..." : (openModal === "edit" ? "Update Permanent Class" : "Add Permanent Class")}
                  </Button>
                ) : (
                  <Button type="submit" disabled={submitting}>
                    {submitting ? "Saving..." : (openModal === "edit" ? "Update Extra Class" : "Add Extra Class")}
                  </Button>
                )}
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={openModal === "delete"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Extra Class</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this extra class scheduled for {selectedExtraClass ? formatDate(selectedExtraClass.date) : ''}? 
              This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpenModal(null)} disabled={submitting}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteExtraClass}
              disabled={submitting}
            >
              {submitting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default ExtraClassesPage;
