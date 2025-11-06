import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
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
import { Switch } from "@/components/ui/switch";
import { 
  Calendar, 
  Search, 
  Plus, 
  Users, 
  Video, 
  ExternalLink, 
  Clock,
  Pencil, 
  Trash2,
  X,
  UserCheck
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CalendarIcon } from "lucide-react";
import { format } from "date-fns";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useTrainers } from "@/hooks/useTrainers";
import { useBatchOperations } from "@/hooks/useBatchOperations";
import { CreateBatchRequest, UpdateBatchRequest } from "@/services/BatchService";
import { useAppSelector, useAppDispatch } from "@/store/hooks";
import { fetchAllCourses } from "@/store/slices/coursesSlice";
import { BatchStudentManager } from "@/components/admin/BatchStudentManager";

interface Course {
  id: string;
  title: string;
}

interface Batch {
  _id?: string; // MongoDB ObjectId
  id: string;
  title: string;
  courseName: string;
  courseId: string;
  startDate: string;
  endDate: string;
  schedule: string;
  scheduleData?: Array<{
    day_of_week: number;
    start_time: string;
    end_time: string;
  }>;
  enrolledStudents: number;
  maxStudents: number;
  trainerId: string | null;
  trainerName: string | null;
}

// Form schema for batch creation and editing
const batchFormSchema = z.object({
  title: z.string().min(1, "Title is required"),
  courseId: z.string().min(1, "Course is required"),
  maxStudents: z.number().min(1, "Must have at least 1 student"),
  startDate: z.date(),
  endDate: z.date(),
  trainerId: z.string().optional(),
});

type BatchFormValues = z.infer<typeof batchFormSchema>;

const Batches = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [openModal, setOpenModal] = useState<"create" | "edit" | "delete" | "view" | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<Batch | null>(null);
  const [schedulePopupOpen, setSchedulePopupOpen] = useState(false);
  const [selectedBatchForSchedule, setSelectedBatchForSchedule] = useState<Batch | null>(null);

  // Helper function for time formatting
  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes}${ampm}`;
  };
  const { trainers, loading: trainersLoading, error: trainersError } = useTrainers();
  
  // Redux hooks
  const dispatch = useAppDispatch();
  const { courses: reduxCourses, loading: coursesLoading, error: coursesError } = useAppSelector((state) => state.courses);
  
  // Get batch operations
  const { 
    loading: batchLoading,
    createBatch,
    updateBatch,
    deleteBatch,
    getAllBatches
  } = useBatchOperations();

  // Define form
  const form = useForm<BatchFormValues>({
    resolver: zodResolver(batchFormSchema),
    defaultValues: {
      title: "",
      courseId: "",
      maxStudents: 30,
      startDate: new Date(),
      endDate: new Date(new Date().setMonth(new Date().getMonth() + 3)),
      trainerId: "none",
    },
  });

  // Load data on component mount
  useEffect(() => {
    fetchBatches();
    
    // Try to get courses from Redux store first
    if (reduxCourses.length === 0 && !coursesLoading) {
      console.log("No courses in Redux store, fetching from API...");
      dispatch(fetchAllCourses());
    } else if (reduxCourses.length > 0) {
      console.log("Using courses from Redux store:", reduxCourses);
    }
  }, [reduxCourses.length, coursesLoading, dispatch]);

  // Handle courses error
  useEffect(() => {
    if (coursesError) {
      console.error("Error fetching courses from Redux:", coursesError);
      toast.error("Failed to load courses. Please refresh the page.");
    }
  }, [coursesError]);

  // Add debugging for trainers
  useEffect(() => {
    console.log("Batches - Trainers state:", { trainers, trainersLoading, trainersError });
  }, [trainers, trainersLoading, trainersError]);

  // Fetch batches
  const fetchBatches = async () => {
    try {
      setLoading(true);
      
      // Get batches from API
      const apiBatches = await getAllBatches();
      
      if (apiBatches.length === 0) {
        setBatches([]);
        return;
      }

      // Format batches without Supabase enrollment calls
      const formattedBatches = apiBatches.map((batch, index) => {
        // Debug logging for problematic batches
        if (!batch.trainer_id) {
          console.warn(`Batch ${index + 1} (${batch.title}) has null trainer_id:`, batch);
        }
        
        // Use students array length or default to 0
        const enrolledStudents = batch.students?.length || 0;

        // Format schedule data from populated schedule array
        let schedule = "No schedule defined";
        let scheduleData = batch.schedule;
        if (batch.schedule && Array.isArray(batch.schedule) && batch.schedule.length > 0) {
          const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
          schedule = batch.schedule.map(s => {
            const dayName = days[s.day_of_week] || "Unknown";
            const startTime = formatTime(s.start_time);
            const endTime = formatTime(s.end_time);
            return `${dayName} ${startTime}-${endTime}`;
          }).join(', ');
        }
        
        // Get course name from populated data
        const courseName = batch.course_id && typeof batch.course_id === 'object' 
          ? batch.course_id.title 
          : "Unknown Course";
          
        // Debug logging for problematic course_id
        if (!batch.course_id) {
          console.warn(`Batch ${index + 1} (${batch.title}) has null course_id:`, batch);
        }
          
        // Get trainer name from populated data
        const trainerName = batch.trainer_id && typeof batch.trainer_id === 'object'
          ? `${batch.trainer_id.first_name} ${batch.trainer_id.last_name}`
          : null;
        
        return {
          _id: batch._id, // Keep the MongoDB ObjectId
          id: batch._id || batch.id, // Use _id as the primary id
          title: batch.title,
          courseName,
          courseId: batch.course_id && typeof batch.course_id === 'object' ? batch.course_id._id : batch.course_id,
          startDate: batch.start_date,
          endDate: batch.end_date,
          schedule,
          scheduleData,
          enrolledStudents,
          maxStudents: batch.max_students,
          trainerId: batch.trainer_id && typeof batch.trainer_id === 'object' ? batch.trainer_id._id : batch.trainer_id,
          trainerName
        };
      });

      setBatches(formattedBatches);
    } catch (error) {
      toast.error("Error loading batches");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  // Format time from 24 hour to 12 hour
  const format12Hour = (time: string) => {
    if (!time) return "";
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours, 10);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes} ${ampm}`;
  };

  // Transform Redux courses to the format expected by the dropdown
  const courses = reduxCourses.map(course => ({
    id: course._id,
    title: course.title
  }));

  // Filter batches based on search term
  const filteredBatches = batches.filter(batch => 
    batch.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    batch.courseName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (batch.trainerName && batch.trainerName.toLowerCase().includes(searchTerm.toLowerCase())) ||
    searchTerm === ""
  );

  // Pagination
  const {
    currentPage,
    totalPages,
    paginatedData: paginatedBatches,
    goToPage,
    canGoNext,
    canGoPrevious,
    startIndex,
    endIndex,
    totalItems,
  } = usePagination({ data: filteredBatches, itemsPerPage: 10 });

  // Format date
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    }).format(date);
  };

  // Calculate status based on dates
  const getBatchStatus = (startDate: string, endDate: string) => {
    const now = new Date();
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    if (now < start) return "upcoming";
    if (now > end) return "completed";
    return "ongoing";
  };

  // Open batch create modal
  const handleCreateBatch = () => {
    console.log("Batches - Opening create modal");
    form.reset({
      title: "",
      courseId: "",
      maxStudents: 30,
      startDate: new Date(),
      endDate: new Date(new Date().setMonth(new Date().getMonth() + 3)),
      trainerId: "none",
    });
    setOpenModal("create");
  };

  // Open batch edit modal
  const handleEditBatch = (batch: Batch) => {
    setSelectedBatch(batch);
    form.reset({
      title: batch.title,
      courseId: batch.courseId,
      maxStudents: batch.maxStudents,
      startDate: new Date(batch.startDate),
      endDate: new Date(batch.endDate),
      trainerId: batch.trainerId || "none"
    });
    setOpenModal("edit");
  };

  // Open batch view modal for adding students
  const handleViewBatch = (batch: Batch) => {
    setSelectedBatch(batch);
    setOpenModal("view");
  };

  // Confirm batch deletion
  const handleDeleteConfirm = (batch: Batch) => {
    setSelectedBatch(batch);
    setOpenModal("delete");
  };

  // Open schedule popup
  const handleViewSchedule = (batch: Batch) => {
    setSelectedBatchForSchedule(batch);
    setSchedulePopupOpen(true);
  };

  // Delete batch
  const handleDeleteBatch = async () => {
    if (!selectedBatch) return;
    
    try {
      setLoading(true);
      
      // Use _id if available, otherwise fall back to id
      const batchId = selectedBatch?._id || selectedBatch?.id || '';
      const success = await deleteBatch(batchId);
      
      if (success) {
        setOpenModal(null);
        fetchBatches();
      }
    } catch (error) {
      console.error("Error deleting batch:", error);
    } finally {
      setLoading(false);
    }
  };


  // Form submission for creating batch
  const onSubmitBatch = async (values: BatchFormValues) => {
    try {
      setLoading(true);

      // Format for API - Use local date to avoid timezone issues
      const formatDateForAPI = (date: Date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };

      const batchData = {
        title: values.title,
        course_id: values.courseId,
        max_students: values.maxStudents,
        start_date: formatDateForAPI(values.startDate),
        end_date: formatDateForAPI(values.endDate),
        trainer_id: values.trainerId === "none" || values.trainerId === "no-trainer" ? undefined : values.trainerId,
        description: `Batch for ${values.title}`, // Basic description
      };

      console.log("Creating/updating batch with data:", batchData);

      // Determine if creating or updating
      let result;
      let newBatchId = null;
      
      if (openModal === "create") {
        result = await createBatch(batchData as CreateBatchRequest);
        if (result) {
          newBatchId = result.id || result._id;
        }
      } else if (openModal === "edit" && selectedBatch) {
        // Use _id if available, otherwise fall back to id
        const batchId = selectedBatch?._id || selectedBatch?.id || '';
        console.log("Updating batch with ID:", batchId);
        result = await updateBatch(batchId, batchData as UpdateBatchRequest);
        if (result) {
          newBatchId = result.id || result._id;
        }
      }

      if (!result) {
        return;
      }


      // Success
      toast.success(openModal === "create" ? "Batch created successfully" : "Batch updated successfully");
      setOpenModal(null);
      fetchBatches();
    } catch (error) {
      toast.error(openModal === "create" ? "Error creating batch" : "Error updating batch");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Batches</h1>
          <p className="text-sm text-gray-500">
            Create and manage course batches with trainer assignments
          </p>
        </div>
        <Button className="flex items-center gap-2" onClick={handleCreateBatch}>
          <Plus className="h-4 w-4" />
          <span>Create Batch</span>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Batch Management</CardTitle>
          <CardDescription>
            View and manage your course batches with trainer assignments
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative w-full md:w-72 mb-6">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <Input 
              placeholder="Search batches, courses, trainers..." 
              className="pl-9" 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Batch</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Trainer</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Schedule</TableHead>
                <TableHead>Enrollments</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8">
                    Loading batches...
                  </TableCell>
                </TableRow>
              ) : paginatedBatches.length > 0 ? (
                paginatedBatches.map((batch, index) => {
                  const status = getBatchStatus(batch.startDate, batch.endDate);
                  
                  return (
                    <TableRow key={batch._id || batch.id || `batch-${index}`}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-gray-500" />
                          {batch.title}
                        </div>
                      </TableCell>
                      <TableCell>{batch.courseName}</TableCell>
                      <TableCell>
                        {batch.trainerName ? (
                          <div className="flex items-center gap-1">
                            <UserCheck className="h-3 w-3 text-green-500" />
                            {batch.trainerName}
                          </div>
                        ) : (
                          <span className="text-gray-400">Not assigned</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          <div className="text-xs text-gray-500">
                            Start: {formatDate(batch.startDate)}
                          </div>
                          <div className="text-xs text-gray-500">
                            End: {formatDate(batch.endDate)}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleViewSchedule(batch)}
                          className="h-8 px-3 text-xs"
                        >
                          <Clock className="h-3 w-3 mr-1" />
                          View Schedule
                        </Button>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Users className="h-3 w-3 text-gray-500" />
                          <span>
                            {batch.enrolledStudents}/{batch.maxStudents}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            status === "ongoing"
                              ? "default"
                              : status === "upcoming"
                              ? "secondary"
                              : "outline"
                          }
                        >
                          {status === "ongoing"
                            ? "Ongoing"
                            : status === "upcoming"
                            ? "Upcoming"
                            : "Completed"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end space-x-2">
                          <Button 
                            variant="outline" 
                            size="sm"
                            onClick={() => handleViewBatch(batch)}
                            className="h-8 px-3 text-xs"
                          >
                            <Users className="h-3 w-3 mr-1" />
                            Add Student
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={() => handleEditBatch(batch)}
                          >
                            <Pencil className="h-4 w-4" />
                            <span className="sr-only">Edit</span>
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm"
                            className="text-red-500 hover:text-red-600 hover:bg-red-50"
                            onClick={() => handleDeleteConfirm(batch)}
                          >
                            <Trash2 className="h-4 w-4" />
                            <span className="sr-only">Delete</span>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-gray-500">
                    No batches found. 
                    {searchTerm && (
                      <span> Try adjusting your search.</span>
                    )}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          {filteredBatches.length > 0 && (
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

      {/* Create/Edit Batch Dialog */}
      <Dialog open={openModal === "create" || openModal === "edit"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{openModal === "create" ? "Create New Batch" : "Edit Batch"}</DialogTitle>
            <DialogDescription>
              {openModal === "create" ? "Fill out the form below to create a new batch." : "Update batch information."}
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmitBatch)} className="space-y-6">
              <div className="space-y-4">
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Batch Title</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Web Development Batch 1" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="courseId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Course</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select course" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {courses.length > 0 ? (
                            courses.map(course => (
                              <SelectItem key={course.id} value={course.id}>{course.title}</SelectItem>
                            ))
                          ) : (
                            <SelectItem value="no-courses" disabled>No courses available</SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="trainerId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Assign Trainer</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={trainersLoading}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder={
                              trainersLoading 
                                ? "Loading trainers..." 
                                : trainersError 
                                ? "Error loading trainers" 
                                : "Select trainer (optional)"
                            } />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none">No trainer assigned</SelectItem>
                          {trainers.map(trainer => (
                            <SelectItem key={trainer.id} value={trainer.id}>
                              {trainer.first_name} {trainer.last_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        {trainersError ? (
                          <span className="text-red-500">
                            Error loading trainers: {trainersError}. You can still create the batch without assigning a trainer.
                          </span>
                        ) : (
                          "Assign a trainer to this batch. Only the assigned trainer will see this batch."
                        )}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="startDate"
                    render={({ field }) => (
                      <FormItem className="flex flex-col">
                        <FormLabel>Start Date</FormLabel>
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

                  <FormField
                    control={form.control}
                    name="endDate"
                    render={({ field }) => (
                      <FormItem className="flex flex-col">
                        <FormLabel>End Date</FormLabel>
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
                </div>

                <FormField
                  control={form.control}
                  name="maxStudents"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Maximum Students</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min={1}
                          {...field}
                          onChange={(e) => field.onChange(parseInt(e.target.value) || 1)}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />


              </div>

              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => setOpenModal(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={loading}>
                  {openModal === "create" ? (loading ? "Creating..." : "Create Batch") : (loading ? "Updating..." : "Update Batch")}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Delete Batch Dialog */}
      <Dialog open={openModal === "delete"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Batch</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete "{selectedBatch?.title}"? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenModal(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDeleteBatch} disabled={loading}>
              {loading ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Batch Dialog */}
      <Dialog open={openModal === "view"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Manage Students - {selectedBatch?.title}</DialogTitle>
            <DialogDescription>
              Add and manage students for this batch
            </DialogDescription>
          </DialogHeader>
          {selectedBatch && (
            <Tabs defaultValue="students" className="mt-4">
              <TabsList className="grid grid-cols-2">
                <TabsTrigger value="details">Batch Details</TabsTrigger>
                <TabsTrigger value="students">Students</TabsTrigger>
              </TabsList>
              
              <TabsContent value="details" className="py-4 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Course</h3>
                  <p className="mt-1 text-lg">{selectedBatch.courseName}</p>
                </div>
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Status</h3>
                  <div className="mt-1">
                    <Badge
                      variant={
                        getBatchStatus(selectedBatch.startDate, selectedBatch.endDate) === "ongoing"
                          ? "default"
                          : getBatchStatus(selectedBatch.startDate, selectedBatch.endDate) === "upcoming"
                          ? "secondary"
                          : "outline"
                      }
                    >
                      {getBatchStatus(selectedBatch.startDate, selectedBatch.endDate) === "ongoing"
                        ? "Ongoing"
                        : getBatchStatus(selectedBatch.startDate, selectedBatch.endDate) === "upcoming"
                        ? "Upcoming"
                        : "Completed"}
                    </Badge>
                  </div>
                </div>
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Start Date</h3>
                  <p className="mt-1">{formatDate(selectedBatch.startDate)}</p>
                </div>
                <div>
                  <h3 className="text-sm font-medium text-gray-500">End Date</h3>
                  <p className="mt-1">{formatDate(selectedBatch.endDate)}</p>
                </div>
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Enrollments</h3>
                  <p className="mt-1">{selectedBatch.enrolledStudents} / {selectedBatch.maxStudents}</p>
                </div>
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Schedule</h3>
                  <p className="mt-1">{selectedBatch.schedule}</p>
                </div>
              </div>


              <div className="space-y-2">
                <h3 className="text-sm font-medium text-gray-500">Students</h3>
                <div className="border rounded-md p-4">
                  {selectedBatch.enrolledStudents === 0 ? (
                    <p className="text-center text-gray-500">No students enrolled yet.</p>
                  ) : (
                    <div className="text-center">
                      <p>{selectedBatch.enrolledStudents} students enrolled</p>
                      <Button variant="outline" className="mt-2">View Students</Button>
                    </div>
                  )}
                </div>
              </div>
              </TabsContent>
              
              <TabsContent value="students" className="py-4">
                <BatchStudentManager 
                  batchId={selectedBatch?._id || selectedBatch?.id || ''}
                  batchTitle={selectedBatch.title}
                  maxStudents={selectedBatch.maxStudents}
                  currentStudentCount={selectedBatch.enrolledStudents}
                  courseId={selectedBatch.courseId || 'unknown'}
                />
              </TabsContent>
            </Tabs>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenModal(null)}>Close</Button>
            {selectedBatch && (
              <Button onClick={() => {
                setOpenModal(null);
                handleEditBatch(selectedBatch);
              }}>Edit Batch</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Schedule Popup Dialog */}
      <Dialog open={schedulePopupOpen} onOpenChange={setSchedulePopupOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Schedule Details</DialogTitle>
            <DialogDescription>
              {selectedBatchForSchedule?.title}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            {selectedBatchForSchedule?.scheduleData && selectedBatchForSchedule.scheduleData.length > 0 ? (
              <ul className="space-y-2">
                {selectedBatchForSchedule.scheduleData.map((schedule, index) => {
                  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
                  const dayName = days[schedule.day_of_week] || "Unknown";
                  const startTime = formatTime(schedule.start_time);
                  const endTime = formatTime(schedule.end_time);
                  
                  return (
                    <li key={index} className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-gray-500" />
                      <span className="font-medium">{dayName}:</span>
                      <span>{startTime} - {endTime}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="text-center py-4 text-gray-500">
                <Clock className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>No schedule defined for this batch</p>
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
    </>
  );
};

export default Batches;
