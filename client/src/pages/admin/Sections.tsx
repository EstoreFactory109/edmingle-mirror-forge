import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { Plus, ArrowLeft, Folder, Edit, Trash2, GripVertical } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormDescription } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useForm } from 'react-hook-form';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  fetchSectionsByCurriculum,
  createSection,
  updateSection,
  deleteSection,
  clearSections,
} from '@/store/slices/sectionsSlice';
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

interface SectionFormData {
  name: string;
  description: string;
  is_prerequisite: boolean;
  section_order: number;
  display: 'all' | 'trainer' | 'none';
}

const SectionsPage: React.FC = () => {
  const { curriculumId } = useParams<{ curriculumId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { sections, loading, error } = useAppSelector((state) => state.sections);
  
  const curriculumName = searchParams.get('name') || 'Curriculum';
  const courseId = searchParams.get('courseId');
  
  const [addSectionDialog, setAddSectionDialog] = useState(false);
  const [editSectionDialog, setEditSectionDialog] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedSection, setSelectedSection] = useState<{ id: string; name: string } | null>(null);
  
  const form = useForm<SectionFormData>({
    defaultValues: {
      name: '',
      description: '',
      is_prerequisite: false,
      section_order: 0,
      display: 'all',
    },
  });

  useEffect(() => {
    if (curriculumId) {
      dispatch(fetchSectionsByCurriculum(curriculumId));
    }
    
    return () => {
      dispatch(clearSections());
    };
  }, [dispatch, curriculumId]);

  const handleAddSection = async (data: SectionFormData) => {
    if (!curriculumId) return;
    
    try {
      // Set the order to be after the last section
      const maxOrder = sections.reduce((max, section) => 
        Math.max(max, section.section_order), 0
      );
      
      await dispatch(createSection({
        curriculum_id: curriculumId,
        name: data.name,
        description: data.description,
        is_prerequisite: data.is_prerequisite,
        section_order: maxOrder + 1,
      })).unwrap();
      
      toast.success('Section created successfully');
      setAddSectionDialog(false);
      form.reset();
    } catch (error: any) {
      toast.error(error || 'Failed to create section');
    }
  };

  const handleEditSection = async (data: SectionFormData) => {
    if (!selectedSection) return;
    
    try {
      await dispatch(updateSection({
        id: selectedSection.id,
        name: data.name,
        description: data.description,
        is_prerequisite: data.is_prerequisite,
        section_order: data.section_order,
        display: data.display,
      })).unwrap();
      
      toast.success('Section updated successfully');
      setEditSectionDialog(false);
      setSelectedSection(null);
      form.reset();
    } catch (error: any) {
      toast.error(error || 'Failed to update section');
    }
  };

  const handleDeleteSection = async () => {
    if (!selectedSection) return;
    
    try {
      await dispatch(deleteSection(selectedSection.id)).unwrap();
      toast.success('Section deleted successfully');
      setDeleteDialogOpen(false);
      setSelectedSection(null);
    } catch (error: any) {
      toast.error(error || 'Failed to delete section');
    }
  };

  const handleSectionClick = (sectionId: string, sectionName: string) => {
    navigate(`/admin/materials/${sectionId}?name=${encodeURIComponent(sectionName)}&curriculumId=${curriculumId}&curriculumName=${encodeURIComponent(curriculumName)}`);
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      {/* Header with breadcrumb */}
      <div className="mb-6">
        <div className="flex items-center mb-2">
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => navigate(-1)}
            className="mr-2"
          >
            <ArrowLeft className="h-4 w-4 mr-1" /> Back
          </Button>
        </div>
        <h1 className="text-3xl font-bold text-gray-900">Sections for {curriculumName}</h1>
        <p className="text-gray-500 mt-1">Manage sections for this curriculum</p>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end mb-6">
        <Button 
          onClick={() => setAddSectionDialog(true)}
          className="flex items-center"
        >
          <Plus className="h-4 w-4 mr-2" />
          Add Section
        </Button>
      </div>

      {/* Sections List */}
      <div className="bg-white rounded-lg shadow">
        {loading ? (
          <div className="p-8 text-center">
            <p className="text-gray-500">Loading sections...</p>
          </div>
        ) : sections.length === 0 ? (
          <div className="p-16 text-center">
            <Folder className="mx-auto h-12 w-12 text-gray-300 mb-4" strokeWidth={1.5} />
            <div className="text-gray-400 text-lg font-medium">No sections found</div>
            <p className="text-gray-400 mt-1">Get started by adding a section</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {sections.map((section) => (
              <div
                key={section._id}
                className="p-4 hover:bg-gray-50 flex items-center justify-between"
              >
                <div className="flex items-center space-x-3 flex-1">
                  <GripVertical className="h-5 w-5 text-gray-400" />
                  <div>
                    <h3 className="text-sm font-medium text-gray-900">{section.name}</h3>
                    {section.description && (
                      <p className="text-sm text-gray-500 mt-1">{section.description}</p>
                    )}
                    <div className="flex items-center space-x-4 mt-2">
                      <span className="text-xs text-gray-500">Order: {section.section_order}</span>
                      {section.is_prerequisite && (
                        <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-yellow-100 text-yellow-800">
                          Prerequisite
                        </span>
                      )}
                      <span className="text-xs text-gray-500">
                        {section.materials?.length || 0} materials
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSectionClick(section._id, section.name);
                    }}
                  >
                    {section.materials?.length === 0 ? 'Add Material' : 'View Materials'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      const currentSection = sections.find(s => s._id === section._id);
                      if (currentSection) {
                        setSelectedSection({ id: section._id, name: section.name });
                        form.setValue('name', currentSection.name);
                        form.setValue('description', currentSection.description || '');
                        form.setValue('is_prerequisite', currentSection.is_prerequisite);
                        form.setValue('section_order', currentSection.section_order);
                        form.setValue('display', currentSection.display || 'all');
                        setEditSectionDialog(true);
                      }
                    }}
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-red-500 hover:text-red-600 hover:bg-red-50"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedSection({ id: section._id, name: section.name });
                      setDeleteDialogOpen(true);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Section Dialog */}
      <Dialog open={addSectionDialog} onOpenChange={setAddSectionDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add New Section</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleAddSection)}>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Section Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Introduction to Python" {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Brief description of the section" 
                        {...field} 
                        rows={3}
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
                        <SelectItem value="none">Hidden</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Control who can see this section
                    </FormDescription>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="is_prerequisite"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 mb-4">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>
                        Is Prerequisite
                      </FormLabel>
                      <FormDescription>
                        Mark this section as a prerequisite for others
                      </FormDescription>
                    </div>
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setAddSectionDialog(false);
                    form.reset();
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit">Add Section</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Edit Section Dialog */}
      <Dialog open={editSectionDialog} onOpenChange={setEditSectionDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Section</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleEditSection)}>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Section Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Introduction to Python" {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Brief description of the section" 
                        {...field} 
                        rows={3}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="is_prerequisite"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 mb-4">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>
                        Is Prerequisite
                      </FormLabel>
                      <FormDescription>
                        Mark this section as a prerequisite for others
                      </FormDescription>
                    </div>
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
                        <SelectItem value="none">Hidden</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Control who can see this section
                    </FormDescription>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="section_order"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Section Order</FormLabel>
                    <FormControl>
                      <Input 
                        type="number" 
                        placeholder="0" 
                        {...field} 
                        onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditSectionDialog(false);
                    setSelectedSection(null);
                    form.reset();
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit">Update Section</Button>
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
              This will permanently delete the section "{selectedSection?.name}" and all its materials.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSelectedSection(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteSection}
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

export default SectionsPage;
