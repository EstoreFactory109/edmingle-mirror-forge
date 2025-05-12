
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Search, ChevronDown, Calendar } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface Batch {
  id: string;
  name: string;
  manager: string | null;
  status: string;
  start_date: string | null;
  enrollments: number;
}

interface BatchesTabProps {
  batches: Batch[];
  courseTitle: string;
  courseId: string;
}

const batchFormSchema = z.object({
  name: z.string().min(1, "Batch name is required"),
  course_id: z.string().uuid("Invalid course ID"),
  curriculum_id: z.string().optional(),
  start_date: z.date().optional(),
  end_date: z.date().optional(),
  batch_manager: z.string().optional(),
  additional_manager: z.string().optional(),
});

type BatchFormValues = z.infer<typeof batchFormSchema>;

export const BatchesTab = ({ batches, courseTitle, courseId }: BatchesTabProps) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  
  const form = useForm<BatchFormValues>({
    resolver: zodResolver(batchFormSchema),
    defaultValues: {
      name: "",
      course_id: courseId,
      curriculum_id: undefined,
      start_date: undefined,
      end_date: undefined,
      batch_manager: undefined,
      additional_manager: undefined,
    },
  });

  const filteredBatches = batches.filter(batch => 
    batch.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "Not set";
    return new Date(dateString).toLocaleDateString();
  };

  const onSubmit = async (data: BatchFormValues) => {
    try {
      // Fixed: Instead of passing an array, pass a single object
      const { data: newBatch, error } = await supabase
        .from('batches')
        .insert({
          title: data.name,
          course_id: data.course_id,
          start_date: data.start_date,
          end_date: data.end_date,
          max_students: 50 // Default value
        })
        .select();
        
      if (error) {
        toast.error("Failed to create batch: " + error.message);
        return;
      }
      
      toast.success("Batch created successfully!");
      setDialogOpen(false);
      
      // Refresh the batches list (this would ideally trigger a refetch)
      // For now, we'll just close the dialog and assume the parent will handle updates
    } catch (error) {
      console.error("Error creating batch:", error);
      toast.error("An unexpected error occurred");
    }
  };

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center">
          <h2 className="text-sm">Active Batches <span className="ml-2 bg-gray-200 px-2 py-1 rounded">{batches.length}</span></h2>
          <ChevronDown className="h-4 w-4 ml-1" />
        </div>
        <div className="flex items-center gap-4">
          <div className="relative w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <Input 
              placeholder="Search by batch name..." 
              className="pl-9" 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <Button onClick={() => setDialogOpen(true)}>+ Create Batch</Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Batch name</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Subject & Instructor</TableHead>
                <TableHead>Batch manager</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredBatches.length > 0 ? (
                filteredBatches.map((batch) => (
                  <TableRow key={batch.id}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span>{batch.name}</span>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="outline" className="text-xs">DEFAULT</Badge>
                          <Badge variant="secondary" className="text-xs">
                            {batch.enrollments} Learner{batch.enrollments !== 1 ? 's' : ''}
                          </Badge>
                          <Badge variant="secondary" className="text-xs bg-blue-50 text-blue-600">UPCOMING</Badge>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{courseTitle}</TableCell>
                    <TableCell>{formatDate(batch.start_date)} - Ongoing</TableCell>
                    <TableCell>{courseTitle} (Admin)</TableCell>
                    <TableCell>{batch.manager || "Not assigned"}</TableCell>
                    <TableCell className="text-right">
                      <button className="text-gray-500">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="1"></circle>
                          <circle cx="19" cy="12" r="1"></circle>
                          <circle cx="5" cy="12" r="1"></circle>
                        </svg>
                      </button>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8">
                    No batches found
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      <div className="flex items-center justify-between mt-4">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled>Previous</Button>
          <div className="flex">
            <Button variant="outline" size="sm" className="bg-blue-50 text-blue-600">1</Button>
          </div>
          <Button variant="outline" size="sm" disabled>Next</Button>
        </div>
        <div className="flex items-center">
          <select className="border rounded px-2 py-1 text-sm">
            <option>50 / page</option>
            <option>25 / page</option>
            <option>100 / page</option>
          </select>
        </div>
      </div>

      {/* Create Batch Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Create Batch</DialogTitle>
          </DialogHeader>
          <div className="text-sm text-gray-500 mb-4">
            Add some basic details to create your batch.
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    {/* Removed required prop and added asterisk to indicate required field */}
                    <FormLabel>Batch name *</FormLabel>
                    <FormControl>
                      <Input placeholder="Enter batch name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="course_id"
                  render={({ field }) => (
                    <FormItem>
                      {/* Removed required prop and added asterisk to indicate required field */}
                      <FormLabel>Course *</FormLabel>
                      <Select 
                        defaultValue={field.value} 
                        onValueChange={field.onChange}
                        disabled
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder={courseTitle} />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value={courseId}>{courseTitle}</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="curriculum_id"
                  render={({ field }) => (
                    <FormItem>
                      {/* Removed required prop and added asterisk to indicate required field */}
                      <FormLabel>Curriculum *</FormLabel>
                      <Select 
                        onValueChange={field.onChange}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Add Curriculum" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="default">Default Curriculum</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="start_date"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>Start date</FormLabel>
                      <Popover>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant="outline"
                              className={cn(
                                "pl-3 text-left font-normal",
                                !field.value && "text-muted-foreground"
                              )}
                            >
                              {field.value ? (
                                format(field.value, "PPP")
                              ) : (
                                <span>Start date</span>
                              )}
                              <Calendar className="ml-auto h-4 w-4 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0 pointer-events-auto" align="start">
                          <CalendarComponent
                            mode="single"
                            selected={field.value}
                            onSelect={field.onChange}
                            initialFocus
                            className="pointer-events-auto"
                          />
                        </PopoverContent>
                      </Popover>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="end_date"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>End date</FormLabel>
                      <Popover>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant="outline"
                              className={cn(
                                "pl-3 text-left font-normal",
                                !field.value && "text-muted-foreground"
                              )}
                            >
                              {field.value ? (
                                format(field.value, "PPP")
                              ) : (
                                <span>End date</span>
                              )}
                              <Calendar className="ml-auto h-4 w-4 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0 pointer-events-auto" align="start">
                          <CalendarComponent
                            mode="single"
                            selected={field.value}
                            onSelect={field.onChange}
                            initialFocus
                            className="pointer-events-auto"
                          />
                        </PopoverContent>
                      </Popover>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="batch_manager"
                  render={({ field }) => (
                    <FormItem>
                      {/* Removed required prop and added asterisk to indicate required field */}
                      <FormLabel>Batch manager *</FormLabel>
                      <Select 
                        onValueChange={field.onChange}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select the batch manager" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="admin">Admin</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="additional_manager"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Additional batch manager</FormLabel>
                      <Select 
                        onValueChange={field.onChange}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select the additional batch manager" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="manager2">Manager 2</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <DialogFooter>
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => setDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit">Create Batch</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
};
