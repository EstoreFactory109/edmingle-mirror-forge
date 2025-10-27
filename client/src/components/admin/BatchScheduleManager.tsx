import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Clock, Calendar, Pencil, Trash2, Plus } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useBatchOperations } from "@/hooks/useBatchOperations";
import { BatchSchedule, CreateBatchScheduleRequest, UpdateBatchScheduleRequest } from "@/services/BatchService";

interface BatchScheduleManagerProps {
  batchId: string;
  batchTitle: string;
}

const scheduleFormSchema = z.object({
  dayOfWeek: z.string().min(1, "Please select a day").refine((val) => {
    const num = parseInt(val);
    return !isNaN(num) && num >= 0 && num <= 6;
  }, "Please select a valid day"),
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

export const BatchScheduleManager = ({ batchId, batchTitle }: BatchScheduleManagerProps) => {
  console.log("DEBUG: BatchScheduleManager - Received props:", { batchId, batchTitle });
  console.log("DEBUG: BatchScheduleManager - batchId length:", batchId?.length);
  console.log("DEBUG: BatchScheduleManager - batchId type:", typeof batchId);
  
  const [schedules, setSchedules] = useState<BatchSchedule[]>([]);
  const [openModal, setOpenModal] = useState<"create" | "edit" | "delete" | null>(null);
  const [selectedSchedule, setSelectedSchedule] = useState<BatchSchedule | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const {
    loading,
    createBatchSchedule,
    updateBatchSchedule,
    deleteBatchSchedule,
    getBatchSchedulesByBatchId,
  } = useBatchOperations();

  const form = useForm<ScheduleFormValues>({
    resolver: zodResolver(scheduleFormSchema),
    defaultValues: {
      dayOfWeek: "",
      startTime: "",
      endTime: "",
    },
  });

  // Load schedules on mount
  useEffect(() => {
    if (batchId && batchId !== 'undefined' && batchId !== 'null') {
      fetchSchedules();
    }
  }, [batchId]);

  // Early return if batchId is invalid
  if (!batchId || batchId === 'undefined' || batchId === 'null') {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Batch Schedule</CardTitle>
          <CardDescription>Invalid batch ID provided</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-muted-foreground">
            <Calendar className="mx-auto h-12 w-12 mb-4 opacity-50" />
            <p>Cannot load schedules - invalid batch ID</p>
            <p className="text-sm mt-2">Batch ID: {String(batchId)}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const fetchSchedules = async () => {
    try {
      console.log("DEBUG: fetchSchedules - batchId:", batchId);
      console.log("DEBUG: fetchSchedules - batchId type:", typeof batchId);
      
      if (!batchId || batchId === 'undefined' || batchId === 'null') {
        console.error("batchId is invalid:", batchId);
        toast.error("Batch ID is required to load schedules");
        return;
      }
      
      const data = await getBatchSchedulesByBatchId(batchId);
      setSchedules(data);
    } catch (error) {
      console.error("Error fetching schedules:", error);
      toast.error("Failed to load schedules");
    }
  };

  const handleCreateSchedule = () => {
    form.reset({
      dayOfWeek: "",
      startTime: "",
      endTime: "",
    });
    setOpenModal("create");
  };

  const handleEditSchedule = (schedule: BatchSchedule) => {
    setSelectedSchedule(schedule);
    form.reset({
      dayOfWeek: schedule.day_of_week.toString(),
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
        // Validate parsed day_of_week
        const dayOfWeek = parseInt(values.dayOfWeek);
        if (isNaN(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
          toast.error("Please select a valid day of the week");
          return;
        }

        // Validate required fields
        if (!batchId || !values.startTime || !values.endTime) {
          toast.error("All fields are required");
          return;
        }

        const scheduleData: CreateBatchScheduleRequest = {
          batch_id: batchId,
          day_of_week: dayOfWeek,
          start_time: values.startTime,
          end_time: values.endTime,
        };

        console.log("DEBUG: Creating schedule with data:", scheduleData);
        console.log("DEBUG: batchId type:", typeof batchId);
        console.log("DEBUG: dayOfWeek type:", typeof dayOfWeek);

        const result = await createBatchSchedule(scheduleData);
        console.log("DEBUG: Create schedule result:", result);
        if (result) {
          toast.success("Schedule created successfully");
          setOpenModal(null);
          fetchSchedules();
        }
      } else if (openModal === "edit" && selectedSchedule) {
        // Validate parsed day_of_week
        const dayOfWeek = parseInt(values.dayOfWeek);
        if (isNaN(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
          toast.error("Please select a valid day of the week");
          return;
        }

        // Validate required fields
        if (!values.startTime || !values.endTime) {
          toast.error("All fields are required");
          return;
        }

        const scheduleData: UpdateBatchScheduleRequest = {
          day_of_week: dayOfWeek,
          start_time: values.startTime,
          end_time: values.endTime,
        };

        const result = await updateBatchSchedule(selectedSchedule.id!, scheduleData);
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

    try {
      setIsLoading(true);
      const success = await deleteBatchSchedule(selectedSchedule.id!);
      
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

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
          <div>
            <CardTitle>Batch Schedule</CardTitle>
            <CardDescription>Manage weekly schedule for {batchTitle}</CardDescription>
          </div>
          <Button onClick={handleCreateSchedule} size="sm">
            <Plus className="mr-2 h-4 w-4" />
            Add Schedule
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {schedules.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Calendar className="mx-auto h-12 w-12 mb-4 opacity-50" />
            <p>No schedules defined yet</p>
            <p className="text-sm mt-2">Click "Add Schedule" to create your first schedule</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Day</TableHead>
                <TableHead>Start Time</TableHead>
                <TableHead>End Time</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schedules.sort((a, b) => a.day_of_week - b.day_of_week).map((schedule) => {
                const start = schedule.start_time.split(':').map(Number);
                const end = schedule.end_time.split(':').map(Number);
                const duration = (end[0] * 60 + end[1]) - (start[0] * 60 + start[1]);
                const hours = Math.floor(duration / 60);
                const minutes = duration % 60;

                return (
                  <TableRow key={schedule.id}>
                    <TableCell>
                      <Badge variant="outline">
                        {getDayName(schedule.day_of_week)}
                      </Badge>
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
                      {hours > 0 && `${hours}h`} {minutes > 0 && `${minutes}m`}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEditSchedule(schedule)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-red-500 hover:text-red-600"
                          onClick={() => handleDeleteConfirm(schedule)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>

      {/* Create/Edit Schedule Dialog */}
      <Dialog open={openModal === "create" || openModal === "edit"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>{openModal === "create" ? "Add Schedule" : "Edit Schedule"}</DialogTitle>
            <DialogDescription>
              {openModal === "create" ? "Add a new class schedule for this batch" : "Update the class schedule"}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="dayOfWeek"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Day of Week</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a day" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {DAYS_OF_WEEK.map((day) => (
                          <SelectItem key={day.value} value={day.value}>
                            {day.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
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
                  {isLoading ? "Saving..." : openModal === "create" ? "Create" : "Update"}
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
                <p className="font-medium">{getDayName(selectedSchedule.day_of_week)}</p>
                <p className="text-sm text-muted-foreground">
                  {formatTime(selectedSchedule.start_time)} - {formatTime(selectedSchedule.end_time)}
                </p>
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
    </Card>
  );
};