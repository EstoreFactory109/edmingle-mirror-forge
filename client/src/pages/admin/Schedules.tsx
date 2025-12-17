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
import { toast } from "sonner";
import { Clock, Calendar, Pencil, Trash2, Plus, Search, Mail, MoreVertical, Filter, X, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useBatchOperations } from "@/hooks/useBatchOperations";
import { BatchSchedule, CreateBatchScheduleRequest, UpdateBatchScheduleRequest } from "@/services/BatchService";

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
  };
  schedule?: Array<{
    _id: string;
    day_of_week: number;
    start_time: string;
    end_time: string;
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
    });
    setOpenModal("create");
  };

  const handleEditSchedule = (schedule: BatchSchedule) => {
    setSelectedSchedule(schedule);
    form.reset({
      batchId: schedule.batch_id,
      daysOfWeek: [schedule.day_of_week.toString()],
      startTime: schedule.start_time,
      endTime: schedule.end_time,
    });
    setOpenModal("edit");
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

        // Filter out days that already have schedules for this batch
        const newDays = values.daysOfWeek.filter(dayStr => {
          const dayOfWeek = parseInt(dayStr);
          return !scheduleExists(values.batchId, dayOfWeek);
        });

        if (newDays.length === 0) {
          toast.error("All selected days already have schedules for this batch");
          return;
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

        const scheduleData: UpdateBatchScheduleRequest = {
          day_of_week: dayOfWeek,
          start_time: values.startTime,
          end_time: values.endTime,
        };

        const scheduleId = selectedSchedule.id || selectedSchedule._id;
        if (!scheduleId) {
          toast.error("Cannot update schedule: Missing schedule ID");
          return;
        }
        const result = await updateBatchSchedule(scheduleId, scheduleData);
        if (result) {
          toast.success("Schedule updated successfully");
          setOpenModal(null);
          fetchSchedules();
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
    const batch = batches.find(b => b._id === batchId || b.id === batchId);
    if (!batch) return { batchTitle: "Unknown Batch", courseName: "Unknown Course", scheduleInfo: "No schedule" };
    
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
      scheduleInfo
    };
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
      (schedule.emailforTheMeeting?.toLowerCase().includes(searchLower) ?? false)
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
                      <TableHead>Email</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedSchedules.map((schedule, index) => {
                      const { batchTitle, courseName, scheduleInfo } = getBatchInfo(schedule.batch_id);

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
                            {schedule.emailforTheMeeting ? (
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
