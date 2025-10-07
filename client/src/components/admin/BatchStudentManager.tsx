import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Users, UserPlus, UserMinus, Search, Mail, Phone, Calendar } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";

interface BatchStudentManagerProps {
  batchId: string;
  batchTitle: string;
  maxStudents: number;
  currentStudentCount: number;
}

interface Student {
  _id: string;
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  enrollment_date?: string;
  payment_status?: 'paid' | 'pending' | 'failed';
}

const addStudentFormSchema = z.object({
  studentId: z.string().min(1, "Please select a student"),
});

type AddStudentFormValues = z.infer<typeof addStudentFormSchema>;

export const BatchStudentManager = ({ batchId, batchTitle, maxStudents, currentStudentCount }: BatchStudentManagerProps) => {
  const [students, setStudents] = useState<Student[]>([]);
  const [availableStudents, setAvailableStudents] = useState<Student[]>([]);
  const [openModal, setOpenModal] = useState<"add" | "remove" | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const form = useForm<AddStudentFormValues>({
    resolver: zodResolver(addStudentFormSchema),
    defaultValues: {
      studentId: "",
    },
  });

  // Load students on mount
  useEffect(() => {
    fetchBatchStudents();
    fetchAvailableStudents();
  }, [batchId]);

  const fetchBatchStudents = async () => {
    try {
      // TODO: Replace with actual API call to get batch students
      console.log("Fetching students for batch:", batchId);
      // Placeholder: Set empty array for now
      setStudents([]);
    } catch (error) {
      console.error("Error fetching batch students:", error);
      toast.error("Failed to load batch students");
    }
  };

  const fetchAvailableStudents = async () => {
    try {
      // TODO: Replace with actual API call to get available students
      console.log("Fetching available students");
      // Placeholder: Set empty array for now
      setAvailableStudents([]);
    } catch (error) {
      console.error("Error fetching available students:", error);
      toast.error("Failed to load available students");
    }
  };

  const handleAddStudent = () => {
    form.reset({ studentId: "" });
    setOpenModal("add");
  };

  const handleRemoveConfirm = (student: Student) => {
    setSelectedStudent(student);
    setOpenModal("remove");
  };

  const onSubmitAddStudent = async (values: AddStudentFormValues) => {
    try {
      setIsLoading(true);

      if (!values.studentId) {
        toast.error("Please select a student");
        return;
      }

      // Check if batch is full
      if (currentStudentCount >= maxStudents) {
        toast.error(`Batch is full (${maxStudents} students maximum)`);
        return;
      }

      // TODO: Replace with actual API call to add student to batch
      console.log("Adding student to batch:", { batchId, studentId: values.studentId });
      
      // Placeholder success
      toast.success("Student added to batch successfully");
      setOpenModal(null);
      fetchBatchStudents();
      
    } catch (error) {
      toast.error("Error adding student to batch");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRemoveStudent = async () => {
    if (!selectedStudent) return;

    try {
      setIsLoading(true);
      
      // TODO: Replace with actual API call to remove student from batch
      console.log("Removing student from batch:", { batchId, studentId: selectedStudent._id });
      
      // Placeholder success
      toast.success("Student removed from batch successfully");
      setOpenModal(null);
      fetchBatchStudents();
      
    } catch (error) {
      toast.error("Error removing student from batch");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  // Filter students based on search term
  const filteredStudents = students.filter(student => {
    const searchLower = searchTerm.toLowerCase();
    return (
      student.first_name.toLowerCase().includes(searchLower) ||
      student.last_name.toLowerCase().includes(searchLower) ||
      student.email.toLowerCase().includes(searchLower)
    );
  });

  const availableSlots = maxStudents - currentStudentCount;
  const isFullBatch = currentStudentCount >= maxStudents;

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
          <div>
            <CardTitle>Batch Students</CardTitle>
            <CardDescription>
              Manage students enrolled in {batchTitle}
            </CardDescription>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-sm text-muted-foreground">
              <Badge variant={isFullBatch ? "destructive" : "secondary"}>
                {currentStudentCount}/{maxStudents} students
              </Badge>
              {!isFullBatch && (
                <span className="ml-2">{availableSlots} slots available</span>
              )}
            </div>
            <Button 
              onClick={handleAddStudent} 
              size="sm" 
              disabled={isFullBatch}
            >
              <UserPlus className="mr-2 h-4 w-4" />
              Add Student
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {/* Search Bar */}
        <div className="mb-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
            <Input
              placeholder="Search students by name or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Users className="mx-auto h-12 w-12 mb-4 opacity-50" />
            <p>{searchTerm ? "No students found matching your search" : "No students enrolled yet"}</p>
            <p className="text-sm mt-2">
              {searchTerm ? "Try adjusting your search terms" : "Click 'Add Student' to enroll students in this batch"}
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Enrollment Date</TableHead>
                <TableHead>Payment Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredStudents.map((student) => (
                <TableRow key={student._id || student.id}>
                  <TableCell className="font-medium">
                    {student.first_name} {student.last_name}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Mail className="h-3 w-3 text-muted-foreground" />
                      {student.email}
                    </div>
                  </TableCell>
                  <TableCell>
                    {student.phone ? (
                      <div className="flex items-center gap-1">
                        <Phone className="h-3 w-3 text-muted-foreground" />
                        {student.phone}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {student.enrollment_date ? (
                      <div className="flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-muted-foreground" />
                        {new Date(student.enrollment_date).toLocaleDateString()}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        student.payment_status === "paid"
                          ? "default"
                          : student.payment_status === "pending"
                          ? "secondary"
                          : "destructive"
                      }
                    >
                      {student.payment_status || "Unknown"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-red-500 hover:text-red-600"
                      onClick={() => handleRemoveConfirm(student)}
                    >
                      <UserMinus className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      {/* Add Student Dialog */}
      <Dialog open={openModal === "add"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Add Student to Batch</DialogTitle>
            <DialogDescription>
              Select a student to enroll in {batchTitle}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmitAddStudent)} className="space-y-4">
              <FormField
                control={form.control}
                name="studentId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Student</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a student" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {availableStudents.length === 0 ? (
                          <SelectItem value="no-students" disabled>
                            No available students
                          </SelectItem>
                        ) : (
                          availableStudents.map((student) => (
                            <SelectItem key={student._id || student.id} value={student._id || student.id}>
                              <div className="flex flex-col">
                                <span className="font-medium">
                                  {student.first_name} {student.last_name}
                                </span>
                                <span className="text-sm text-muted-foreground">
                                  {student.email}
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

              <div className="bg-muted p-4 rounded-md">
                <div className="flex justify-between items-center text-sm">
                  <span>Current Enrollment:</span>
                  <span className="font-medium">{currentStudentCount}/{maxStudents}</span>
                </div>
                <div className="flex justify-between items-center text-sm mt-1">
                  <span>Available Slots:</span>
                  <span className={`font-medium ${availableSlots <= 5 ? 'text-orange-600' : 'text-green-600'}`}>
                    {availableSlots}
                  </span>
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => setOpenModal(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isLoading || isFullBatch}>
                  {isLoading ? "Adding..." : "Add Student"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Remove Student Confirmation Dialog */}
      <Dialog open={openModal === "remove"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove Student</DialogTitle>
            <DialogDescription>
              Are you sure you want to remove this student from the batch? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            {selectedStudent && (
              <div className="bg-muted p-4 rounded-md">
                <div className="space-y-2">
                  <p className="font-medium">
                    {selectedStudent.first_name} {selectedStudent.last_name}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {selectedStudent.email}
                  </p>
                  {selectedStudent.payment_status && (
                    <Badge
                      variant={
                        selectedStudent.payment_status === "paid"
                          ? "default"
                          : selectedStudent.payment_status === "pending"
                          ? "secondary"
                          : "destructive"
                      }
                    >
                      Payment: {selectedStudent.payment_status}
                    </Badge>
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
              onClick={handleRemoveStudent}
              disabled={isLoading}
            >
              {isLoading ? "Removing..." : "Remove Student"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
};
