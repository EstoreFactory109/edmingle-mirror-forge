import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { CalendarIcon, Calendar as CalendarIcon2, ChevronDown, ChevronRight, Clock, Pencil, Plus, Search, Trash2, Users, X } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTrainers } from "@/hooks/useTrainers";
import { useBatchOperations } from "@/hooks/useBatchOperations";
import { Batch as ApiBatch, CreateBatchRequest, UpdateBatchRequest } from "@/services/BatchService";
import { useAppSelector, useAppDispatch } from "@/store/hooks";
import { fetchAllCourses } from "@/store/slices/coursesSlice";
import { BatchStudentManager } from "@/components/admin/BatchStudentManager";

// Import the type from our hook
import { Batch } from "@/hooks/useBatchesData";

interface BatchesTabProps {
  batches: Batch[];
  courseTitle: string;
  courseId: string;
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

export const BatchesTab = ({ batches, courseTitle, courseId }: BatchesTabProps) => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [openModal, setOpenModal] = useState<"create" | "edit" | "delete" | "view" | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<Batch | null>(null);
  const [batchList, setBatchList] = useState<Batch[]>(batches || []);
  const [activeViewTab, setActiveViewTab] = useState("details");

  // Redux hooks
  const dispatch = useAppDispatch();
  const { courses: reduxCourses, loading: coursesLoading, error: coursesError } = useAppSelector((state) => state.courses);

  // Get trainers list
  const { trainers, loading: trainersLoading } = useTrainers();
  
  // Get batch operations
  const { 
    loading: batchLoading,
    createBatch,
    updateBatch,
    deleteBatch,
    getBatchesByCourseId
  } = useBatchOperations();

  // Helper function for time formatting
  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes}${ampm}`;
  };

  // Define form
  const form = useForm<BatchFormValues>({
    resolver: zodResolver(batchFormSchema),
    defaultValues: {
      title: `${courseTitle} Batch ${batches.length + 1}`,
      courseId: courseId,
      maxStudents: 30,
      startDate: new Date(),
      endDate: new Date(new Date().setMonth(new Date().getMonth() + 3)),
      trainerId: "none",
    },
  });

  
  // Load courses on component mount
  useEffect(() => {
    if (batches && batches.length > 0) {
      setBatchList(batches);
    }
    
    // Try to get courses from Redux store first
    if (reduxCourses.length === 0 && !coursesLoading) {
      console.log("No courses in Redux store, fetching from API...");
      dispatch(fetchAllCourses());
    } else if (reduxCourses.length > 0) {
      console.log("Using courses from Redux store:", reduxCourses);
    }
  }, [batches, reduxCourses.length, coursesLoading, dispatch]);

  // Handle courses error
  useEffect(() => {
    if (coursesError) {
      console.error("Error fetching courses from Redux:", coursesError);
      toast.error("Failed to load courses. Please refresh the page.");
    }
  }, [coursesError]);

  // Transform Redux courses to the format expected by the dropdown
  const courses = reduxCourses.map(course => ({
    id: course._id,
    title: course.title
  }));

  // Filter batches based on search term
  const filteredBatches = batchList.filter(batch => 
    batch.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    batch.courseName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (batch.trainerName && batch.trainerName.toLowerCase().includes(searchTerm.toLowerCase())) ||
    searchTerm === ""
  );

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
    form.reset({
      title: `${courseTitle} Batch ${batchList.length + 1}`,
      courseId: courseId,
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
      trainerId: batch.trainerId || "none",
    });
    setOpenModal("edit");
  };

  // Open batch view modal
  const handleViewBatch = async (batch: Batch) => {
    console.log("DEBUG: handleViewBatch - batch object:", batch);
    console.log("DEBUG: handleViewBatch - batch._id:", batch._id);
    console.log("DEBUG: handleViewBatch - batch.id:", batch.id);
    setSelectedBatch(batch);
    setActiveViewTab("details");
    setOpenModal("view");
  };

  // Confirm batch deletion
  const handleDeleteConfirm = (batch: Batch) => {
    setSelectedBatch(batch);
    setOpenModal("delete");
  };

  // Delete batch
  const handleDeleteBatch = async () => {
    if (!selectedBatch) return;
    
    try {
      setIsLoading(true);
      
      // Use _id if available, otherwise fall back to id
      const batchId = (selectedBatch as any)._id || selectedBatch.id;
      const success = await deleteBatch(batchId);
      
      if (success) {
      setOpenModal(null);
      // Update the local state
      setBatchList(prevBatches => prevBatches.filter(batch => batch.id !== selectedBatch.id));
      }
      
    } catch (error) {
      console.error("Error deleting batch:", error);
    } finally {
      setIsLoading(false);
    }
  };


  // Form submission for creating batch
  const onSubmitBatch = async (values: BatchFormValues) => {
    try {
      setIsLoading(true);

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

      let result;
      if (openModal === "create") {
        result = await createBatch(batchData as CreateBatchRequest);
      } else if (openModal === "edit" && selectedBatch) {
        // Use _id if available, otherwise fall back to id
        const batchId = (selectedBatch as any)._id || selectedBatch.id;
        console.log("Updating batch with ID:", batchId);
        result = await updateBatch(batchId, batchData as UpdateBatchRequest);
      }

      if (result) {
      // Success
      toast.success(openModal === "create" ? "Batch created successfully" : "Batch updated successfully");
      setOpenModal(null);
      
        // Refresh batches using the API
        const apiBatches = await getBatchesByCourseId(courseId);
        
        if (apiBatches && apiBatches.length > 0) {
          // Get enrolled students count for each batch (still from Supabase for now)
          const formattedBatches = await Promise.all(apiBatches.map(async (batch) => {
          // Get enrollment count
          const { data: enrollmentData, error: enrollmentError } = await supabase
            .from('enrollments')
            .select('id', { count: 'exact' })
            .eq('batch_id', batch.id);
            
          const enrolledStudents = enrollmentError ? 0 : (enrollmentData?.length || 0);

          // Format schedule data from populated schedule array
          let schedule = "No schedule defined";
          if (batch.schedule && Array.isArray(batch.schedule) && batch.schedule.length > 0) {
            const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
            schedule = batch.schedule.map(s => {
              const dayName = days[s.day_of_week] || "Unknown";
              const startTime = formatTime(s.start_time);
              const endTime = formatTime(s.end_time);
              return `${dayName} ${startTime}-${endTime}`;
            }).join(', ');
          } else if (typeof batch.schedule === 'string') {
            schedule = batch.schedule;
          }
            
            // Get course name from populated data
            const courseName = batch.course_id && typeof batch.course_id === 'object' 
              ? batch.course_id.title 
              : courseTitle; // Use prop courseTitle as fallback
              
            // Get trainer name from populated data
            let trainerName = null;
            if (batch.trainer_id && typeof batch.trainer_id === 'object') {
              trainerName = `${batch.trainer_id.first_name} ${batch.trainer_id.last_name}`;
          }
          
          return {
              id: batch.id!,
            title: batch.title || "Unnamed Batch",
            name: batch.title || "Unnamed Batch",
              courseName,
              courseId: typeof batch.course_id === 'object' ? batch.course_id._id : batch.course_id,
            startDate: batch.start_date,
            endDate: batch.end_date,
            schedule,
            enrolledStudents,
            maxStudents: batch.max_students,
              hasZoom: false,
              zoomId: null,
              zoomPassword: null,
              zoomJoinUrl: null,
              zoomStartUrl: null,
              trainerId: typeof batch.trainer_id === 'object' ? batch.trainer_id._id : batch.trainer_id,
              trainerName
          };
        }));

        setBatchList(formattedBatches);
        } else {
          // If no batches returned, set empty list
          setBatchList([]);
      }
      }
    } catch (error) {
      toast.error(openModal === "create" ? "Error creating batch" : "Error updating batch");
      console.error(error);
    } finally {
      setIsLoading(false);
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

  return (
    <>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Batches</h1>
          <p className="text-sm text-gray-500">
            Create and manage course batches and schedules
          </p>
        </div>
        <Button className="flex items-center gap-2" onClick={handleCreateBatch}>
          <Plus className="h-4 w-4" />
          <span>Create Batch</span>
        </Button>
      </div>

      <div className="relative w-full md:w-72 mb-6">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
        <Input 
          placeholder="Search batches..." 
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
            <TableHead>Duration</TableHead>
            <TableHead>Schedule</TableHead>
            <TableHead>Trainer</TableHead>
            <TableHead>Enrollments</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={8} className="text-center py-8">
                Loading batches...
              </TableCell>
            </TableRow>
          ) : filteredBatches.length > 0 ? (
            filteredBatches.map((batch) => {
              const status = getBatchStatus(batch.startDate, batch.endDate);
              
              return (
                <TableRow key={batch.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <CalendarIcon2 className="h-4 w-4 text-gray-500" />
                      {batch.title}
                    </div>
                  </TableCell>
                  <TableCell>{batch.courseName}</TableCell>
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
                    <div className="flex items-center gap-1 whitespace-nowrap">
                      <Clock className="h-3 w-3 text-gray-500" />
                      <span className="truncate max-w-[150px]" title={batch.schedule}>
                        {batch.schedule}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    {batch.trainerName ? (
                      <span className="text-sm text-blue-600">{batch.trainerName}</span>
                    ) : (
                      <span className="text-sm text-gray-400">Not assigned</span>
                    )}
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
                        variant="ghost" 
                        size="sm"
                        onClick={() => handleViewBatch(batch)}
                      >
                        <ChevronRight className="h-4 w-4" />
                        <span className="sr-only">View Details</span>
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

      {/* Create/Edit Batch Dialog */}
      <Dialog open={openModal === "create" || openModal === "edit"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{openModal === "create" ? "Create New Batch" : "Edit Batch"}</DialogTitle>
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
                        disabled={openModal === "edit" || coursesLoading}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder={coursesLoading ? "Loading courses..." : "Select course"} />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {coursesLoading ? (
                            <SelectItem value="loading" disabled>Loading courses...</SelectItem>
                          ) : courses.length > 0 ? (
                            courses.map(course => (
                            <SelectItem key={course.id} value={course.id}>{course.title}</SelectItem>
                            ))
                          ) : (
                            <SelectItem value="no-courses" disabled>No courses available</SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        {openModal === "edit" && "Course cannot be changed after creation"}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="trainerId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Trainer</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={trainersLoading}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select trainer (optional)" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="no-trainer">No trainer assigned</SelectItem>
                          {trainers.map(trainer => (
                            <SelectItem key={trainer.id} value={trainer.id}>
                              {trainer.first_name} {trainer.last_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        Assign a trainer to this batch (optional)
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
                            <Calendar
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
                            <Calendar
                              mode="single"
                              selected={field.value}
                              onSelect={field.onChange}
                              disabled={(date) => 
                                date < form.getValues('startDate')
                              }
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
                <Button type="submit" disabled={isLoading}>
                  {openModal === "create" ? (isLoading ? "Creating..." : "Create Batch") : (isLoading ? "Updating..." : "Update Batch")}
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
          </DialogHeader>
          {selectedBatch && (
            <p className="text-sm text-gray-500">
              Are you sure you want to delete "{selectedBatch.title}"? This action cannot be undone.
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenModal(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDeleteBatch} disabled={isLoading}>
              {isLoading ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Batch Dialog */}
      <Dialog open={openModal === "view"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="max-w-3xl h-[90vh] flex flex-col">
          <DialogHeader className="flex-shrink-0">
            <DialogTitle>{selectedBatch?.title}</DialogTitle>
          </DialogHeader>
          {selectedBatch && (
            <Tabs value={activeViewTab} onValueChange={setActiveViewTab} className="mt-4 flex-1 flex flex-col overflow-hidden">
              <TabsList className="grid grid-cols-2 flex-shrink-0">
                <TabsTrigger value="details">Batch Details</TabsTrigger>
                <TabsTrigger value="students">Students</TabsTrigger>
              </TabsList>
              
              <TabsContent value="details" className="py-4 space-y-6 overflow-y-auto">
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
                    <h3 className="text-sm font-medium text-gray-500">Trainer</h3>
                    <p className="mt-1">{selectedBatch.trainerName || "Not assigned"}</p>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-500">Enrollments</h3>
                    <p className="mt-1">{selectedBatch.enrolledStudents} / {selectedBatch.maxStudents}</p>
                  </div>
                  <div className="md:col-span-2">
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
                        <Button 
                          variant="outline" 
                          className="mt-2"
                          onClick={() => setActiveViewTab("students")}
                        >
                          View Students
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </TabsContent>
              
              <TabsContent value="students" className="py-4 flex-1 overflow-hidden">
                <BatchStudentManager 
                  batchId={selectedBatch._id || selectedBatch.id}
                  batchTitle={selectedBatch.title}
                  maxStudents={selectedBatch.maxStudents}
                  currentStudentCount={selectedBatch.enrolledStudents}
                  courseId={courseId}
                />
              </TabsContent>
            </Tabs>
          )}
          <DialogFooter className="flex-shrink-0">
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
    </>
  );
};
