
import * as React from 'react';
import { useState, useEffect } from 'react';
import { Plus, Search, Folder, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '@/components/admin/AdminLayout';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Curriculum } from '@/types/curriculum';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useForm } from 'react-hook-form';

const CurriculumPage: React.FC = () => {
  const navigate = useNavigate();
  const [curriculums, setCurriculums] = useState<Curriculum[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [addCurriculumDialog, setAddCurriculumDialog] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  
  const form = useForm<{ name: string; courseId: string }>({
    defaultValues: {
      name: "",
      courseId: "",
    },
  });
  
  const fetchCurriculums = async () => {
    try {
      setIsLoading(true);
      const { data, error } = await supabase
        .from('curriculum')
        .select('*');
        
      if (error) {
        throw error;
      }
      
      setCurriculums(data || []);
    } catch (error) {
      console.error("Error fetching curriculums:", error);
      toast.error("Failed to load curriculums");
    } finally {
      setIsLoading(false);
    }
  };
  
  useEffect(() => {
    fetchCurriculums();
  }, []);
  
  const handleAddCurriculum = async (data: { name: string; courseId: string }) => {
    try {
      // First we need to check if the courseId exists
      const { data: courseExists, error: courseError } = await supabase
        .from('courses')
        .select('id')
        .eq('id', data.courseId)
        .single();
        
      if (courseError || !courseExists) {
        toast.error("Course ID is invalid. Please enter a valid course ID.");
        return;
      }
      
      const { data: newCurriculum, error } = await supabase
        .from("curriculum")
        .insert([
          {
            course_id: data.courseId,
            name: data.name,
            sections_count: 0,
          },
        ])
        .select();

      if (error) {
        toast.error("Failed to create curriculum");
        console.error(error);
        return;
      }

      toast.success("Curriculum created");
      setAddCurriculumDialog(false);
      form.reset();
      
      fetchCurriculums();
    } catch (error) {
      console.error("Error adding curriculum:", error);
      toast.error("An error occurred");
    }
  };
  
  const handleCurriculumClick = (curriculumId: string, curriculumName: string, courseId: string) => {
    navigate(`/admin/curriculum/${curriculumId}?courseId=${courseId}&name=${encodeURIComponent(curriculumName)}`);
  };
  
  const filteredCurriculums = curriculums.filter(curriculum => 
    curriculum.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <AdminLayout>
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Curriculum</h1>
          <p className="text-gray-500 mt-1">Manage all your course curriculum in one place.</p>
        </div>
        {/* Tabs and Actions */}
        <div className="flex items-center justify-between border-b pb-2 mb-6">
          <div className="flex space-x-6">
            <button className="text-blue-600 font-semibold border-b-2 border-blue-600 pb-2">All Curriculum</button>
          </div>
          <div className="flex items-center space-x-3 ml-auto">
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
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4">Course ID</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4">Sections</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-4 text-center">
                    <p className="text-gray-500">Loading...</p>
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
                filteredCurriculums.map((curriculum, index) => (
                  <tr 
                    key={curriculum.id} 
                    className="hover:bg-gray-50 cursor-pointer"
                    onClick={() => handleCurriculumClick(curriculum.id, curriculum.name, curriculum.course_id || '')}
                  >
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">{index + 1}</td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">{curriculum.name}</div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">{curriculum.course_id}</td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800">
                        {curriculum.sections_count || 0} sections
                      </span>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCurriculumClick(curriculum.id, curriculum.name, curriculum.course_id || '');
                        }}
                      >
                        View Details
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Add Curriculum Dialog */}
        <Dialog open={addCurriculumDialog} onOpenChange={setAddCurriculumDialog}>
          <DialogContent>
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
                      <FormLabel>Course ID</FormLabel>
                      <FormControl>
                        <Input placeholder="Enter the course ID" {...field} />
                      </FormControl>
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
      </div>
    </AdminLayout>
  );
};

export default CurriculumPage;
