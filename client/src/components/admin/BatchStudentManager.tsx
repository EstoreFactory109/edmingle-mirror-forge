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
import { API_BASE_URL } from "@/lib/api-config";
import { getAccessToken } from "@/lib/utils";

interface BatchStudentManagerProps {
  batchId: string;
  batchTitle: string;
  maxStudents: number;
  currentStudentCount: number;
  courseId: string;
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
  expire_date?: string | null;
  is_expired?: boolean;
}

const addStudentFormSchema = z.object({
  studentId: z.string().min(1, "Please select a student"),
});

type AddStudentFormValues = z.infer<typeof addStudentFormSchema>;

export const BatchStudentManager = ({ batchId, batchTitle, maxStudents, currentStudentCount, courseId }: BatchStudentManagerProps) => {
  console.log("BatchStudentManager props:", { batchId, batchTitle, maxStudents, currentStudentCount, courseId });
  
  // Early return if batchId is invalid
  if (!batchId || batchId === 'undefined' || batchId === 'null') {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="text-center text-muted-foreground">
            <Users className="mx-auto h-12 w-12 mb-4 opacity-50" />
            <p>Cannot load students - invalid batch ID</p>
            <p className="text-sm mt-2">Batch ID: {String(batchId)}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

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
      // Get batch details including populated students
      const batchResponse = await fetch(`${API_BASE_URL}/batch/batch-by-id/${batchId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        credentials: 'include'
      });

      if (!batchResponse.ok) {
        setStudents([]);
        return;
      }

      const batchData = await batchResponse.json();
      const batch = batchData.data?.batch;
      
      if (batch?.students && Array.isArray(batch.students)) {
        // Map students data to expected format including expiration info
        const studentsWithDetails = batch.students.map((studentData: any) => ({
          _id: studentData._id || studentData.id,
          id: studentData._id || studentData.id,
          first_name: studentData.first_name || 'Unknown',
          last_name: studentData.last_name || '',
          email: studentData.email || 'N/A',
          phone: studentData.phone,
          payment_status: 'paid' as const,
          expire_date: studentData.expire_date || null,
          is_expired: studentData.is_expired || false
        }));
        
        setStudents(studentsWithDetails);
      } else {
        setStudents([]);
      }
    } catch (error) {
      console.error("Error fetching batch students:", error);
      toast.error("Failed to load batch students");
      setStudents([]);
    }
  };

  const fetchAvailableStudents = async () => {
    try {
      if (!courseId) {
        setAvailableStudents([]);
        return;
      }

      // Get available students for this course
      const studentsResponse = await fetch(`${API_BASE_URL}/batch/available-students/${courseId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        credentials: 'include'
      });

      if (!studentsResponse.ok) {
        const errorText = await studentsResponse.text();
        throw new Error(`Failed to fetch available students: ${studentsResponse.status} ${errorText}`);
      }

      const studentsData = await studentsResponse.json();
      const students = studentsData.data?.students || [];
      setAvailableStudents(students);
    } catch (error) {
      console.error("Error fetching available students:", error);
      toast.error("Failed to load available students");
      setAvailableStudents([]);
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

      // Find the selected student from available students
      const student = availableStudents.find(s => s._id === values.studentId || s.id === values.studentId);
      if (!student) {
        toast.error("Selected student not found");
        return;
      }


      // First get current batch data to get existing students
      const batchResponse = await fetch(`${API_BASE_URL}/batch/batch-by-id/${batchId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        credentials: 'include'
      });

      if (!batchResponse.ok) {
        throw new Error('Failed to fetch current batch data');
      }

      const batchData = await batchResponse.json();
      const currentBatch = batchData.data?.batch;
      
      if (!currentBatch) {
        throw new Error('Batch data not found');
      }

      // Add the selected student to the students array
      const currentStudents = currentBatch.students || [];
      const updatedStudents = [...currentStudents, values.studentId];

      // Update the batch with the new student
      const updateResponse = await fetch(`${API_BASE_URL}/batch/update-batch/${batchId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          students: updatedStudents
        })
      });

      if (!updateResponse.ok) {
        const errorText = await updateResponse.text();
        throw new Error(`Failed to update batch: ${errorText}`);
      }

      toast.success(`${student.first_name} ${student.last_name} added to batch successfully!`);
      
      // Refresh data to show updated lists
      await fetchBatchStudents();
      await fetchAvailableStudents();
      
      // Close modal and reset form
      setOpenModal(null);
      form.reset({ studentId: "" });
      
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
      
      // First get current batch data to get existing students
      const batchResponse = await fetch(`${API_BASE_URL}/batch/batch-by-id/${batchId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        credentials: 'include'
      });

      if (!batchResponse.ok) {
        throw new Error('Failed to fetch current batch data');
      }

      const batchData = await batchResponse.json();
      const currentBatch = batchData.data?.batch;
      
      if (!currentBatch) {
        throw new Error('Batch data not found');
      }

      // Remove the selected student from the students array
      const currentStudents = currentBatch.students || [];
      
      // Handle both cases: if students is an array of IDs or an array of student objects
      let studentIds: string[] = [];
      
      if (currentStudents.length > 0) {
        // Check if the first element is an object (student object) or a string (student ID)
        if (typeof currentStudents[0] === 'object' && currentStudents[0]._id) {
          // It's an array of student objects, extract the IDs
          studentIds = currentStudents.map((student: any) => student._id.toString());
        } else {
          // It's an array of student IDs
          studentIds = currentStudents.map((id: any) => id.toString());
        }
      }
      
      // Remove the selected student ID from the array
      const updatedStudentIds = studentIds.filter((studentId: string) => {
        const selectedIdStr = selectedStudent._id.toString();
        return studentId !== selectedIdStr;
      });

      // Update the batch with the updated students list
      const updateResponse = await fetch(`${API_BASE_URL}/batch/update-batch/${batchId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          students: updatedStudentIds
        })
      });

      if (!updateResponse.ok) {
        const errorText = await updateResponse.text();
        throw new Error(`Failed to remove student: ${updateResponse.status} ${errorText}`);
      }
      
      toast.success(`${selectedStudent.first_name} ${selectedStudent.last_name} removed from batch successfully!`);
      
      // Refresh data
      await fetchBatchStudents();
      await fetchAvailableStudents();
      
      // Close modal
      setOpenModal(null);
      setSelectedStudent(null);
      
    } catch (error) {
      console.error("Error removing student from batch:", error);
      toast.error("Failed to remove student from batch");
    } finally {
      setIsLoading(false);
    }
  };

  // Filter students based on search term
  const filteredStudents = students.filter((student) =>
    `${student.first_name} ${student.last_name} ${student.email}`
      .toLowerCase()
      .includes(searchTerm.toLowerCase())
  );

  const availableSlots = maxStudents - currentStudentCount;
  const isFullBatch = availableSlots <= 0;

  return (
    <>
      <Card className="flex flex-col h-full">
        <CardHeader className="flex-shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Batch Students ({students.length}/{maxStudents})
              </CardTitle>
              <CardDescription>
                Manage student enrollments for {batchTitle}
              </CardDescription>
            </div>
            <div className="flex flex-col items-end gap-2">
              <Button
                onClick={handleAddStudent}
                disabled={isFullBatch}
                className={`gap-2 ${isFullBatch ? 'opacity-50 cursor-not-allowed' : ''}`}
                title={isFullBatch ? 'Batch is full' : 'Add student to batch'}
              >
                <UserPlus className="mr-2 h-4 w-4" />
                Add Student
              </Button>
              {availableStudents.length === 0 && (
                <p className="text-xs text-gray-500 text-right max-w-xs">
                  No students available to add
                </p>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex-1 overflow-y-auto">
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
            <div className="overflow-y-auto overflow-x-hidden border rounded-md">
              <Table className="table-fixed w-full">
                <TableHeader className="sticky top-0 bg-white z-10">
                  <TableRow>
                    <TableHead className="w-[20%]">Student Name</TableHead>
                    <TableHead className="w-[30%]">Email</TableHead>
                    <TableHead className="w-[20%]">Phone</TableHead>
                    <TableHead className="w-[20%]">Status</TableHead>
                    <TableHead className="w-[10%] text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredStudents.map((student) => (
                    <TableRow 
                      key={student._id || student.id}
                      className={student.is_expired ? 'bg-red-50 hover:bg-red-100' : ''}
                    >
                    <TableCell className={`font-medium truncate ${student.is_expired ? 'text-red-700' : ''}`}>
                      {student.first_name} {student.last_name}
                    </TableCell>
                      <TableCell className="truncate">
                        <div className={`flex items-center gap-1 min-w-0 ${student.is_expired ? 'text-red-600' : ''}`}>
                          <Mail className={`h-3 w-3 flex-shrink-0 ${student.is_expired ? 'text-red-400' : 'text-muted-foreground'}`} />
                          <span className="truncate">{student.email}</span>
                        </div>
                      </TableCell>
                      <TableCell className="truncate">
                        {student.phone ? (
                          <div className={`flex items-center gap-1 min-w-0 ${student.is_expired ? 'text-red-600' : ''}`}>
                            <Phone className={`h-3 w-3 flex-shrink-0 ${student.is_expired ? 'text-red-400' : 'text-muted-foreground'}`} />
                            <span className="truncate">{student.phone}</span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {student.is_expired ? (
                          <Badge variant="destructive" className="whitespace-nowrap">
                            Expired
                          </Badge>
                        ) : (
                          <Badge className="bg-green-100 text-green-800 whitespace-nowrap">
                            Active
                          </Badge>
                        )}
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
            </div>
          )}
        </CardContent>
      </Card>

      {/* Enhanced Add Student Modal */}
      <Dialog open={openModal === "add"} onOpenChange={() => setOpenModal(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader className="space-y-4 pb-6">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-gradient-to-r from-blue-500 to-indigo-500 rounded-xl">
                <UserPlus className="h-7 w-7 text-white" />
              </div>
              <div>
                <DialogTitle className="text-2xl font-bold text-gray-900">
                  Add Student to Batch
                </DialogTitle>
                <DialogDescription className="text-gray-600 mt-1 text-base">
                  Select a paid student to enroll in <span className="font-semibold text-gray-800">{batchTitle}</span>
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Batch Status Card */}
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-5 border border-blue-200">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-gray-800">Batch Capacity</h3>
                <p className="text-xs text-gray-600 mt-1">Current enrollment overview</p>
              </div>
              <div className="text-right">
                <div className="text-3xl font-bold text-blue-600">{currentStudentCount}<span className="text-lg text-gray-400">/{maxStudents}</span></div>
                <p className={`text-sm font-medium ${maxStudents - currentStudentCount <= 5 ? 'text-orange-600' : 'text-green-600'}`}>
                  {maxStudents - currentStudentCount} spots remaining
                </p>
              </div>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
              <div 
                className="bg-gradient-to-r from-blue-500 to-indigo-500 h-3 rounded-full transition-all duration-500 ease-out" 
                style={{width: `${Math.min((currentStudentCount / maxStudents) * 100, 100)}%`}}
              ></div>
            </div>
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmitAddStudent)} className="space-y-6">
              <FormField
                control={form.control}
                name="studentId"
                render={({ field }) => (
                  <FormItem className="space-y-4">
                    <FormLabel className="text-lg font-semibold text-gray-800">
                      Select Student
                      {availableStudents.length > 0 && (
                        <span className="ml-2 text-sm text-gray-500 font-normal">
                          ({availableStudents.length} eligible)
                        </span>
                      )}
                    </FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="h-16 text-left border-2 hover:border-blue-300 focus:border-blue-500 transition-colors">
                          <SelectValue placeholder="🔍 Choose a student to add to this batch">
                            {field.value && availableStudents.find(s => (s._id || s.id) === field.value) && (
                              <div className="flex items-center gap-3">
                                {(() => {
                                  const selectedStudent = availableStudents.find(s => (s._id || s.id) === field.value);
                                  const isExpired = selectedStudent?.is_expired;
                                  return (
                                    <>
                                      <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                                        isExpired 
                                          ? 'bg-gradient-to-br from-red-400 via-red-500 to-red-600' 
                                          : 'bg-gradient-to-br from-blue-500 via-indigo-500 to-purple-500'
                                      }`}>
                                        <span className="text-sm font-bold text-white">
                                          {selectedStudent?.first_name.charAt(0).toUpperCase()}
                                          {selectedStudent?.last_name.charAt(0).toUpperCase()}
                                        </span>
                                      </div>
                                      <span className={`font-medium ${isExpired ? 'text-red-700' : 'text-gray-900'}`}>
                                        {selectedStudent?.first_name} {selectedStudent?.last_name}
                                      </span>
                                      {isExpired && (
                                        <Badge variant="destructive" className="bg-red-500 text-white text-xs px-2 py-0.5">
                                          Expired
                                        </Badge>
                                      )}
                                    </>
                                  );
                                })()}
                              </div>
                            )}
                          </SelectValue>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="max-h-96">
                        {availableStudents.length === 0 ? (
                          <div className="p-8 text-center">
                            <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                              <Users className="h-10 w-10 text-gray-400" />
                            </div>
                            <h4 className="font-semibold text-gray-900 mb-2">No Available Students</h4>
                            <p className="text-sm text-gray-500 max-w-xs mx-auto leading-relaxed mb-4">
                              No students are available to add to this batch. This could be because:
                            </p>
                            <ul className="text-xs text-gray-500 text-left max-w-sm mx-auto space-y-1">
                              <li>• No students have enrolled in this course yet</li>
                              <li>• Students haven't completed payment</li>
                              <li>• All enrolled students are already assigned to other batches</li>
                            </ul>
                          </div>
                        ) : (
                          <>
                            <div className="px-4 py-3 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-blue-100">
                              <div className="flex items-center justify-between">
                                <p className="text-sm font-semibold text-blue-800">
                                  💎 Eligible Students ({availableStudents.length})
                                </p>
                                <div className="flex items-center gap-2">
                                  {availableStudents.some(s => s.is_expired) && (
                                    <Badge className="bg-red-100 text-red-700 text-xs">
                                      ⚠️ {availableStudents.filter(s => s.is_expired).length} Expired
                                    </Badge>
                                  )}
                                  <Badge className="bg-green-100 text-green-700 text-xs">
                                    ✓ {availableStudents.filter(s => !s.is_expired).length} Active
                                  </Badge>
                                </div>
                              </div>
                            </div>
                            {availableStudents.map((student) => (
                              <SelectItem 
                                key={student._id || student.id} 
                                value={student._id || student.id}
                                className={`p-5 cursor-pointer border-b border-gray-50 last:border-b-0 transition-colors ${
                                  student.is_expired 
                                    ? 'bg-red-50 hover:bg-red-100 focus:bg-red-100' 
                                    : 'hover:bg-blue-50 focus:bg-blue-50'
                                }`}
                              >
                                <div className="flex items-center gap-4 w-full">
                                  <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 shadow-md ${
                                    student.is_expired 
                                      ? 'bg-gradient-to-br from-red-400 via-red-500 to-red-600' 
                                      : 'bg-gradient-to-br from-blue-500 via-indigo-500 to-purple-500'
                                  }`}>
                                    <span className="text-base font-bold text-white">
                                      {student.first_name.charAt(0).toUpperCase()}{student.last_name.charAt(0).toUpperCase()}
                                    </span>
                                  </div>
                                  <div className="flex flex-col min-w-0 flex-1">
                                    <span className={`font-bold truncate text-lg ${
                                      student.is_expired ? 'text-red-700' : 'text-gray-900'
                                    }`}>
                                      {student.first_name} {student.last_name}
                                    </span>
                                    <div className="flex items-center gap-2 mt-1">
                                      <Mail className={`h-4 w-4 ${student.is_expired ? 'text-red-400' : 'text-gray-400'}`} />
                                      <span className={`text-sm truncate ${student.is_expired ? 'text-red-600' : 'text-gray-600'}`}>
                                        {student.email}
                                      </span>
                                    </div>
                                    {student.phone && (
                                      <div className="flex items-center gap-2 mt-1">
                                        <Phone className={`h-4 w-4 ${student.is_expired ? 'text-red-400' : 'text-gray-400'}`} />
                                        <span className={`text-sm ${student.is_expired ? 'text-red-500' : 'text-gray-500'}`}>
                                          {student.phone}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex flex-col items-end gap-2">
                                    {student.is_expired ? (
                                      <>
                                        <Badge variant="destructive" className="bg-red-500 text-white text-sm font-medium px-3 py-1 shadow-sm">
                                          ⚠️ Package Expired
                                        </Badge>
                                        <span className="text-xs text-red-500 font-medium">
                                          Expired: {student.expire_date ? new Date(student.expire_date).toLocaleDateString() : 'N/A'}
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <Badge variant="secondary" className="bg-green-100 text-green-800 text-sm font-medium px-3 py-1 shadow-sm">
                                          ✅ Payment Confirmed
                                        </Badge>
                                        <span className="text-xs text-gray-500 font-medium">Ready for Assignment</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </SelectItem>
                            ))}
                          </>
                        )}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                    
                    {availableStudents.length > 0 && (
                      <div className="flex items-start gap-3 text-sm text-gray-600 bg-blue-50 p-4 rounded-lg border border-blue-200">
                        <div className="w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center flex-shrink-0">
                          <span className="text-white text-xs font-bold">💡</span>
                        </div>
                        <div>
                          <p className="font-medium">Payment Verification</p>
                          <p className="text-xs text-gray-500 mt-1">
                            Only students who have successfully completed payment for this course are shown here.
                          </p>
                        </div>
                      </div>
                    )}
                  </FormItem>
                )}
              />

              <DialogFooter className="flex gap-4 pt-6 border-t border-gray-200">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => setOpenModal(null)}
                  className="min-w-[120px] h-12 text-base"
                >
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  disabled={isLoading || availableStudents.length === 0 || !form.getValues().studentId}
                  className="min-w-[160px] h-12 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-base font-semibold shadow-lg"
                >
                  {isLoading ? (
                    <>
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-3"></div>
                      Adding Student...
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-5 w-5 mr-2" />
                      Add to Batch
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Remove Student Modal */}
      <Dialog open={openModal === "remove"} onOpenChange={() => setOpenModal(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <UserMinus className="h-5 w-5" />
              Remove Student
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to remove this student from the batch?
            </DialogDescription>
          </DialogHeader>

          {selectedStudent && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                  <span className="text-sm font-medium text-red-600">
                    {selectedStudent.first_name.charAt(0)}{selectedStudent.last_name.charAt(0)}
                  </span>
                </div>
                <div>
                  <p className="font-medium text-gray-900">
                    {selectedStudent.first_name} {selectedStudent.last_name}
                  </p>
                  <p className="text-sm text-gray-600">{selectedStudent.email}</p>
                </div>
              </div>
            </div>
          )}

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
    </>
  );
};