import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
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
import { ZoomMeetingService } from "@/services/ZoomMeetingService";
import { useTrainers } from "@/hooks/useTrainers";

interface Course {
  id: string;
  title: string;
}

interface Batch {
  id: string;
  title: string;
  courseName: string;
  courseId: string;
  startDate: string;
  endDate: string;
  schedule: string;
  enrolledStudents: number;
  maxStudents: number;
  hasZoom: boolean;
  zoomId: string | null;
  zoomPassword?: string | null;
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
  schedule: z.string().min(1, "Schedule is required"),
  zoomId: z.string().optional(),
  zoomPassword: z.string().optional(),
  setupZoom: z.boolean().default(false),
  trainerId: z.string().optional(),
});

type BatchFormValues = z.infer<typeof batchFormSchema>;

const Batches = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [batches, setBatches] = useState<Batch[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [openModal, setOpenModal] = useState<"create" | "edit" | "delete" | "view" | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<Batch | null>(null);
  const { trainers, loading: trainersLoading, error: trainersError } = useTrainers();

  // Define form
  const form = useForm<BatchFormValues>({
    resolver: zodResolver(batchFormSchema),
    defaultValues: {
      title: "",
      courseId: "",
      maxStudents: 30,
      startDate: new Date(),
      endDate: new Date(new Date().setMonth(new Date().getMonth() + 3)),
      schedule: "",
      zoomId: "",
      zoomPassword: "",
      setupZoom: false,
      trainerId: "none", // Changed from "" to "none"
    },
  });

  // Load data on component mount
  useEffect(() => {
    fetchBatches();
    fetchCourses();
  }, []);

  // Add debugging for trainers
  useEffect(() => {
    console.log("Batches - Trainers state:", { trainers, trainersLoading, trainersError });
  }, [trainers, trainersLoading, trainersError]);

  // Fetch batches
  const fetchBatches = async () => {
    try {
      setLoading(true);
      
      // Get batches from database
      const { data: batchData, error: batchError } = await supabase
        .from('batches')
        .select(`
          id,
          title,
          start_date,
          end_date,
          max_students,
          zoom_meeting_id,
          zoom_meeting_password,
          trainer_id,
          courses (
            id,
            title
          ),
          trainer:trainer_id (
            id,
            first_name,
            last_name
          )
        `);
      
      if (batchError) {
        toast.error("Error loading batches");
        console.error(batchError);
        return;
      }

      // Get enrolled students count for each batch
      const formattedBatches = await Promise.all(batchData.map(async (batch) => {
        // Get enrollment count
        const { data: enrollmentData, error: enrollmentError } = await supabase
          .from('enrollments')
          .select('id', { count: 'exact' })
          .eq('batch_id', batch.id);
          
        const enrolledStudents = enrollmentError ? 0 : (enrollmentData?.length || 0);

        // Get batch schedules
        const { data: scheduleData, error: scheduleError } = await supabase
          .from('batch_schedules')
          .select('*')
          .eq('batch_id', batch.id);
          
        let schedule = "No schedule defined";
        if (!scheduleError && scheduleData && scheduleData.length > 0) {
          const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
          schedule = scheduleData.map(s => {
            return `${days[s.day_of_week - 1]} - ${format12Hour(s.start_time)} to ${format12Hour(s.end_time)}`;
          }).join(', ');
        }
        
        return {
          id: batch.id,
          title: batch.title,
          courseName: batch.courses?.title || "Unknown Course",
          courseId: batch.courses?.id || "",
          startDate: batch.start_date,
          endDate: batch.end_date,
          schedule,
          enrolledStudents,
          maxStudents: batch.max_students,
          hasZoom: Boolean(batch.zoom_meeting_id),
          zoomId: batch.zoom_meeting_id,
          zoomPassword: batch.zoom_meeting_password,
          trainerId: batch.trainer_id,
          trainerName: batch.trainer ? `${batch.trainer.first_name} ${batch.trainer.last_name}` : null
        };
      }));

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

  // Fetch courses
  const fetchCourses = async () => {
    try {
      const { data, error } = await supabase
        .from('courses')
        .select('id, title')
        .order('title');
        
      if (error) {
        toast.error("Error loading courses");
        console.error(error);
        return;
      }
      
      setCourses(data);
    } catch (error) {
      toast.error("Error loading courses");
      console.error(error);
    }
  };

  // Filter batches based on search term
  const filteredBatches = batches.filter(batch => 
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
    console.log("Batches - Opening create modal");
    form.reset({
      title: "",
      courseId: "",
      maxStudents: 30,
      startDate: new Date(),
      endDate: new Date(new Date().setMonth(new Date().getMonth() + 3)),
      schedule: "",
      zoomId: "",
      zoomPassword: "",
      setupZoom: false,
      trainerId: "none", // Changed from "" to "none"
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
      schedule: batch.schedule,
      zoomId: batch.zoomId || "",
      zoomPassword: batch.zoomPassword || "",
      setupZoom: batch.hasZoom,
      trainerId: batch.trainerId || "none" // Changed from "" to "none"
    });
    setOpenModal("edit");
  };

  // Open batch view modal
  const handleViewBatch = (batch: Batch) => {
    setSelectedBatch(batch);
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
      setLoading(true);
      
      const { error } = await supabase
        .from('batches')
        .delete()
        .eq('id', selectedBatch.id);
        
      if (error) {
        toast.error("Error deleting batch");
        console.error(error);
        return;
      }
      
      toast.success("Batch deleted successfully");
      setOpenModal(null);
      fetchBatches();
    } catch (error) {
      toast.error("Error deleting batch");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  // Handle joining Zoom meeting
  const handleJoinZoom = (zoomId: string, zoomPassword?: string) => {
    if (!zoomId) {
      toast.error("No Zoom meeting ID available");
      return;
    }
    
    // Construct Zoom URL
    const zoomUrl = `https://zoom.us/j/${zoomId}${zoomPassword ? `?pwd=${zoomPassword}` : ''}`;
    window.open(zoomUrl, '_blank');
  };

  // Form submission for creating batch
  const onSubmitBatch = async (values: BatchFormValues) => {
    try {
      setLoading(true);

      // Format for database - convert "none" back to null
      const batchData = {
        title: values.title,
        course_id: values.courseId,
        max_students: values.maxStudents,
        start_date: values.startDate.toISOString().split('T')[0],
        end_date: values.endDate.toISOString().split('T')[0],
        zoom_meeting_id: values.zoomId || null,
        zoom_meeting_password: values.zoomPassword || null,
        schedule: values.schedule,
        trainer_id: values.trainerId === "none" ? null : values.trainerId // Convert "none" to null
      };

      console.log("Creating batch with data:", batchData);
      console.log("Setup Zoom meetings:", values.setupZoom);

      // Determine if creating or updating
      let result;
      let newBatchId = null;
      
      if (openModal === "create") {
        result = await supabase
          .from('batches')
          .insert([batchData])
          .select();
          
        if (result?.data && result.data.length > 0) {
          newBatchId = result.data[0].id;
        }
      } else if (openModal === "edit" && selectedBatch) {
        result = await supabase
          .from('batches')
          .update(batchData)
          .eq('id', selectedBatch.id)
          .select();
          
        if (result?.data && result.data.length > 0) {
          newBatchId = selectedBatch.id;
        }
      }

      if (result?.error) {
        toast.error(openModal === "create" ? "Error creating batch" : "Error updating batch");
        console.error(result.error);
        return;
      }

      // If setup Zoom is requested and we're creating a new batch or editing
      if (values.setupZoom && newBatchId && values.schedule) {
        try {
          console.log("Setting up Zoom meetings for batch:", newBatchId);
          
          // Parse schedule to get days
          const { days } = ZoomMeetingService.parseScheduleString(values.schedule);
          
          if (days.length === 0) {
            console.error("Could not parse days from schedule string:", values.schedule);
            toast.error("Could not create Zoom meetings: Invalid schedule format");
          } else {
            // Create recurring Zoom meeting
            const zoomResult = await ZoomMeetingService.createRecurringMeeting({
              batchId: newBatchId,
              title: values.title,
              startDate: values.startDate.toISOString(),
              schedule: {
                days: days,
                endDate: values.endDate.toISOString()
              },
              duration: 60, // Default to 1 hour
              setupZoom: true // Explicitly set setupZoom to true
            });
            
            console.log("Zoom meeting creation result:", zoomResult);
            
            if (zoomResult?.success) {
              toast.success("Zoom meetings created successfully");
            } else {
              toast.error("There was an issue creating Zoom meetings");
              console.error("Zoom meeting creation failed:", zoomResult);
            }
          }
        } catch (zoomError) {
          console.error("Error creating Zoom meetings:", zoomError);
          toast.error("Error creating Zoom meetings: " + (zoomError instanceof Error ? zoomError.message : "Unknown error"));
        }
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
              ) : filteredBatches.length > 0 ? (
                filteredBatches.map((batch) => {
                  const status = getBatchStatus(batch.startDate, batch.endDate);
                  
                  return (
                    <TableRow key={batch.id}>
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
                        <div className="flex items-center gap-1 whitespace-nowrap">
                          <Clock className="h-3 w-3 text-gray-500" />
                          {batch.schedule}
                        </div>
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
                          {batch.hasZoom && (
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              className="text-blue-500"
                              onClick={() => handleJoinZoom(batch.zoomId!, batch.zoomPassword)}
                            >
                              <ExternalLink className="h-4 w-4" />
                              <span className="sr-only">Join Zoom</span>
                            </Button>
                          )}
                          <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={() => handleViewBatch(batch)}
                          >
                            <Video className="h-4 w-4" />
                            <span className="sr-only">View Recordings</span>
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
        </CardContent>
      </Card>

      {/* Create/Edit Batch Dialog */}
      <Dialog open={openModal === "create" || openModal === "edit"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="max-w-2xl">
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
                          {courses.map(course => (
                            <SelectItem key={course.id} value={course.id}>{course.title}</SelectItem>
                          ))}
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

                <FormField
                  control={form.control}
                  name="schedule"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Schedule</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Mon, Wed, Fri - 7:00 PM to 9:00 PM" {...field} />
                      </FormControl>
                      <FormDescription>
                        Describe the class schedule pattern
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="zoomId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Zoom Meeting ID (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. 123456789" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="zoomPassword"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Zoom Password (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. abc123" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {/* After the Zoom fields, add a Setup Zoom checkbox */}
                <FormField
                  control={form.control}
                  name="setupZoom"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                      <div className="space-y-0.5">
                        <FormLabel>Setup Zoom Meetings</FormLabel>
                        <FormDescription>
                          Automatically create Zoom meetings for this batch
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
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
            <DialogTitle>{selectedBatch?.title}</DialogTitle>
            <DialogDescription>
              Batch Details
            </DialogDescription>
          </DialogHeader>
          {selectedBatch && (
            <div className="py-4 space-y-6">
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

              {selectedBatch.hasZoom && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Zoom Meeting</h3>
                  <div className="mt-3 flex space-x-2">
                    <Button
                      onClick={() => handleJoinZoom(selectedBatch.zoomId!, selectedBatch.zoomPassword)}
                      className="flex items-center space-x-2"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>Join Meeting</span>
                    </Button>
                    <div className="border p-2 rounded-md bg-gray-50 text-sm">
                      <p>Meeting ID: {selectedBatch.zoomId}</p>
                      {selectedBatch.zoomPassword && (
                        <p>Password: {selectedBatch.zoomPassword}</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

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
            </div>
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
    </>
  );
};

export default Batches;
