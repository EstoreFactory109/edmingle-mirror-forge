import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { usePagination } from "@/hooks/usePagination";
import { PaginationControls } from "@/components/admin/PaginationControls";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Clock, Calendar, Pencil, Trash2, Plus, Search, Mail, MoreVertical, Filter, X, ArrowUpDown, ArrowUp, ArrowDown, Link as LinkIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useBatchOperations } from "@/hooks/useBatchOperations";
import BatchService, { BatchSchedule, CreateBatchScheduleRequest, UpdateBatchScheduleRequest, WebinarLinkMode } from "@/services/BatchService";

const scheduleFormSchema = z.object({
  batchId: z.string().min(1, "Please select a batch"),
  daysOfWeek: z.array(z.string()).min(1, "Please select at least one day").refine((days) => {
    return days.every(day => {
      const num = parseInt(day);
      return !isNaN(num) && num >= 0 && num <= 6;
    });
  }, "Please select valid days"),
  startTime: z.string().min(1, "Start time is required").regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Invalid time format (HH:MM)"),
  endTime: z.string().min(1, "End time is required").regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Invalid time format (HH:MM)"),
  webinarLink: z.string().optional(),
  // Whether the link above is one webinar or a page listing several. Each mode
  // has its own WhatsApp template, because their URLs sit under different bases.
  webinarLinkMode: z.enum(["single", "multiple"]),
  trialWebinarLink: z.string().optional(),
  trialWebinarLinkMode: z.enum(["single", "multiple"]),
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

type ScheduleFormValues = z.infer<typeof scheduleFormSchema>;

const DAYS_OF_WEEK = [
  { value: "0", label: "Sunday" },
  { value: "1", label: "Monday" },
  { value: "2", label: "Tuesday" },
  { value: "3", label: "Wednesday" },
  { value: "4", label: "Thursday" },
  { value: "5", label: "Friday" },
  { value: "6", label: "Saturday" },
];

interface Batch {
  _id: string;
  id: string;
  title: string;
  course_id: {
    _id: string;
    title: string;
    types?: 'live' | 'video' | 'webinar';
  };
  schedule?: Array<{
    _id: string;
    day_of_week: number;
    start_time: string;
    end_time: string;
    webinar_link?: string;
    webinar_link_mode?: WebinarLinkMode;
    trial_webinar_link?: string;
    trial_webinar_link_mode?: WebinarLinkMode;
  }>;
}

const Schedules = () => {
  const [schedules, setSchedules] = useState<BatchSchedule[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [openModal, setOpenModal] = useState<"create" | "edit" | "delete" | null>(null);
  const [selectedSchedule, setSelectedSchedule] = useState<BatchSchedule | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDay, setSelectedDay] = useState<string>("all");
  const [timeSortOrder, setTimeSortOrder] = useState<"none" | "asc" | "desc">("none");
  // Webinar link handling: one shared link vs. a different link per day (create),
  // and which other days to copy the link to (edit — Option A).
  const [sameLinkForAllDays, setSameLinkForAllDays] = useState(true);
  const [perDayLinks, setPerDayLinks] = useState<Record<string, string>>({});
  const [applyToScheduleIds, setApplyToScheduleIds] = useState<string[]>([]);

  const {
    loading,
    createBatchSchedule,
    updateBatchSchedule,
    deleteBatchSchedule,
    getAllBatchSchedules,
    getAllBatches,
  } = useBatchOperations();

  const form = useForm<ScheduleFormValues>({
    resolver: zodResolver(scheduleFormSchema),
    defaultValues: {
      batchId: "",
      daysOfWeek: [],
      startTime: "",
      endTime: "",
      webinarLink: "",
      webinarLinkMode: "single",
      trialWebinarLink: "",
      trialWebinarLinkMode: "single",
    },
  });

  // Load schedules and batches on mount
  useEffect(() => {
    fetchSchedules();
    fetchBatches();
  }, []);

  const fetchSchedules = async () => {
    try {
      const data = await getAllBatchSchedules();
      console.log("DEBUG: Fetched schedules data:", data);
      // Ensure data is always an array
      setSchedules(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Error fetching schedules:", error);
      toast.error("Failed to load schedules");
      setSchedules([]); // Set empty array on error
    }
  };

  const fetchBatches = async () => {
    try {
      const data = await getAllBatches();
      console.log("DEBUG: Fetched batches data:", data);
      // Ensure data is always an array
      setBatches(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Error fetching batches:", error);
      toast.error("Failed to load batches");
      setBatches([]); // Set empty array on error
    }
  };

  const handleCreateSchedule = () => {
    form.reset({
      batchId: "",
      daysOfWeek: [],
      startTime: "",
      endTime: "",
      webinarLink: "",
      webinarLinkMode: "single",
      trialWebinarLink: "",
      trialWebinarLinkMode: "single",
    });
    setSameLinkForAllDays(true);
    setPerDayLinks({});
    setApplyToScheduleIds([]);
    setOpenModal("create");
  };

  const handleEditSchedule = (schedule: BatchSchedule) => {
    setSelectedSchedule(schedule);
    form.reset({
      batchId: schedule.batch_id,
      daysOfWeek: [schedule.day_of_week.toString()],
      startTime: schedule.start_time,
      endTime: schedule.end_time,
      webinarLink: schedule.webinar_link || "",
      webinarLinkMode: schedule.webinar_link_mode || "single",
      trialWebinarLink: schedule.trial_webinar_link || "",
      trialWebinarLinkMode: schedule.trial_webinar_link_mode || "single",
    });
    setApplyToScheduleIds([]);
    setOpenModal("edit");
  };

  const toggleApplyTo = (scheduleId: string) => {
    setApplyToScheduleIds((prev) =>
      prev.includes(scheduleId) ? prev.filter((id) => id !== scheduleId) : [...prev, scheduleId]
    );
  };

  const handleDeleteConfirm = (schedule: BatchSchedule) => {
    setSelectedSchedule(schedule);
    setOpenModal("delete");
  };

  const onSubmit = async (values: ScheduleFormValues) => {
    try {
      setIsLoading(true);

      if (openModal === "create") {
        if (!values.batchId || !values.startTime || !values.endTime || values.daysOfWeek.length === 0) {
          toast.error("All fields are required");
          return;
        }

        const selectedBatch = getBatchById(values.batchId);
        const isWebinarBatch = selectedBatch?.course_id?.types === "webinar";

        // Filter out days that already have schedules for this batch
        const newDays = values.daysOfWeek.filter(dayStr => {
          const dayOfWeek = parseInt(dayStr);
          return !scheduleExists(values.batchId, dayOfWeek);
        });

        if (newDays.length === 0) {
          toast.error("All selected days already have schedules for this batch");
          return;
        }

        // Resolve the webinar link for a given day (shared vs. per-day).
        const sharedLink = values.webinarLink?.trim() || undefined;
        const linkForDay = (dayStr: string): string | undefined =>
          sameLinkForAllDays ? sharedLink : (perDayLinks[dayStr]?.trim() || undefined);

        // Webinar batches must have a link for every day we're about to create.
        if (isWebinarBatch) {
          const missing = newDays.filter((dayStr) => !linkForDay(dayStr));
          if (missing.length > 0) {
            const missingNames = missing.map((d) => getDayName(parseInt(d))).join(', ');
            toast.error(
              sameLinkForAllDays
                ? "Webinar link is required for webinar course schedules"
                : `Webinar link is required for: ${missingNames}`
            );
            return;
          }
        }

        if (newDays.length < values.daysOfWeek.length) {
          const existingDays = values.daysOfWeek.filter(dayStr => {
            const dayOfWeek = parseInt(dayStr);
            return scheduleExists(values.batchId, dayOfWeek);
          });
          const existingDayNames = existingDays.map(day => getDayName(parseInt(day))).join(', ');
          toast.warning(`Schedules already exist for: ${existingDayNames}. Only creating new schedules.`);
        }

        // Create multiple schedules for each new day
        const createPromises = newDays.map(async (dayStr) => {
          const dayOfWeek = parseInt(dayStr);
          if (isNaN(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
            throw new Error(`Invalid day: ${dayStr}`);
          }

          const scheduleData: CreateBatchScheduleRequest = {
            batch_id: values.batchId,
            day_of_week: dayOfWeek,
            start_time: values.startTime,
            end_time: values.endTime,
            webinar_link: linkForDay(dayStr),
            webinar_link_mode: values.webinarLinkMode,
            trial_webinar_link: values.trialWebinarLink?.trim() || '',
            trial_webinar_link_mode: values.trialWebinarLinkMode,
          };

          return createBatchSchedule(scheduleData);
        });

        try {
          const results = await Promise.all(createPromises);
          const successCount = results.filter(result => result !== null).length;
          
          if (successCount > 0) {
            toast.success(`Successfully created ${successCount} schedule${successCount > 1 ? 's' : ''}`);
            setOpenModal(null);
            fetchSchedules();
          } else {
            toast.error("Failed to create any schedules");
          }
        } catch (error) {
          toast.error("Error creating schedules");
          console.error(error);
        }
      } else if (openModal === "edit" && selectedSchedule) {
        // For editing, we only work with the first selected day (should be only one)
        const dayOfWeek = parseInt(values.daysOfWeek[0]);
        if (isNaN(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
          toast.error("Please select a valid day of the week");
          return;
        }

        if (!values.startTime || !values.endTime) {
          toast.error("All fields are required");
          return;
        }

        const selectedBatch = getBatchById(values.batchId);
        const isWebinarBatch = selectedBatch?.course_id?.types === "webinar";
        if (isWebinarBatch && !values.webinarLink?.trim()) {
          toast.error("Webinar link is required for webinar course schedules");
          return;
        }

        const link = values.webinarLink?.trim() || undefined;
        const scheduleData: UpdateBatchScheduleRequest = {
          day_of_week: dayOfWeek,
          start_time: values.startTime,
          end_time: values.endTime,
          webinar_link: link,
          webinar_link_mode: values.webinarLinkMode,
          trial_webinar_link: values.trialWebinarLink?.trim() || '',
          trial_webinar_link_mode: values.trialWebinarLinkMode,
        };

        const scheduleId = selectedSchedule.id || selectedSchedule._id;
        if (!scheduleId) {
          toast.error("Cannot update schedule: Missing schedule ID");
          return;
        }

        // No extra days ticked → original single-update path, unchanged.
        if (applyToScheduleIds.length === 0) {
          const result = await updateBatchSchedule(scheduleId, scheduleData);
          if (result) {
            toast.success("Schedule updated successfully");
            setOpenModal(null);
            fetchSchedules();
          }
        } else {
          // Update this schedule fully, then copy just the link to the ticked days
          // (each keeps its own day/time). One summary toast for all.
          const nameForId = (id: string) => {
            const s = schedules.find((sc) => (sc.id || sc._id) === id);
            return s ? getDayName(s.day_of_week) : id;
          };

          const primary = await BatchService.updateBatchSchedule(scheduleId, scheduleData);
          const applied = await Promise.all(
            applyToScheduleIds.map(async (id) => ({
              id,
              res: await BatchService.updateBatchSchedule(id, {
                webinar_link: link,
                webinar_link_mode: values.webinarLinkMode,
                trial_webinar_link: values.trialWebinarLink?.trim() || '',
                trial_webinar_link_mode: values.trialWebinarLinkMode,
              }),
            }))
          );

          const failures = [
            ...(primary.success ? [] : [`${nameForId(scheduleId)} (${primary.message})`]),
            ...applied.filter((a) => !a.res.success).map((a) => `${nameForId(a.id)} (${a.res.message})`),
          ];
          const successCount = (primary.success ? 1 : 0) + applied.filter((a) => a.res.success).length;

          if (failures.length === 0) {
            toast.success(`Updated ${successCount} schedule${successCount === 1 ? '' : 's'}`);
          } else if (successCount === 0) {
            toast.error(`Could not update: ${failures.join('; ')}`);
          } else {
            toast.warning(`Updated ${successCount}, ${failures.length} failed: ${failures.join('; ')}`);
          }

          if (successCount > 0) {
            setOpenModal(null);
            fetchSchedules();
          }
        }
      }
    } catch (error) {
      toast.error(openModal === "create" ? "Error creating schedule" : "Error updating schedule");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteSchedule = async () => {
    if (!selectedSchedule) return;

    // Check if schedule has an ID (use _id for MongoDB ObjectId)
    const scheduleId = selectedSchedule.id || selectedSchedule._id;
    if (!scheduleId) {
      toast.error("Cannot delete schedule: Missing schedule ID");
      console.error("Schedule missing ID:", selectedSchedule);
      return;
    }

    try {
      setIsLoading(true);
      const success = await deleteBatchSchedule(scheduleId);
      
      if (success) {
        toast.success("Schedule deleted successfully");
        setOpenModal(null);
        fetchSchedules();
      }
    } catch (error) {
      toast.error("Error deleting schedule");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes} ${ampm}`;
  };

  const getDayName = (dayOfWeek: number) => {
    return DAYS_OF_WEEK.find(day => day.value === dayOfWeek.toString())?.label || "Unknown";
  };

  const getBatchInfo = (batchId: string) => {
    const batch = getBatchById(batchId);
    if (!batch) return { batchTitle: "Unknown Batch", courseName: "Unknown Course", courseType: undefined, scheduleInfo: "No schedule" };
    
    // Format schedule information
    let scheduleInfo = "No schedule";
    if (batch.schedule && Array.isArray(batch.schedule) && batch.schedule.length > 0) {
      scheduleInfo = batch.schedule.map(s => {
        const dayName = getDayName(s.day_of_week);
        return `${dayName} ${formatTime(s.start_time)}-${formatTime(s.end_time)}`;
      }).join(', ');
    }
    
    return {
      batchTitle: batch.title,
      courseName: batch.course_id?.title || "Unknown Course",
      courseType: batch.course_id?.types,
      scheduleInfo
    };
  };

  const getBatchById = (batchId: string) => {
    const batch = batches.find(b => b._id === batchId || b.id === batchId);
    return batch;
  };

  // Check if a schedule already exists for the given batch and day
  const scheduleExists = (batchId: string, dayOfWeek: number) => {
    return schedules.some(schedule => 
      (schedule.batch_id === batchId || schedule.batch_id === batchId) && 
      schedule.day_of_week === dayOfWeek
    );
  };

  // Helper function to convert time to minutes for comparison
  const timeToMinutes = (time: string): number => {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  };

  // Filter schedules based on search term and day
  const filteredSchedules = (Array.isArray(schedules) ? schedules : []).filter(schedule => {
    const { batchTitle, courseName } = getBatchInfo(schedule.batch_id);
    const searchLower = searchTerm.toLowerCase();
    
    // Search filter
    const matchesSearch = (
      batchTitle.toLowerCase().includes(searchLower) ||
      courseName.toLowerCase().includes(searchLower) ||
      getDayName(schedule.day_of_week).toLowerCase().includes(searchLower) ||
      (schedule.emailforTheMeeting?.toLowerCase().includes(searchLower) ?? false) ||
      (schedule.webinar_link?.toLowerCase().includes(searchLower) ?? false)
    );
    
    // Day filter
    const matchesDay = selectedDay === "all" || schedule.day_of_week.toString() === selectedDay;
    
    return matchesSearch && matchesDay;
  });

  // Helper function to get creation date for sorting
  const getCreationDate = (schedule: BatchSchedule): Date => {
    // Handle both createdAt (Mongoose default) and created_at (API response format)
    const dateStr = (schedule as any).createdAt || (schedule as any).created_at;
    if (dateStr) {
      return new Date(dateStr);
    }
    // Fallback to a very old date if no creation date is available
    return new Date(0);
  };

  // Sort schedules by time if sort order is selected, otherwise by creation date
  const sortedSchedules = [...filteredSchedules].sort((a, b) => {
    if (timeSortOrder === "none") {
      // Default: sort by creation date descending (newest first)
      const dateA = getCreationDate(a);
      const dateB = getCreationDate(b);
      return dateB.getTime() - dateA.getTime(); // Descending order
    } else if (timeSortOrder === "asc") {
      // Sort by start time ascending
      const timeA = timeToMinutes(a.start_time);
      const timeB = timeToMinutes(b.start_time);
      if (timeA !== timeB) {
        return timeA - timeB;
      }
      // If times are equal, sort by creation date descending
      const dateA = getCreationDate(a);
      const dateB = getCreationDate(b);
      return dateB.getTime() - dateA.getTime();
    } else {
      // Sort by start time descending
      const timeA = timeToMinutes(a.start_time);
      const timeB = timeToMinutes(b.start_time);
      if (timeA !== timeB) {
        return timeB - timeA;
      }
      // If times are equal, sort by creation date descending
      const dateA = getCreationDate(a);
      const dateB = getCreationDate(b);
      return dateB.getTime() - dateA.getTime();
    }
  });

  // Clear all filters
  const clearFilters = () => {
    setSearchTerm("");
    setSelectedDay("all");
    setTimeSortOrder("none");
  };

  // Check if any filters are active
  const hasActiveFilters = searchTerm !== "" || selectedDay !== "all" || timeSortOrder !== "none";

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
  } = usePagination({ data: sortedSchedules, itemsPerPage: 10 });

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="p-4 md:p-6 w-full max-w-7xl mx-auto">
        <Card>
          <CardHeader>
            <div className="flex justify-between items-center">
              <div>
                <CardTitle>All Schedules</CardTitle>
                <CardDescription>Manage all batch schedules across courses</CardDescription>
              </div>
              <Button onClick={handleCreateSchedule} size="sm">
                <Plus className="mr-2 h-4 w-4" />
                Add Schedule
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {/* Search and Filters */}
            <div className="mb-6 space-y-4">
              {/* Search Bar */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                <Input
                  placeholder="Search by batch name, course name, day, or email..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>

              {/* Filters */}
              <div className="flex flex-wrap gap-4 items-end">
                {/* Day Filter */}
                <div className="flex-1 min-w-[150px]">
                  <label className="text-sm font-medium mb-2 block">Filter by Day</label>
                  <Select value={selectedDay} onValueChange={setSelectedDay}>
                    <SelectTrigger>
                      <SelectValue placeholder="All Days" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Days</SelectItem>
                      {DAYS_OF_WEEK.map((day) => (
                        <SelectItem key={day.value} value={day.value}>
                          {day.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Time Sort */}
                <div className="flex-1 min-w-[180px]">
                  <label className="text-sm font-medium mb-2 block">Sort by Time</label>
                  <Select value={timeSortOrder} onValueChange={(value: "none" | "asc" | "desc") => setTimeSortOrder(value)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Default" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">
                        <div className="flex items-center gap-2">
                          <ArrowUpDown className="h-4 w-4" />
                          <span>Default (Newest First)</span>
                        </div>
                      </SelectItem>
                      <SelectItem value="asc">
                        <div className="flex items-center gap-2">
                          <ArrowUp className="h-4 w-4" />
                          <span>Time: Earliest First</span>
                        </div>
                      </SelectItem>
                      <SelectItem value="desc">
                        <div className="flex items-center gap-2">
                          <ArrowDown className="h-4 w-4" />
                          <span>Time: Latest First</span>
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Clear Filters Button */}
                {hasActiveFilters && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearFilters}
                    className="mb-0"
                  >
                    <X className="mr-2 h-4 w-4" />
                    Clear Filters
                  </Button>
                )}
              </div>

              {/* Active Filters Badge */}
              {hasActiveFilters && (
                <div className="flex flex-wrap gap-2 items-center text-sm">
                  <Filter className="h-4 w-4 text-muted-foreground" />
                  <span className="text-muted-foreground">Active filters:</span>
                  {selectedDay !== "all" && (
                    <Badge variant="secondary">
                      Day: {getDayName(parseInt(selectedDay))}
                    </Badge>
                  )}
                  {timeSortOrder !== "none" && (
                    <Badge variant="secondary">
                      Sort: {timeSortOrder === "asc" ? "Earliest First" : "Latest First"}
                    </Badge>
                  )}
                  {searchTerm && (
                    <Badge variant="secondary">
                      Search: {searchTerm}
                    </Badge>
                  )}
                </div>
              )}
            </div>

            {sortedSchedules.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Calendar className="mx-auto h-12 w-12 mb-4 opacity-50" />
                <p>{searchTerm ? "No schedules found matching your search" : "No schedules defined yet"}</p>
                <p className="text-sm mt-2">
                  {searchTerm ? "Try adjusting your search terms" : "Click 'Add Schedule' to create your first schedule"}
                </p>
              </div>
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Course</TableHead>
                      <TableHead>Batch</TableHead>
                      <TableHead>Day</TableHead>
                      <TableHead>Start Time</TableHead>
                      <TableHead>End Time</TableHead>
                      <TableHead>Meeting Link</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedSchedules.map((schedule, index) => {
                      const { batchTitle, courseName, courseType } = getBatchInfo(schedule.batch_id);

                      // Create a unique key using multiple properties to ensure uniqueness
                      const uniqueKey = schedule.id || schedule._id || `${schedule.batch_id}-${schedule.day_of_week}-${schedule.start_time}-${schedule.end_time}-${index}`;

                      return (
                        <TableRow key={uniqueKey}>
                          <TableCell className="font-medium">{courseName}</TableCell>
                          <TableCell>{batchTitle}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Calendar className="h-3 w-3 text-muted-foreground" />
                              <span className="font-medium">{getDayName(schedule.day_of_week)}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Clock className="h-3 w-3 text-muted-foreground" />
                              {formatTime(schedule.start_time)}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Clock className="h-3 w-3 text-muted-foreground" />
                              {formatTime(schedule.end_time)}
                            </div>
                          </TableCell>
                          <TableCell>
                            {courseType === "webinar" && schedule.webinar_link ? (
                              <div className="flex flex-col gap-1">
                                <div className="flex items-center gap-2">
                                  <LinkIcon className="h-3 w-3 text-muted-foreground" />
                                  <span className="max-w-[220px] truncate text-sm font-mono" title={schedule.webinar_link}>
                                    {schedule.webinar_link}
                                  </span>
                                </div>
                                {schedule.webinar_link_mode === "multiple" && (
                                  <Badge variant="secondary" className="w-fit text-xs font-normal">
                                    Multiple links page
                                  </Badge>
                                )}
                              </div>
                            ) : schedule.emailforTheMeeting ? (
                              <div className="flex items-center gap-2">
                                <Mail className="h-3 w-3 text-muted-foreground" />
                                <span className="text-sm font-mono">{schedule.emailforTheMeeting}</span>
                              </div>
                            ) : (
                              <span className="text-sm text-muted-foreground">Not assigned</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => handleEditSchedule(schedule)}>
                                  <Pencil className="mr-2 h-4 w-4" />
                                  Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => handleDeleteConfirm(schedule)}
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
                    })}
                  </TableBody>
                </Table>
                {sortedSchedules.length > 0 && (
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
              </>
            )}
          </CardContent>
        </Card>

        {/* Create/Edit Schedule Dialog */}
        <Dialog open={openModal === "create" || openModal === "edit"} onOpenChange={(open) => !open && setOpenModal(null)}>
          <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{openModal === "create" ? "Add Schedule" : "Edit Schedule"}</DialogTitle>
              <DialogDescription>
                {openModal === "create" ? "Add class schedules for a batch. You can select multiple days with the same time slot." : "Update the class schedule"}
              </DialogDescription>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="batchId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Batch</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value} disabled={openModal === "edit"}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select a batch" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {batches.length === 0 ? (
                            <SelectItem value="no-batches" disabled>
                              No batches available
                            </SelectItem>
                          ) : (
                            batches.map((batch) => (
                              <SelectItem key={batch._id || batch.id} value={batch._id || batch.id}>
                                <div className="flex flex-col">
                                  <span className="font-medium">{batch.title}</span>
                                  <span className="text-sm text-muted-foreground">
                                    {batch.course_id?.title || "Unknown Course"}
                                  </span>
                                </div>
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="daysOfWeek"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Days of Week</FormLabel>
                      <div className="grid grid-cols-2 gap-3">
                        {DAYS_OF_WEEK.map((day) => {
                          const dayOfWeek = parseInt(day.value);
                          const hasExistingSchedule = openModal === "create" && form.watch("batchId") && scheduleExists(form.watch("batchId"), dayOfWeek);
                          
                          return (
                            <div key={day.value} className="flex items-center space-x-2">
                              <Checkbox
                                id={`day-${day.value}`}
                                checked={field.value?.includes(day.value)}
                                disabled={hasExistingSchedule}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    field.onChange([...(field.value || []), day.value]);
                                  } else {
                                    field.onChange(field.value?.filter((value: string) => value !== day.value) || []);
                                  }
                                }}
                              />
                              <label
                                htmlFor={`day-${day.value}`}
                                className={`text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 ${
                                  hasExistingSchedule ? 'text-muted-foreground' : ''
                                }`}
                              >
                                {day.label}
                                {hasExistingSchedule && (
                                  <span className="ml-1 text-xs text-muted-foreground">(already scheduled)</span>
                                )}
                              </label>
                            </div>
                          );
                        })}
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Webinar link(s) — only for webinar batches; live/video use Zoom. */}
                {(() => {
                  const watchedBatchId = form.watch("batchId");
                  const isWebinarSelected = getBatchById(watchedBatchId)?.course_id?.types === "webinar";
                  if (!isWebinarSelected) return null;

                  const isMultiLink = form.watch("webinarLinkMode") === "multiple";
                  const linkLabel = isMultiLink ? "Webinar Page Link" : "Webinar Link";
                  const linkHelp = isMultiLink
                    ? "Link to the page that lists this slot's webinars."
                    : "Direct registration link for the webinar.";

                  const modeField = (
                    <FormField
                      control={form.control}
                      name="webinarLinkMode"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Link Type</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="single">Single link — one webinar</SelectItem>
                              <SelectItem value="multiple">Multiple links — a page listing several webinars</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormDescription>
                            Decides which WhatsApp reminder template the "Join Now" button uses.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  );

                  if (openModal === "create") {
                    const selectedDayValues = (form.watch("daysOfWeek") || []) as string[];
                    return (
                      <div className="space-y-3">
                        {modeField}
                        <div className="flex items-center justify-between rounded-md border p-3">
                          <Label htmlFor="same-link" className="cursor-pointer">Use the same link for all days</Label>
                          <Switch id="same-link" checked={sameLinkForAllDays} onCheckedChange={setSameLinkForAllDays} />
                        </div>

                        {sameLinkForAllDays ? (
                          <FormField
                            control={form.control}
                            name="webinarLink"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>{linkLabel}</FormLabel>
                                <FormControl>
                                  <Input type="url" placeholder="https://..." {...field} />
                                </FormControl>
                                <FormDescription>{linkHelp} Applied to every selected day.</FormDescription>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        ) : (
                          <div className="space-y-2">
                            <FormLabel>{linkLabel} per Day</FormLabel>
                            {selectedDayValues.length === 0 ? (
                              <p className="text-sm text-muted-foreground">Select one or more days above to set a link for each.</p>
                            ) : (
                              [...selectedDayValues]
                                .sort((a, b) => parseInt(a) - parseInt(b))
                                .map((dayVal) => (
                                  <div key={dayVal} className="space-y-1">
                                    <Label className="text-xs text-muted-foreground">{getDayName(parseInt(dayVal))}</Label>
                                    <Input
                                      type="url"
                                      placeholder="https://..."
                                      value={perDayLinks[dayVal] || ""}
                                      onChange={(e) => setPerDayLinks((prev) => ({ ...prev, [dayVal]: e.target.value }))}
                                    />
                                  </div>
                                ))
                            )}
                          </div>
                        )}

                        <FormField
                          control={form.control}
                          name="trialWebinarLink"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>₹99 Trial Link</FormLabel>
                              <FormControl>
                                <Input type="url" placeholder="https://..." {...field} />
                              </FormControl>
                              <FormDescription>
                                Optional. Paid first-week students receive this instead of the normal webinar link.
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="trialWebinarLinkMode"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>₹99 Trial Link Type</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl>
                                  <SelectTrigger>
                                    <SelectValue />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="single">Single link — one webinar</SelectItem>
                                  <SelectItem value="multiple">Multiple links — a page listing several webinars</SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    );
                  }

                  // Edit mode: single link field + Option A "apply to other days".
                  const currentId = selectedSchedule ? (selectedSchedule.id || selectedSchedule._id) : undefined;
                  const otherBatchSchedules = schedules.filter(
                    (s) => s.batch_id === selectedSchedule?.batch_id && (s.id || s._id) !== currentId
                  );
                  const linkPresent = (form.watch("webinarLink")?.trim() || "") !== "";

                  return (
                    <>
                      {modeField}

                      <FormField
                        control={form.control}
                        name="webinarLink"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>{linkLabel}</FormLabel>
                            <FormControl>
                              <Input type="url" placeholder="https://..." {...field} />
                            </FormControl>
                            <FormDescription>{linkHelp} Required for webinar course schedules.</FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="trialWebinarLink"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>₹99 Trial Link</FormLabel>
                            <FormControl>
                              <Input type="url" placeholder="https://..." {...field} />
                            </FormControl>
                            <FormDescription>
                              Optional. Paid first-week students receive this instead of the normal webinar link.
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="trialWebinarLinkMode"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>₹99 Trial Link Type</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="single">Single link — one webinar</SelectItem>
                                <SelectItem value="multiple">Multiple links — a page listing several webinars</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {linkPresent && otherBatchSchedules.length > 0 && (
                        <div className="space-y-2 rounded-md border p-3">
                          <FormLabel>Also apply this link to</FormLabel>
                          <p className="text-xs text-muted-foreground">
                            Copies the link above to the selected days. Each of those days keeps its own time.
                          </p>
                          <div className="flex flex-col gap-2 pt-1">
                            {[...otherBatchSchedules]
                              .sort((a, b) => a.day_of_week - b.day_of_week)
                              .map((s) => {
                                const sid = (s.id || s._id) as string;
                                return (
                                  <label key={sid} className="flex items-center gap-2 text-sm cursor-pointer">
                                    <Checkbox
                                      checked={applyToScheduleIds.includes(sid)}
                                      onCheckedChange={() => toggleApplyTo(sid)}
                                    />
                                    <span>
                                      {getDayName(s.day_of_week)}{" "}
                                      <span className="text-muted-foreground">
                                        ({formatTime(s.start_time)}–{formatTime(s.end_time)})
                                      </span>
                                    </span>
                                  </label>
                                );
                              })}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}

                <div className="grid grid-cols-2 gap-4">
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

                <DialogFooter>
                  <Button variant="outline" type="button" onClick={() => setOpenModal(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isLoading || loading}>
                    {isLoading ? "Saving..." : openModal === "create" ? "Create Schedules" : "Update"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>

        {/* Delete Confirmation Dialog */}
        <Dialog open={openModal === "delete"} onOpenChange={(open) => !open && setOpenModal(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete Schedule</DialogTitle>
              <DialogDescription>
                Are you sure you want to delete this schedule? This action cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              {selectedSchedule && (
                <div className="bg-muted p-4 rounded-md">
                  <div className="space-y-2">
                    <p className="font-medium">
                      {getBatchInfo(selectedSchedule.batch_id).courseName} - {getBatchInfo(selectedSchedule.batch_id).batchTitle}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {getDayName(selectedSchedule.day_of_week)} - {formatTime(selectedSchedule.start_time)} to {formatTime(selectedSchedule.end_time)}
                    </p>
                    {selectedSchedule.emailforTheMeeting && (
                      <p className="text-sm text-muted-foreground">
                        <Mail className="inline h-3 w-3 mr-1" />
                        Email: {selectedSchedule.emailforTheMeeting}
                      </p>
                    )}
                    {selectedSchedule.webinar_link && (
                      <p className="text-sm text-muted-foreground break-all">
                        <LinkIcon className="inline h-3 w-3 mr-1" />
                        {selectedSchedule.webinar_link_mode === "multiple" ? "Webinar page" : "Webinar"}:{" "}
                        {selectedSchedule.webinar_link}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpenModal(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleDeleteSchedule}
                disabled={isLoading || loading}
              >
                {isLoading ? "Deleting..." : "Delete"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};

export default Schedules;
