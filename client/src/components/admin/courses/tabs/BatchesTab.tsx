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
import { CalendarIcon, Calendar as CalendarIcon2, ChevronDown, ChevronRight, Clock, ExternalLink, Pencil, Plus, Search, Trash2, Users, Video, X } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { ZoomMeetingService } from "@/services/ZoomMeetingService";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTrainers } from "@/hooks/useTrainers";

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
  schedule: z.string().min(1, "Schedule is required"),
  trainerId: z.string().optional(),
  setupZoom: z.boolean().default(false),
  zoomDuration: z.number().min(15, "Minimum duration is 15 minutes").optional(),
});

type BatchFormValues = z.infer<typeof batchFormSchema>;

export const BatchesTab = ({ batches, courseTitle, courseId }: BatchesTabProps) => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [openModal, setOpenModal] = useState<"create" | "edit" | "delete" | "view" | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<Batch | null>(null);
  const [zoomAvailable, setZoomAvailable] = useState(false);
  const [courses, setCourses] = useState<{id: string, title: string}[]>([]);
  const [batchList, setBatchList] = useState<Batch[]>(batches || []);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [activeViewTab, setActiveViewTab] = useState("details");

  // Get trainers list
  const { trainers, loading: trainersLoading } = useTrainers();

  // Define form
  const form = useForm<BatchFormValues>({
    resolver: zodResolver(batchFormSchema),
    defaultValues: {
      title: `${courseTitle} Batch ${batches.length + 1}`,
      courseId: courseId,
      maxStudents: 30,
      startDate: new Date(),
      endDate: new Date(new Date().setMonth(new Date().getMonth() + 3)),
      schedule: "Mon, Wed, Fri - 7:00 PM to 9:00 PM",
      trainerId: "",
      setupZoom: false,
      zoomDuration: 60,
    },
  });

  // Check if Zoom integration is available
  useEffect(() => {
    const checkZoomIntegration = async () => {
      try {
        const { data } = await supabase
          .from('zoom_integration')
          .select('id')
          .maybeSingle();
          
        setZoomAvailable(!!data);
      } catch (error) {
        console.error('Error checking Zoom integration:', error);
        setZoomAvailable(false);
      }
    };
    
    checkZoomIntegration();
  }, []);
  
  // Load courses on component mount
  useEffect(() => {
    if (batches && batches.length > 0) {
      setBatchList(batches);
    }
    fetchCourses();
  }, [batches]);

  // Fetch courses from database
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

  // Fetch batch meetings
  const fetchBatchMeetings = async (batchId: string) => {
    try {
      setIsLoading(true);
      const meetings = await ZoomMeetingService.getBatchMeetings(batchId);
      setMeetings(meetings || []);
    } catch (error) {
      console.error('Error fetching batch meetings:', error);
      toast.error("Failed to fetch meetings");
    } finally {
      setIsLoading(false);
    }
  };

  // Open batch create modal
  const handleCreateBatch = () => {
    form.reset({
      title: `${courseTitle} Batch ${batchList.length + 1}`,
      courseId: courseId,
      maxStudents: 30,
      startDate: new Date(),
      endDate: new Date(new Date().setMonth(new Date().getMonth() + 3)),
      schedule: "Mon, Wed, Fri - 7:00 PM to 9:00 PM",
      trainerId: "",
      setupZoom: false,
      zoomDuration: 60,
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
      trainerId: batch.trainerId || "",
      setupZoom: batch.hasZoom,
      zoomDuration: 60, // Default to 60 minutes
    });
    setOpenModal("edit");
  };

  // Open batch view modal
  const handleViewBatch = async (batch: Batch) => {
    setSelectedBatch(batch);
    setActiveViewTab("details");
    setOpenModal("view");
    
    // If batch has Zoom, fetch the meetings
    if (batch.hasZoom) {
      fetchBatchMeetings(batch.id);
    }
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
      
      // Update the local state
      setBatchList(prevBatches => prevBatches.filter(batch => batch.id !== selectedBatch.id));
      
    } catch (error) {
      toast.error("Error deleting batch");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  // Handle joining Zoom meeting
  const handleJoinZoom = (joinUrl: string | null | undefined) => {
    if (!joinUrl) {
      toast.error("No Zoom meeting URL available");
      return;
    }
    
    window.open(joinUrl, '_blank');
  };
  
  // Handle starting Zoom meeting
  const handleStartZoom = (startUrl: string | null | undefined) => {
    if (!startUrl) {
      toast.error("No Zoom start URL available");
      return;
    }
    
    window.open(startUrl, '_blank');
  };

  // Form submission for creating batch
  const onSubmitBatch = async (values: BatchFormValues) => {
    try {
      setIsLoading(true);

      // Format for database
      const batchData = {
        title: values.title,
        course_id: values.courseId,
        max_students: values.maxStudents,
        start_date: values.startDate.toISOString().split('T')[0],
        end_date: values.endDate.toISOString().split('T')[0],
        schedule: values.schedule,
        trainer_id: values.trainerId || null,
      };

      // Determine if creating or updating
      let batchId;
      if (openModal === "create") {
        const { data, error } = await supabase
          .from('batches')
          .insert([batchData])
          .select();
          
        if (error) {
          toast.error("Error creating batch");
          console.error(error);
          return;
        }
        
        batchId = data?.[0]?.id;
      } else if (openModal === "edit" && selectedBatch) {
        const { data, error } = await supabase
          .from('batches')
          .update(batchData)
          .eq('id', selectedBatch.id)
          .select();
          
        if (error) {
          toast.error("Error updating batch");
          console.error(error);
          return;
        }
        
        batchId = selectedBatch.id;
      }

      // Set up Zoom if requested and we have a batch ID
      if (values.setupZoom && batchId && zoomAvailable) {
        try {
          // Parse the schedule string to get day numbers
          const { days } = ZoomMeetingService.parseScheduleString(values.schedule);
          
          // Create recurring meeting
          const result = await ZoomMeetingService.createRecurringMeeting({
            batchId,
            title: values.title,
            startDate: ZoomMeetingService.formatZoomDate(values.startDate),
            schedule: {
              days,
              endDate: ZoomMeetingService.formatZoomDate(values.endDate),
            },
            duration: values.zoomDuration
          });
          
          if (result?.success) {
            toast.success("Zoom meetings created successfully");
          }
        } catch (zoomError) {
          console.error("Failed to create Zoom meetings:", zoomError);
          toast.error("Failed to create Zoom meetings. Batch was created, but without Zoom integration.");
        }
      }

      // Success
      toast.success(openModal === "create" ? "Batch created successfully" : "Batch updated successfully");
      setOpenModal(null);
      
      // Refresh batches
      const { data: updatedBatches, error: batchError } = await supabase
        .from('batches')
        .select(`
          id,
          title,
          start_date,
          end_date,
          max_students,
          zoom_meeting_id,
          zoom_meeting_password,
          zoom_join_url,
          zoom_start_url,
          zoom_recurring_meeting_id,
          schedule,
          trainer_id,
          courses (
            id,
            title
          ),
          trainer:trainer_id(first_name, last_name)
        `);

      if (!batchError && updatedBatches) {
        // Get enrolled students count for each batch
        const formattedBatches = await Promise.all(updatedBatches.map(async (batch) => {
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
          } else {
            schedule = batch.schedule || "No schedule defined";
          }
          
          return {
            id: batch.id,
            title: batch.title || "Unnamed Batch",
            name: batch.title || "Unnamed Batch",
            courseName: batch.courses?.title || "Unknown Course",
            courseId: batch.courses?.id || "",
            startDate: batch.start_date,
            endDate: batch.end_date,
            schedule,
            enrolledStudents,
            maxStudents: batch.max_students,
            hasZoom: Boolean(batch.zoom_recurring_meeting_id || batch.zoom_meeting_id),
            zoomId: batch.zoom_meeting_id,
            zoomPassword: batch.zoom_meeting_password,
            zoomJoinUrl: batch.zoom_join_url,
            zoomStartUrl: batch.zoom_start_url,
            trainerId: batch.trainer_id,
            trainerName: batch.trainer ? `${batch.trainer.first_name} ${batch.trainer.last_name}` : null
          };
        }));

        setBatchList(formattedBatches);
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
                      {batch.hasZoom && (
                        <>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="text-green-600"
                            onClick={() => handleStartZoom(batch.zoomStartUrl)}
                            title="Start Zoom Meeting (Hosts)"
                          >
                            <Video className="h-4 w-4" />
                            <span className="sr-only">Start Zoom</span>
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="text-blue-500"
                            onClick={() => handleJoinZoom(batch.zoomJoinUrl)}
                            title="Join Zoom Meeting (Students)"
                          >
                            <ExternalLink className="h-4 w-4" />
                            <span className="sr-only">Join Zoom</span>
                          </Button>
                        </>
                      )}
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
        <DialogContent className="max-w-2xl">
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
                        disabled={openModal === "edit"}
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
                          <SelectItem value="">No trainer assigned</SelectItem>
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
                        Describe the class schedule pattern (e.g. "Mon, Wed, Fri - 7:00 PM to 9:00 PM")
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {zoomAvailable && (
                  <>
                    <FormField
                      control={form.control}
                      name="setupZoom"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4">
                          <FormControl>
                            <Checkbox
                              checked={field.value}
                              onCheckedChange={field.onChange}
                              id="setupZoom"
                            />
                          </FormControl>
                          <div className="space-y-1 leading-none">
                            <FormLabel htmlFor="setupZoom">
                              Create Zoom Meetings
                            </FormLabel>
                            <FormDescription>
                              Automatically create recurring Zoom meetings based on this schedule
                            </FormDescription>
                          </div>
                        </FormItem>
                      )}
                    />

                    {form.watch("setupZoom") && (
                      <FormField
                        control={form.control}
                        name="zoomDuration"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Meeting Duration (minutes)</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min={15}
                                max={300}
                                {...field}
                                onChange={(e) => field.onChange(parseInt(e.target.value) || 60)}
                              />
                            </FormControl>
                            <FormDescription>
                              Duration of each Zoom meeting in minutes (15-300)
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}
                  </>
                )}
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
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{selectedBatch?.title}</DialogTitle>
          </DialogHeader>
          {selectedBatch && (
            <Tabs value={activeViewTab} onValueChange={setActiveViewTab} className="mt-4">
              <TabsList className="grid grid-cols-2">
                <TabsTrigger value="details">Batch Details</TabsTrigger>
                <TabsTrigger value="meetings" disabled={!selectedBatch.hasZoom}>
                  Zoom Meetings
                </TabsTrigger>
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

                {selectedBatch.hasZoom && (
                  <div>
                    <h3 className="text-sm font-medium text-gray-500">Zoom Meeting</h3>
                    <div className="mt-3 flex flex-col gap-2">
                      <div className="flex flex-wrap gap-2">
                        <Button
                          onClick={() => handleStartZoom(selectedBatch.zoomStartUrl)}
                          className="flex items-center space-x-2"
                        >
                          <Video className="h-4 w-4" />
                          <span>Start Meeting (Host)</span>
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => handleJoinZoom(selectedBatch.zoomJoinUrl)}
                          className="flex items-center space-x-2"
                        >
                          <ExternalLink className="h-4 w-4" />
                          <span>Join Meeting (Student)</span>
                        </Button>
                      </div>
                      {selectedBatch.zoomPassword && (
                        <div className="border p-2 rounded-md bg-gray-50 text-sm">
                          <p>Meeting Password: {selectedBatch.zoomPassword}</p>
                        </div>
                      )}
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
              </TabsContent>
              
              <TabsContent value="meetings" className="py-4">
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h3 className="text-lg font-medium">Scheduled Meetings</h3>
                    <Button variant="outline" size="sm" onClick={() => fetchBatchMeetings(selectedBatch.id)}>
                      Refresh
                    </Button>
                  </div>
                  
                  {isLoading ? (
                    <div className="text-center py-8">
                      <p>Loading meetings...</p>
                    </div>
                  ) : meetings.length > 0 ? (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Topic</TableHead>
                          <TableHead>Date & Time</TableHead>
                          <TableHead>Duration</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {meetings.map((meeting) => {
                          const meetingDate = new Date(meeting.start_time);
                          const now = new Date();
                          let status = "scheduled";
                          
                          if (meetingDate < now) {
                            status = "past";
                          } else if (meetingDate.getTime() - now.getTime() < 15 * 60 * 1000) {
                            status = "starting-soon";
                          }
                          
                          return (
                            <TableRow key={meeting.id}>
                              <TableCell>{meeting.topic}</TableCell>
                              <TableCell>
                                {new Date(meeting.start_time).toLocaleString()}
                              </TableCell>
                              <TableCell>{meeting.duration} min</TableCell>
                              <TableCell>
                                <Badge variant={
                                  status === "past" 
                                    ? "outline"
                                    : status === "starting-soon" 
                                    ? "default" 
                                    : "secondary"
                                }>
                                  {status === "past" 
                                    ? "Past" 
                                    : status === "starting-soon" 
                                    ? "Starting Soon" 
                                    : "Scheduled"}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <div className="flex gap-2">
                                  {status !== "past" && (
                                    <>
                                      <Button 
                                        variant="ghost" 
                                        size="sm"
                                        className="text-green-600"
                                        onClick={() => handleStartZoom(meeting.start_url)}
                                      >
                                        <Video className="h-4 w-4" />
                                        <span className="sr-only">Start</span>
                                      </Button>
                                      <Button 
                                        variant="ghost" 
                                        size="sm"
                                        onClick={() => handleJoinZoom(meeting.join_url)}
                                      >
                                        <ExternalLink className="h-4 w-4" />
                                        <span className="sr-only">Join</span>
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  ) : (
                    <div className="text-center py-8 border rounded-md">
                      <p className="text-gray-500">No meetings found for this batch.</p>
                    </div>
                  )}
                </div>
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
    </>
  );
};
