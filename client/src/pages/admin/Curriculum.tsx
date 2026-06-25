
import * as React from 'react';
import { useState, useEffect } from 'react';
import { Plus, Search, Folder, Trash2, Edit, MoreVertical } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePagination } from '@/hooks/usePagination';
import { PaginationControls } from '@/components/admin/PaginationControls';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormDescription } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useForm } from 'react-hook-form';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchCurricula, createCurriculum, updateCurriculum, deleteCurriculum } from '@/store/slices/curriculumSlice';
import { fetchAllCourses } from '@/store/slices/coursesSlice';
import { CourseSelect } from '@/components/admin/curriculum/CourseSelect';
import VideoAuditButton from '@/components/admin/VideoAuditButton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const CurriculumPage: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const curriculumState = useAppSelector((state) => state.curriculum);
  const curricula = curriculumState?.curricula || [];
  const loading = curriculumState?.loading || false;
  const error = curriculumState?.error || null;
  
  const coursesState = useAppSelector((state) => state.courses);
  const courses = coursesState?.courses || [];
  const coursesLoading = coursesState?.loading || false;
  
  const [addCurriculumDialog, setAddCurriculumDialog] = useState(false);
  const [editCurriculumDialog, setEditCurriculumDialog] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedCurriculum, setSelectedCurriculum] = useState<{ id: string; name: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  
  const form = useForm<{ name: string; courseId: string; courseName: string; display: 'all' | 'trainer' | 'student' | 'none' }>({
    defaultValues: {
      name: "",
      courseId: "",
      courseName: "",
      display: 'all',
    },
    mode: "onChange",
  });
  
  useEffect(() => {
    const fetchData = async () => {
      try {
        // Always fetch courses first to ensure they're available
        await dispatch(fetchAllCourses()).unwrap();
        // Fetch all curriculums up-front, then paginate client-side (10/page).
        // This avoids missing items when total curriculums > initial fetch size.
        await dispatch(fetchCurricula({ page: 1, limit: 1000 })).unwrap();
      } catch (error) {
        console.error('Error fetching curricula:', error);
        toast.error('Failed to load curricula');
      }
    };
    fetchData();
  }, [dispatch]);

  // Refetch courses when curricula change to ensure we have the latest course data
  useEffect(() => {
    if (curricula.length > 0 && courses.length === 0 && !coursesLoading) {
      console.log('Refetching courses for curriculum display');
      dispatch(fetchAllCourses());
    }
  }, [curricula, courses.length, coursesLoading, dispatch]);
  
  const handleAddCurriculum = async (data: { name: string; courseId: string; courseName: string; display: 'all' | 'trainer' | 'student' | 'none' }) => {
    if (!data.courseId) {
      toast.error("Please select a course");
      return;
    }
    if (!data.name.trim()) {
      toast.error("Please enter a curriculum name");
      return;
    }
    
    try {
      await dispatch(createCurriculum({ course_id: data.courseId, name: data.name, display: data.display })).unwrap();
      toast.success("Curriculum created successfully");
      setAddCurriculumDialog(false);
      form.reset();
    } catch (error: any) {
      toast.error(error || "Failed to create curriculum");
    }
  };

  const handleEditCurriculum = async (data: { name: string; courseId: string; courseName: string; display: 'all' | 'trainer' | 'student' | 'none' }) => {
    if (!selectedCurriculum) return;
    
    if (!data.courseId) {
      toast.error("Please select a course");
      return;
    }
    if (!data.name.trim()) {
      toast.error("Please enter a curriculum name");
      return;
    }
    
    // Debug logging
    console.log('Update Curriculum - Selected Curriculum:', selectedCurriculum);
    console.log('Update Curriculum - Form Data:', data);
    console.log('Update Curriculum - Course ID:', data.courseId);
    
    try {
      await dispatch(updateCurriculum({ 
        id: selectedCurriculum.id, 
        name: data.name,
        course_id: data.courseId,
        display: data.display
      })).unwrap();
      toast.success("Curriculum updated successfully");
      setEditCurriculumDialog(false);
      setSelectedCurriculum(null);
      form.reset();
    } catch (error: any) {
      toast.error(error || "Failed to update curriculum");
    }
  };

  const handleDeleteCurriculum = async () => {
    if (!selectedCurriculum) return;
    
    try {
      await dispatch(deleteCurriculum(selectedCurriculum.id)).unwrap();
      toast.success("Curriculum deleted successfully");
      setDeleteDialogOpen(false);
      setSelectedCurriculum(null);
    } catch (error: any) {
      toast.error(error || "Failed to delete curriculum");
    }
  };
  
  // Helper function to get course name from course ID
  const getCourseName = (courseId: string | null | object) => {
    // Handle different types of courseId
    let actualCourseId: string | null = null;
    
    if (courseId === null || courseId === undefined) {
      return 'No Course Assigned';
    }
    
    if (typeof courseId === 'string') {
      actualCourseId = courseId;
    } else if (typeof courseId === 'object' && courseId !== null) {
      // Debug: log the object structure
      console.log('Course ID is an object:', courseId);
      // If it's an object, try to extract the _id field
      actualCourseId = (courseId as any)._id || (courseId as any).id || null;
      console.log('Extracted course ID:', actualCourseId);
    }
    
    if (!actualCourseId) return 'No Course Assigned';
    if (coursesLoading) return 'Loading...';
    
    const course = courses.find(c => c._id === actualCourseId);
    
    if (course) {
      return String(course.title);
    }
    
    // If course not found, try to fetch it
    if (courses.length === 0 && !coursesLoading) {
      dispatch(fetchAllCourses());
    }
    
    return 'Course Not Found';
  };

  const handleCurriculumClick = (curriculumId: string, curriculumName: string, courseId: string) => {
    navigate(`/admin/sections/${curriculumId}?courseId=${courseId}&name=${encodeURIComponent(curriculumName)}`);
  };
  
  const filteredCurriculums = React.useMemo(() => {
    if (!Array.isArray(curricula) || loading) return [];
    return curricula.filter(curriculum => 
      curriculum.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [curricula, searchQuery, loading]);

  // Pagination
  const {
    currentPage,
    totalPages,
    paginatedData: paginatedCurricula,
    goToPage,
    canGoNext,
    canGoPrevious,
    startIndex,
    endIndex,
    totalItems,
  } = usePagination({ data: filteredCurriculums, itemsPerPage: 10 });

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Curriculum</h1>
        <p className="text-gray-500 mt-1">Manage all your course curriculum in one place.</p>
        {error && (
          <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-md">
            <p className="text-red-600">Error: {error}</p>
          </div>
        )}
      </div>
      {/* Tabs and Actions */}
      <div className="flex items-center justify-between border-b pb-2 mb-6">
        <div className="flex space-x-6">
          <button className="text-blue-600 font-semibold border-b-2 border-blue-600 pb-2">All Curriculum</button>
        </div>
        <div className="flex items-center space-x-3 ml-auto">
          <VideoAuditButton />
          <div className="relative">
            <span className="absolute left-3 top-2.5 text-gray-400"><Search className="h-4 w-4" /></span>
            <input
              type="text"
              placeholder="Search"
              className="pl-9 pr-4 py-2 rounded-md border border-gray-200 bg-gray-50 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
              style={{ minWidth: 200 }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <button 
            className="flex items-center bg-blue-600 text-white px-4 py-2 rounded-md shadow hover:bg-blue-700 transition ml-2"
            onClick={() => setAddCurriculumDialog(true)}
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Curriculum
          </button>
        </div>
      </div>
      {/* Table */}
      <div className="bg-white rounded-lg shadow p-0 overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-12">Sr.</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Curriculum Name</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4">Course Name</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4">Sections</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {loading || !Array.isArray(curricula) ? (
              <tr>
                <td colSpan={5} className="px-4 py-4 text-center">
                  <p className="text-gray-500">
                    {loading ? 'Loading curricula...' : 'Loading...'}
                  </p>
                </td>
              </tr>
            ) : filteredCurriculums.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-16 text-center">
                  <Folder className="mx-auto h-12 w-12 text-gray-300 mb-4" strokeWidth={1.5} />
                  <div className="text-gray-400 text-lg font-medium">No curriculum found</div>
                  <p className="text-gray-400 mt-1">
                    {searchQuery ? 'Try adjusting your search' : 'Get started by adding a curriculum'}
                  </p>
                </td>
              </tr>
            ) : (
              paginatedCurricula.map((curriculum, index) => (
                <tr 
                  key={curriculum._id} 
                  className="hover:bg-gray-50 cursor-pointer"
                  onClick={() => handleCurriculumClick(String(curriculum._id), String(curriculum.name || ''), String(curriculum.course_id || ''))}
                >
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">{index + 1}</td>
                  <td className="px-4 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{String(curriculum.name || '')}</div>
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">{getCourseName(curriculum.course_id)}</div>
                    {!curriculum.course_id && (
                      <div className="text-xs text-orange-500 mt-1">
                        <button 
                          className="text-blue-600 hover:text-blue-800 underline"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCurriculum({ id: String(curriculum._id), name: String(curriculum.name || '') });
                            form.setValue('name', String(curriculum.name || ''));
                            form.setValue('courseId', '');
                            form.setValue('courseName', '');
                            setEditCurriculumDialog(true);
                          }}
                        >
                          Assign Course
                        </button>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap">
                    <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800">
                      {curriculum.sections_count || 0} sections
                    </span>
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                    <div className="flex justify-center">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                      <Button 
                            variant="ghost" 
                        size="sm"
                            className="h-8 w-8 p-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCurriculumClick(String(curriculum._id), String(curriculum.name || ''), String(curriculum.course_id || ''));
                        }}
                      >
                            {curriculum.sections_count === 0 ? (
                              <>
                                <Plus className="mr-2 h-4 w-4" />
                                Add Section
                              </>
                            ) : (
                              <>
                                <Folder className="mr-2 h-4 w-4" />
                                View Sections
                              </>
                            )}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedCurriculum({ id: String(curriculum._id), name: String(curriculum.name || '') });
                          form.setValue('name', String(curriculum.name || ''));
                          // Handle course_id - it might be an object or string
                          const courseId = curriculum.course_id;
                          const courseIdString = typeof courseId === 'object' ? courseId._id || courseId.id || '' : String(courseId || '');
                          form.setValue('courseId', courseIdString);
                          form.setValue('courseName', ''); // Will be populated by CourseSelect
                          form.setValue('display', curriculum.display || 'all');
                          setEditCurriculumDialog(true);
                        }}
                      >
                            <Edit className="mr-2 h-4 w-4" />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedCurriculum({ id: String(curriculum._id), name: String(curriculum.name || '') });
                          setDeleteDialogOpen(true);
                        }}
                            className="text-red-600 focus:text-red-600"
                      >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {filteredCurriculums.length > 0 && (
          <div className="px-4 py-4 border-t">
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
          </div>
        )}
      </div>

      {/* Add Curriculum Dialog */}
      <Dialog open={addCurriculumDialog} onOpenChange={setAddCurriculumDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Add New Curriculum</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleAddCurriculum)}>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Curriculum Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Main Curriculum" {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="courseId"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Select Course</FormLabel>
                    <FormControl>
                      <CourseSelect
                        value={field.value}
                        onValueChange={(courseId, courseName) => {
                          field.onChange(courseId);
                          form.setValue('courseName', courseName);
                        }}
                        placeholder="Select a course..."
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="display"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Display Visibility</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select visibility" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="all">All (Students & Trainers)</SelectItem>
                        <SelectItem value="trainer">Trainers Only</SelectItem>
                        <SelectItem value="student">Students Only</SelectItem>
                        <SelectItem value="none">Hidden</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Control who can see this curriculum
                    </FormDescription>
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAddCurriculumDialog(false)}
                >
                  Cancel
                </Button>
                <Button type="submit">Add Curriculum</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Edit Curriculum Dialog */}
      <Dialog open={editCurriculumDialog} onOpenChange={setEditCurriculumDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Edit Curriculum</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleEditCurriculum)}>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Curriculum Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Main Curriculum" {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="courseId"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Select Course</FormLabel>
                    <FormControl>
                      <CourseSelect
                        value={field.value}
                        onValueChange={(courseId, courseName) => {
                          field.onChange(courseId);
                          form.setValue('courseName', courseName);
                        }}
                        placeholder="Select a course..."
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="display"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Display Visibility</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select visibility" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="all">All (Students & Trainers)</SelectItem>
                        <SelectItem value="trainer">Trainers Only</SelectItem>
                        <SelectItem value="student">Students Only</SelectItem>
                        <SelectItem value="none">Hidden</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Control who can see this curriculum
                    </FormDescription>
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditCurriculumDialog(false);
                    setSelectedCurriculum(null);
                    form.reset();
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit">Update Curriculum</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the curriculum "{selectedCurriculum?.name}" and all its sections and materials.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSelectedCurriculum(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteCurriculum}
              className="bg-red-500 hover:bg-red-600"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default CurriculumPage;
