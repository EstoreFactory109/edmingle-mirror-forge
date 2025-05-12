
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { CalendarIcon, User, Users } from "lucide-react";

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
  courseId?: string;
}

interface BatchFormData {
  name: string;
  start_date: Date | undefined;
  end_date: Date | undefined;
  manager: string;
}

export const BatchesTab = ({ batches, courseTitle, courseId }: BatchesTabProps) => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  
  const form = useForm<BatchFormData>({
    defaultValues: {
      name: "",
      manager: "admin",
      start_date: undefined,
      end_date: undefined
    }
  });
  
  const handleCreateBatch = async (data: BatchFormData) => {
    if (!courseId) {
      toast.error("Course ID is missing");
      return;
    }
    
    setIsLoading(true);
    
    try {
      // Convert dates to ISO string format
      const startDateStr = data.start_date ? data.start_date.toISOString().split('T')[0] : null;
      const endDateStr = data.end_date ? data.end_date.toISOString().split('T')[0] : null;
      
      const { data: newBatch, error } = await supabase
        .from('batches')
        .insert([
          {
            title: data.name,
            course_id: courseId,
            start_date: startDateStr,
            end_date: endDateStr || startDateStr, // Default to start date if end date is not provided
            max_students: 30 // Default value
          }
        ])
        .select();
      
      if (error) {
        throw error;
      }
      
      toast.success("Batch created successfully");
      setIsDialogOpen(false);
      form.reset();
      
      // In a real app, you might want to refresh the batches list here
    } catch (error) {
      console.error("Error creating batch:", error);
      toast.error("Failed to create batch");
    } finally {
      setIsLoading(false);
    }
  };
  
  const filteredBatches = batches.filter(batch => 
    batch.name.toLowerCase().includes(searchTerm.toLowerCase())
  );
  
  return (
    <>
      <div className="flex justify-between items-center mb-4">
        <div className="text-sm">Active Batches <span className="ml-2 bg-gray-200 px-2 py-1 rounded">{batches.length}</span></div>
        <div className="flex gap-4">
          <Input 
            className="w-64" 
            placeholder="Search by batch name..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <Button onClick={() => setIsDialogOpen(true)}>+ Create Batch</Button>
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Batch name</TableHead>
            <TableHead>Course</TableHead>
            <TableHead>Duration</TableHead>
            <TableHead>Subject & Instructor</TableHead>
            <TableHead>Batch manager</TableHead>
            <TableHead className="w-24">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filteredBatches.length > 0 ? (
            filteredBatches.map((batch) => (
              <TableRow key={batch.id}>
                <TableCell>
                  <div>
                    {batch.name}
                    <div className="flex items-center text-xs mt-1">
                      <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded mr-2">DEFAULT</span>
                      <span className="flex items-center text-gray-500">
                        <Users className="h-3 w-3 mr-1" />
                        {batch.enrollments} Learners
                      </span>
                    </div>
                  </div>
                </TableCell>
                <TableCell>{courseTitle}</TableCell>
                <TableCell>{batch.start_date ? format(new Date(batch.start_date), 'MMM d, yyyy') : "Not set"}</TableCell>
                <TableCell>Instructor Name</TableCell>
                <TableCell>{batch.manager || "Admin"}</TableCell>
                <TableCell>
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
      
      {/* Create Batch Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle>Create Batch</DialogTitle>
            <p className="text-sm text-gray-500">
              Add some basic details to create your batch.
            </p>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreateBatch)} className="space-y-6">
              <div className="space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  rules={{ required: "Batch name is required" }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="after:content-['*'] after:ml-0.5 after:text-red-500">
                        Batch name
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="Enter batch name" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                
                <div className="grid grid-cols-2 gap-6">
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
                                variant={"outline"}
                                className={`pl-3 text-left font-normal ${!field.value ? "text-muted-foreground" : ""}`}
                              >
                                {field.value ? (
                                  format(field.value, "PPP")
                                ) : (
                                  <span>Start date</span>
                                )}
                                <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={field.value}
                              onSelect={field.onChange}
                              disabled={(date) =>
                                date < new Date()
                              }
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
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
                                variant={"outline"}
                                className={`pl-3 text-left font-normal ${!field.value ? "text-muted-foreground" : ""}`}
                              >
                                {field.value ? (
                                  format(field.value, "PPP")
                                ) : (
                                  <span>End date</span>
                                )}
                                <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={field.value}
                              onSelect={field.onChange}
                              disabled={(date) =>
                                form.watch('start_date') && date < form.watch('start_date')
                              }
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </FormItem>
                    )}
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="manager"
                    rules={{ required: "Batch manager is required" }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="after:content-['*'] after:ml-0.5 after:text-red-500">
                          Batch manager
                        </FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          defaultValue={field.value}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select the batch manager" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="admin">Admin</SelectItem>
                            <SelectItem value="instructor1">Instructor 1</SelectItem>
                            <SelectItem value="instructor2">Instructor 2</SelectItem>
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )}
                  />
                  
                  <FormItem>
                    <FormLabel>Additional batch manager</FormLabel>
                    <Select>
                      <SelectTrigger>
                        <SelectValue placeholder="Select the additional batch manager" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">Admin</SelectItem>
                        <SelectItem value="instructor1">Instructor 1</SelectItem>
                        <SelectItem value="instructor2">Instructor 2</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                </div>
              </div>

              <DialogFooter>
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => setIsDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  disabled={isLoading || !form.formState.isDirty}
                >
                  Create Batch
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
};
