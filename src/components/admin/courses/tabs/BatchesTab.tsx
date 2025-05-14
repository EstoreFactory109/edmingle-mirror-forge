
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { CalendarIcon } from "lucide-react";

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

interface BatchFormData {
  title: string;
  start_date: Date;
  end_date: Date;
  max_students: number;
}

export const BatchesTab = ({ batches, courseTitle, courseId }: BatchesTabProps) => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm<BatchFormData>({
    defaultValues: {
      title: `${courseTitle} Batch ${batches.length + 1}`,
      start_date: new Date(),
      end_date: new Date(new Date().setMonth(new Date().getMonth() + 1)),
      max_students: 20
    }
  });

  const handleCreateBatch = async (data: BatchFormData) => {
    setIsLoading(true);
    
    try {
      // Format the dates for the database
      const formattedStartDate = format(data.start_date, 'yyyy-MM-dd');
      const formattedEndDate = format(data.end_date, 'yyyy-MM-dd');
      
      const { error } = await supabase
        .from('batches')
        .insert({
          course_id: courseId,
          title: data.title,
          start_date: formattedStartDate,
          end_date: formattedEndDate || formattedStartDate, // Fallback to start date if end date not provided
          max_students: data.max_students
        });
        
      if (error) {
        throw error;
      }
      
      toast.success("Batch created successfully");
      setIsDialogOpen(false);
      form.reset({
        title: `${courseTitle} Batch ${batches.length + 2}`,
        start_date: new Date(),
        end_date: new Date(new Date().setMonth(new Date().getMonth() + 1)),
        max_students: 20
      });
      
      // You would typically fetch the batches again here
      // or add this batch to the batches array
    } catch (error) {
      console.error("Error creating batch:", error);
      toast.error("Failed to create batch");
    } finally {
      setIsLoading(false);
    }
  };
  
  return (
    <>
      <div className="flex justify-between items-center mb-4">
        <div className="text-sm">All Batches <span className="ml-2 bg-gray-200 px-2 py-1 rounded">{batches.length}</span></div>
        <Button onClick={() => setIsDialogOpen(true)}>+ Add Batch</Button>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-16">Sr.</TableHead>
            <TableHead>Batch</TableHead>
            <TableHead>Manager</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Start Date</TableHead>
            <TableHead>Enrollments</TableHead>
            <TableHead className="w-24">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {batches.length > 0 ? (
            batches.map((batch, index) => (
              <TableRow key={batch.id}>
                <TableCell>{index + 1}</TableCell>
                <TableCell>{batch.name}</TableCell>
                <TableCell>{batch.manager || "Not assigned"}</TableCell>
                <TableCell>
                  <span className={`px-2 py-1 rounded text-xs ${
                    batch.status === "Active" ? "bg-green-100 text-green-800" : 
                    batch.status === "Upcoming" ? "bg-blue-100 text-blue-800" : 
                    "bg-gray-100 text-gray-800"
                  }`}>
                    {batch.status}
                  </span>
                </TableCell>
                <TableCell>{batch.start_date ? new Date(batch.start_date).toLocaleDateString() : "Not set"}</TableCell>
                <TableCell>{batch.enrollments}</TableCell>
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
              <TableCell colSpan={7} className="text-center py-8">
                No batches found
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      
      {/* Add Batch Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle>Add Batch</DialogTitle>
            <p className="text-sm text-gray-500">
              Configure a new batch for {courseTitle}
            </p>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreateBatch)} className="space-y-6">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Batch Title</FormLabel>
                    <FormControl>
                      <Input placeholder="Enter batch title" {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
              
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="start_date"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>Start Date</FormLabel>
                      <Popover>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant={"outline"}
                              className={cn(
                                "pl-3 text-left font-normal",
                                !field.value && "text-muted-foreground"
                              )}
                            >
                              {field.value ? (
                                format(field.value, "PPP")
                              ) : (
                                <span>Pick a date</span>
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
                            disabled={(date) => date < new Date()}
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
                  name="end_date"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>End Date</FormLabel>
                      <Popover>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant={"outline"}
                              className={cn(
                                "pl-3 text-left font-normal",
                                !field.value && "text-muted-foreground"
                              )}
                            >
                              {field.value ? (
                                format(field.value, "PPP")
                              ) : (
                                <span>Pick a date</span>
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
                              date < form.getValues('start_date') || 
                              date < new Date()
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
                name="max_students"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Maximum Students</FormLabel>
                    <FormControl>
                      <Input 
                        type="number" 
                        placeholder="Enter maximum students" 
                        {...field}
                        onChange={(e) => field.onChange(Number(e.target.value))}
                        min={1}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />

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
                  disabled={isLoading}
                >
                  {isLoading ? "Creating..." : "Create Batch"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
};
