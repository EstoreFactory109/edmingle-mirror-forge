import { useState, useEffect, useCallback } from "react";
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
import { 
  Calendar, 
  Search, 
  Plus, 
  Users, 
  Pencil, 
  Trash2,
  X,
  MoreVertical,
  Check,
  Clock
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { CalendarIcon } from "lucide-react";
import { format } from "date-fns";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { Checkbox } from "@/components/ui/checkbox";
import SubBatchService, { SubBatch, CreateSubBatchRequest, UpdateSubBatchRequest } from "@/services/SubBatchService";
import BatchService from "@/services/BatchService";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api-config";
import { useAppSelector } from "@/store/hooks";

// Form schema for subBatch creation and editing
const subBatchFormSchema = z.object({
  batchId: z.string().min(1, "Batch is required"),
  startDate: z.date(),
  endDate: z.date(),
  studentId: z.array(z.string()).min(1, "At least one student is required"),
}).refine((data) => data.endDate > data.startDate, {
  message: "End date must be after start date",
  path: ["endDate"],
});

type SubBatchFormValues = z.infer<typeof subBatchFormSchema>;

interface Batch {
  _id: string;
  id: string;
  title: string;
  course_id?: any;
}

interface Student {
  _id: string;
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
}

const SubBatchPage = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [subBatches, setSubBatches] = useState<SubBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [openModal, setOpenModal] = useState<"create" | "edit" | "delete" | null>(null);
  const [selectedSubBatch, setSelectedSubBatch] = useState<SubBatch | null>(null);
  const [schedulePopupOpen, setSchedulePopupOpen] = useState(false);
  const [selectedSubBatchForSchedule, setSelectedSubBatchForSchedule] = useState<SubBatch | null>(null);
  
  // Get user from Redux store for access token
  const user = useAppSelector((state) => state.user.user);
  
  // Batch search state
  const [batchSearchQuery, setBatchSearchQuery] = useState("");
  const [batchSearchResults, setBatchSearchResults] = useState<Batch[]>([]);
  const [showBatchSearchResults, setShowBatchSearchResults] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState<Batch | null>(null);
  const [allBatches, setAllBatches] = useState<Batch[]>([]);
  const [batchSearchOpen, setBatchSearchOpen] = useState(false);

  // Student search state
  const [studentSearchQuery, setStudentSearchQuery] = useState("");
  const [studentSearchResults, setStudentSearchResults] = useState<Student[]>([]);
  const [showStudentSearchResults, setShowStudentSearchResults] = useState(false);
  const [selectedStudents, setSelectedStudents] = useState<Student[]>([]);
  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [studentSearchOpen, setStudentSearchOpen] = useState(false);

  const form = useForm<SubBatchFormValues>({
    resolver: zodResolver(subBatchFormSchema),
    defaultValues: {
      batchId: "",
      startDate: new Date(),
      endDate: new Date(new Date().setMonth(new Date().getMonth() + 1)),
      studentId: [],
    },
  });

  // Fetch all batches
  const fetchAllBatches = async () => {
    try {
      const response = await BatchService.getAllBatches();
      if (response.success && response.data) {
        const batches = Array.isArray(response.data) ? response.data : (response.data as any).batches || [];
        setAllBatches(batches.map((b: any) => ({
          _id: b._id || b.id,
          id: b._id || b.id,
          title: b.title,
          course_id: b.course_id,
        })));
      }
    } catch (error) {
      console.error("Error fetching batches:", error);
    }
  };

  // Fetch all students
  const fetchAllStudents = useCallback(async () => {
    if (!user?.accessToken) {
      console.warn("No access token available for fetching students");
      return;
    }
    
    try {
      let allStudentsData: Student[] = [];
      let nextToken: string | null = null;
      let hasMore = true;
      const maxIterations = 100; // Safety limit
      let iterations = 0;

      // Fetch all students in batches using pagination
      while (hasMore && iterations < maxIterations) {
        const url = nextToken 
          ? `${API_BASE_URL}${API_ENDPOINTS.student.getAll}?nextToken=${nextToken}`
          : `${API_BASE_URL}${API_ENDPOINTS.student.getAll}?reset=true`;
        
        const response = await fetch(url, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${user.accessToken}`,
            'Content-Type': 'application/json'
          },
          credentials: 'include'
        });

        if (!response.ok) {
          throw new Error('Failed to fetch students');
        }

        const data = await response.json();
        const students = data.data?.students || [];
        
        // Map students to our Student interface
        const mappedStudents = students.map((s: any) => ({
          _id: s._id || s.id,
          id: s._id || s.id,
          first_name: s.first_name || '',
          last_name: s.last_name || '',
          email: s.email || '',
          phone: s.phone || '',
        }));
        
        allStudentsData = [...allStudentsData, ...mappedStudents];
        
        nextToken = data.data?.nextToken || null;
        hasMore = !!nextToken && students.length > 0;
        iterations++;
      }

      setAllStudents(allStudentsData);
      console.log(`Fetched ${allStudentsData.length} students`);
    } catch (error) {
      console.error("Error fetching students:", error);
      toast.error("Failed to load students. Please refresh the page.");
    }
  }, [user?.accessToken]);

  // Fetch subBatches
  const fetchSubBatches = async () => {
    try {
      setLoading(true);
      const response = await SubBatchService.getAllSubBatches();
      if (response.success && response.data) {
        const data = Array.isArray(response.data) ? response.data : (response.data as any).subBatches || [];
        setSubBatches(data);
      } else {
        toast.error(response.message || "Failed to fetch subBatches");
      }
    } catch (error) {
      console.error("Error fetching subBatches:", error);
      toast.error("Error fetching subBatches");
    } finally {
      setLoading(false);
    }
  };

  // Load data on component mount
  useEffect(() => {
    fetchSubBatches();
    fetchAllBatches();
  }, []);

  // Fetch students when user token is available
  useEffect(() => {
    if (user?.accessToken) {
      fetchAllStudents();
    }
  }, [user?.accessToken, fetchAllStudents]);

  // Batch search function
  const searchBatches = useCallback(() => {
    const query = batchSearchQuery.trim().toLowerCase();
    
    let filteredBatches: Batch[];
    if (!query) {
      // Show all batches when no query
      filteredBatches = allBatches;
    } else {
      filteredBatches = allBatches.filter(batch => {
        const title = (batch.title || '').toLowerCase();
        return title.includes(query);
      });
    }

    setBatchSearchResults(filteredBatches);
    setShowBatchSearchResults(true);
  }, [batchSearchQuery, allBatches]);

  useEffect(() => {
    if (allBatches.length === 0) return;
    
    const timeoutId = setTimeout(() => {
      searchBatches();
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [batchSearchQuery, allBatches, searchBatches]);

  // Student search function
  const searchStudents = useCallback(() => {
    const query = studentSearchQuery.trim().toLowerCase();
    
    let filteredStudents: Student[];
    if (!query) {
      // Show all students when no query
      filteredStudents = allStudents;
    } else {
      filteredStudents = allStudents.filter(student => {
        const name = `${student.first_name} ${student.last_name}`.toLowerCase();
        const email = (student.email || '').toLowerCase();
        return name.includes(query) || email.includes(query);
      });
    }

    setStudentSearchResults(filteredStudents);
    setShowStudentSearchResults(true);
  }, [studentSearchQuery, allStudents]);

  useEffect(() => {
    if (allStudents.length === 0) return;
    
    const timeoutId = setTimeout(() => {
      searchStudents();
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [studentSearchQuery, allStudents, searchStudents]);

  // Filter subBatches based on search term
  const filteredSubBatches = subBatches.filter((subBatch) => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    const batchTitle = (subBatch.batchId as any)?.title || '';
    const studentNames = Array.isArray(subBatch.studentId) 
      ? subBatch.studentId.map((s: any) => `${s.first_name || ''} ${s.last_name || ''}`).join(' ')
      : '';
    return batchTitle.toLowerCase().includes(search) || studentNames.toLowerCase().includes(search);
  });

  // Pagination
  const {
    currentPage,
    totalPages,
    paginatedData: paginatedSubBatches,
    goToPage,
    canGoNext,
    canGoPrevious,
    startIndex,
    endIndex,
    totalItems,
  } = usePagination({ data: filteredSubBatches, itemsPerPage: 10 });

  // Format date helper
  const formatDate = (date: string | Date) => {
    if (!date) return "N/A";
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    return format(dateObj, "MMM dd, yyyy");
  };

  // Helper function for time formatting
  const formatTime = (time: string) => {
    if (!time) return "";
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes}${ampm}`;
  };

  // Handle view schedule
  const handleViewSchedule = (subBatch: SubBatch) => {
    setSelectedSubBatchForSchedule(subBatch);
    setSchedulePopupOpen(true);
  };

  // Handle create subBatch
  const handleCreateSubBatch = () => {
    setSelectedSubBatch(null);
    setSelectedBatch(null);
    setSelectedStudents([]);
    form.reset({
      batchId: "",
      startDate: new Date(),
      endDate: new Date(new Date().setMonth(new Date().getMonth() + 1)),
      studentId: [],
    });
    setOpenModal("create");
  };

  // Handle edit subBatch
  const handleEditSubBatch = (subBatch: SubBatch) => {
    setSelectedSubBatch(subBatch);
    const batch = subBatch.batchId as any;
    if (batch && batch._id) {
      setSelectedBatch({
        _id: batch._id,
        id: batch._id,
        title: batch.title || '',
        course_id: batch.course_id,
      });
      setBatchSearchQuery(batch.title || '');
    }
    
    const students = Array.isArray(subBatch.studentId) ? subBatch.studentId : [];
    setSelectedStudents(students.map((s: any) => ({
      _id: s._id || s.id || s,
      id: s._id || s.id || s,
      first_name: s.first_name || '',
      last_name: s.last_name || '',
      email: s.email || '',
      phone: s.phone || '',
    })));

    form.reset({
      batchId: batch?._id || '',
      startDate: subBatch.startDate ? (typeof subBatch.startDate === 'string' ? new Date(subBatch.startDate) : subBatch.startDate) : new Date(),
      endDate: subBatch.endDate ? (typeof subBatch.endDate === 'string' ? new Date(subBatch.endDate) : subBatch.endDate) : new Date(),
      studentId: students.map((s: any) => s._id || s.id || s),
    });
    setOpenModal("edit");
  };

  // Handle delete subBatch
  const handleDeleteSubBatch = async (subBatch: SubBatch) => {
    try {
      const id = (subBatch as any)._id || subBatch.id;
      if (!id) {
        toast.error("Invalid subBatch ID");
        return;
      }

      const response = await SubBatchService.deleteSubBatch(id);
      if (response.success) {
        toast.success("SubBatch deleted successfully");
        fetchSubBatches();
      } else {
        toast.error(response.message || "Failed to delete subBatch");
      }
    } catch (error) {
      console.error("Error deleting subBatch:", error);
      toast.error("Error deleting subBatch");
    }
    setOpenModal(null);
  };

  // Handle batch select
  const handleBatchSelect = (batch: Batch) => {
    setSelectedBatch(batch);
    setBatchSearchQuery(batch.title);
    setShowBatchSearchResults(false);
    setBatchSearchOpen(false);
    form.setValue("batchId", batch._id || batch.id);
  };

  // Handle student toggle
  const handleStudentToggle = (student: Student) => {
    const isSelected = selectedStudents.some(s => s._id === student._id);
    let newSelected: Student[];
    
    if (isSelected) {
      newSelected = selectedStudents.filter(s => s._id !== student._id);
    } else {
      newSelected = [...selectedStudents, student];
    }
    
    setSelectedStudents(newSelected);
    form.setValue("studentId", newSelected.map(s => s._id || s.id));
  };

  // Form submission
  const onSubmitSubBatch = async (values: SubBatchFormValues) => {
    try {
      setLoading(true);

      const formatDateForAPI = (date: Date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };

      const subBatchData: CreateSubBatchRequest | UpdateSubBatchRequest = {
        batchId: values.batchId,
        startDate: formatDateForAPI(values.startDate),
        endDate: formatDateForAPI(values.endDate),
        studentId: values.studentId,
      };

      let result;
      if (openModal === "create") {
        result = await SubBatchService.createSubBatch(subBatchData as CreateSubBatchRequest);
      } else if (openModal === "edit" && selectedSubBatch) {
        const id = (selectedSubBatch as any)._id || selectedSubBatch.id;
        result = await SubBatchService.updateSubBatch(id, subBatchData as UpdateSubBatchRequest);
      }

      if (result && result.success) {
        toast.success(openModal === "create" ? "SubBatch created successfully" : "SubBatch updated successfully");
        setOpenModal(null);
        fetchSubBatches();
      } else {
        toast.error(result?.message || (openModal === "create" ? "Error creating subBatch" : "Error updating subBatch"));
      }
    } catch (error) {
      toast.error(openModal === "create" ? "Error creating subBatch" : "Error updating subBatch");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">SubBatches</h1>
          <p className="text-sm text-gray-500">
            Create and manage subBatches for batches
          </p>
        </div>
        <Button className="flex items-center gap-2" onClick={handleCreateSubBatch}>
          <Plus className="h-4 w-4" />
          <span>Create SubBatch</span>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">SubBatch Management</CardTitle>
          <CardDescription>
            View and manage your subBatches
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative w-full md:w-72 mb-6">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <Input 
              placeholder="Search subBatches..." 
              className="pl-9" 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Batch</TableHead>
                <TableHead>Start Date</TableHead>
                <TableHead>End Date</TableHead>
                <TableHead>Students</TableHead>
                <TableHead>Schedule</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8">
                    Loading subBatches...
                  </TableCell>
                </TableRow>
              ) : paginatedSubBatches.length > 0 ? (
                paginatedSubBatches.map((subBatch, index) => {
                  const batch = subBatch.batchId as any;
                  const students = Array.isArray(subBatch.studentId) ? subBatch.studentId : [];
                  
                  return (
                    <TableRow key={(subBatch as any)._id || subBatch.id || `subbatch-${index}`}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-gray-500" />
                          {batch?.title || "N/A"}
                        </div>
                      </TableCell>
                      <TableCell>{formatDate(subBatch.startDate)}</TableCell>
                      <TableCell>{formatDate(subBatch.endDate)}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          <Users className="h-3 w-3 mr-1" />
                          {students.length} {students.length === 1 ? 'student' : 'students'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleViewSchedule(subBatch)}
                          className="h-8 px-3 text-xs"
                        >
                          <Clock className="h-3 w-3 mr-1" />
                          View Schedule
                        </Button>
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                              <MoreVertical className="h-4 w-4" />
                              <span className="sr-only">Open menu</span>
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleEditSubBatch(subBatch)}>
                              <Pencil className="mr-2 h-4 w-4" />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem 
                              onClick={() => {
                                setSelectedSubBatch(subBatch);
                                setOpenModal("delete");
                              }}
                              className="text-red-600 focus:text-red-600"
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                    No subBatches found. 
                    {searchTerm && (
                      <span> Try adjusting your search.</span>
                    )}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          {filteredSubBatches.length > 0 && (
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

      {/* Create/Edit SubBatch Dialog */}
      <Dialog open={openModal === "create" || openModal === "edit"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{openModal === "create" ? "Create New SubBatch" : "Edit SubBatch"}</DialogTitle>
            <DialogDescription>
              {openModal === "create" ? "Fill out the form below to create a new subBatch." : "Update subBatch information."}
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmitSubBatch)} className="space-y-6">
              {/* Batch Selection */}
              <FormField
                control={form.control}
                name="batchId"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Batch</FormLabel>
                    <Popover open={batchSearchOpen} onOpenChange={setBatchSearchOpen}>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            role="combobox"
                            className="w-full justify-between"
                          >
                            {selectedBatch ? selectedBatch.title : "Search and select batch..."}
                            <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-full p-0" align="start">
                        <Command shouldFilter={false}>
                          <CommandInput
                            placeholder="Search batches..."
                            value={batchSearchQuery}
                            onValueChange={setBatchSearchQuery}
                          />
                          <CommandList>
                            <CommandEmpty>No batches found.</CommandEmpty>
                            <CommandGroup>
                              {(batchSearchQuery.trim() === '' ? allBatches : batchSearchResults).map((batch) => (
                                <CommandItem
                                  key={batch._id}
                                  value={batch._id}
                                  onSelect={() => handleBatchSelect(batch)}
                                >
                                  <Check
                                    className={`mr-2 h-4 w-4 ${
                                      selectedBatch?._id === batch._id ? "opacity-100" : "opacity-0"
                                    }`}
                                  />
                                  {batch.title}
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Student Multi-Select */}
              <FormField
                control={form.control}
                name="studentId"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Students</FormLabel>
                    <Popover open={studentSearchOpen} onOpenChange={setStudentSearchOpen}>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            role="combobox"
                            className="w-full justify-between"
                          >
                            {selectedStudents.length > 0 
                              ? `${selectedStudents.length} student${selectedStudents.length === 1 ? '' : 's'} selected`
                              : "Search and select students..."}
                            <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-full p-0" align="start">
                        <Command shouldFilter={false}>
                          <CommandInput
                            placeholder="Search students..."
                            value={studentSearchQuery}
                            onValueChange={setStudentSearchQuery}
                          />
                          <CommandList>
                            <CommandEmpty>No students found.</CommandEmpty>
                            <CommandGroup>
                              {(studentSearchQuery.trim() === '' ? allStudents : studentSearchResults).map((student) => {
                                const isSelected = selectedStudents.some(s => s._id === student._id);
                                return (
                                  <CommandItem
                                    key={student._id}
                                    value={student._id}
                                    onSelect={() => handleStudentToggle(student)}
                                  >
                                    <Checkbox
                                      checked={isSelected}
                                      onCheckedChange={() => handleStudentToggle(student)}
                                      className="mr-2"
                                    />
                                    <div className="flex-1">
                                      <div className="font-medium">
                                        {student.first_name} {student.last_name}
                                      </div>
                                      <div className="text-sm text-gray-500">{student.email}</div>
                                    </div>
                                  </CommandItem>
                                );
                              })}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                    {selectedStudents.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {selectedStudents.map((student) => (
                          <Badge key={student._id} variant="secondary" className="flex items-center gap-1">
                            {student.first_name} {student.last_name}
                            <X
                              className="h-3 w-3 cursor-pointer"
                              onClick={() => handleStudentToggle(student)}
                            />
                          </Badge>
                        ))}
                      </div>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Date Pickers */}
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

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpenModal(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={loading}>
                  {loading ? "Saving..." : openModal === "create" ? "Create SubBatch" : "Update SubBatch"}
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
            <DialogTitle>Delete SubBatch</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this subBatch? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpenModal(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => selectedSubBatch && handleDeleteSubBatch(selectedSubBatch)}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Schedule Popup Dialog */}
      <Dialog open={schedulePopupOpen} onOpenChange={setSchedulePopupOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Schedule Details</DialogTitle>
            <DialogDescription>
              {selectedSubBatchForSchedule && (selectedSubBatchForSchedule.batchId as any)?.title 
                ? (selectedSubBatchForSchedule.batchId as any).title 
                : "SubBatch Schedule"}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            {selectedSubBatchForSchedule?.schedule && Array.isArray(selectedSubBatchForSchedule.schedule) && selectedSubBatchForSchedule.schedule.length > 0 ? (
              <ul className="space-y-3">
                {selectedSubBatchForSchedule.schedule.map((schedule: any, index: number) => {
                  // Handle both populated objects and IDs
                  const scheduleData = typeof schedule === 'object' && schedule !== null 
                    ? schedule 
                    : null;
                  
                  if (!scheduleData || scheduleData.day_of_week === undefined) {
                    return null; // Skip invalid schedule entries
                  }

                  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
                  const dayName = days[scheduleData.day_of_week] || "Unknown";
                  const startTime = formatTime(scheduleData.start_time || '');
                  const endTime = formatTime(scheduleData.end_time || '');
                  
                  return (
                    <li key={scheduleData._id || scheduleData.id || index} className="flex items-start gap-3 p-3 border rounded-lg hover:bg-gray-50">
                      <Clock className="h-5 w-5 text-gray-500 mt-0.5" />
                      <div className="flex-1">
                        <div className="font-medium text-gray-900">{dayName}</div>
                        <div className="text-sm text-gray-600 mt-1">
                          {startTime} - {endTime}
                        </div>
                        {scheduleData.emailforTheMeeting && (
                          <div className="text-xs text-gray-500 mt-1">
                            Email: {scheduleData.emailforTheMeeting}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="text-center py-8 text-gray-500">
                <Clock className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>No schedule defined for this subBatch</p>
                <p className="text-sm mt-1">Schedules are automatically fetched from the associated batch</p>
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

export default SubBatchPage;

