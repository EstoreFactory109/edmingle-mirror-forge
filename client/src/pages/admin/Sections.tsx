import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { Plus, ArrowLeft, Folder, Edit, Trash2, GripVertical, Zap, CalendarIcon, CheckCircle2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormDescription } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { useForm } from 'react-hook-form';
import { cn } from '@/lib/utils';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  fetchSectionsByCurriculum,
  createSection,
  updateSection,
  updateSectionAutomation,
  deleteSection,
  clearSections,
  Section,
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
import { UserMaterialSelectionManager } from '@/components/admin/courses/UserMaterialSelectionManager';

interface SectionFormData {
  name: string;
  description: string;
  is_prerequisite: boolean;
  section_order: number;
  display: 'all' | 'trainer' | 'student' | 'none';
}

const SectionsPage: React.FC = () => {
  const { curriculumId } = useParams<{ curriculumId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { sections: rawSections, loading, error } = useAppSelector((state) => state.sections);
  // Belt-and-suspenders: never let a null/malformed entry from the store crash the list.
  const sections = React.useMemo(
    () => (Array.isArray(rawSections) ? rawSections.filter((s) => s && s._id) : []),
    [rawSections],
  );
  
  const curriculumName = searchParams.get('name') || 'Curriculum';
  const courseId = searchParams.get('courseId');
  
  const [addSectionDialog, setAddSectionDialog] = useState(false);
  const [editSectionDialog, setEditSectionDialog] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [automateDialogOpen, setAutomateDialogOpen] = useState(false);
  const [removeAutomationDialogOpen, setRemoveAutomationDialogOpen] = useState(false);
  const [isRemovingAutomation, setIsRemovingAutomation] = useState(false);
  const [selectedSection, setSelectedSection] = useState<Section | null>(null);
  const [automationPeriod, setAutomationPeriod] = useState<'days' | 'months'>('days');
  const [automationType, setAutomationType] = useState<'automatic_suggestions' | 'video_schedules_for_trainers' | 'monthly_schedule'>('automatic_suggestions');
  const [startDay, setStartDay] = useState<string>('');
  const [endDay, setEndDay] = useState<string>('');
  const [startDate, setStartDate] = useState<Date>();
  const [endDate, setEndDate] = useState<Date>();
  const [userSelectionsDialogOpen, setUserSelectionsDialogOpen] = useState(false);
  const [sectionForUserSelections, setSectionForUserSelections] = useState<Section | null>(null);
  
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
        id: selectedSection._id,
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
      await dispatch(deleteSection(selectedSection._id)).unwrap();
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

  const handleAutomate = (section: Section) => {
    setSelectedSection(section);
    setAutomateDialogOpen(true);
    
    // Populate form with existing automation data if automation is enabled
    if (section.automation) {
      // Set automation type first
      if (section.automation_type) {
        setAutomationType(section.automation_type);
      } else {
        setAutomationType('automatic_suggestions'); // Default fallback
      }
      
      // Set period
      if (section.automation_period) {
        setAutomationPeriod(section.automation_period);
      }
      
      // Set day range if period is days
      if (section.automation_period === 'days') {
        if (section.automation_start_day) {
          setStartDay(section.automation_start_day);
        }
        if (section.automation_end_day) {
          setEndDay(section.automation_end_day);
        }
      }
      
      // Set date range if period is months
      if (section.automation_period === 'months') {
        if (section.automation_start_date) {
          const startDate = typeof section.automation_start_date === 'string' 
            ? new Date(section.automation_start_date) 
            : section.automation_start_date;
          setStartDate(startDate);
        }
        if (section.automation_end_date) {
          const endDate = typeof section.automation_end_date === 'string' 
            ? new Date(section.automation_end_date) 
            : section.automation_end_date;
          setEndDate(endDate);
        }
      }
    } else {
      // Reset automation form if automation is not enabled
      setAutomationType('automatic_suggestions');
      setAutomationPeriod('days');
      setStartDay('');
      setEndDay('');
      setStartDate(undefined);
      setEndDate(undefined);
    }
  };

  const getDaysFromDayRange = (startDay: string, endDay: string): string[] => {
    const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const startIndex = daysOfWeek.indexOf(startDay);
    const endIndex = daysOfWeek.indexOf(endDay);
    
    if (startIndex === -1 || endIndex === -1) return [];
    
    if (startIndex <= endIndex) {
      return daysOfWeek.slice(startIndex, endIndex + 1);
    } else {
      // Wrap around the week (e.g., Saturday to Monday)
      return [...daysOfWeek.slice(startIndex), ...daysOfWeek.slice(0, endIndex + 1)];
    }
  };

  const getDaysFromDateRange = (start: Date, end: Date): string[] => {
    const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const uniqueDays = new Set<string>();
    const current = new Date(start);
    
    while (current <= end) {
      const dayName = daysOfWeek[current.getDay()];
      uniqueDays.add(dayName);
      current.setDate(current.getDate() + 1);
    }
    
    return Array.from(uniqueDays).sort((a, b) => {
      const dayOrder = daysOfWeek.indexOf(a) - daysOfWeek.indexOf(b);
      return dayOrder;
    });
  };

  const getMonthsFromDateRange = (start: Date, end: Date): Date[] => {
    const months: Date[] = [];
    const current = new Date(start.getFullYear(), start.getMonth(), 1);
    const endMonth = new Date(end.getFullYear(), end.getMonth(), 1);
    
    while (current <= endMonth) {
      months.push(new Date(current));
      current.setMonth(current.getMonth() + 1);
    }
    
    return months;
  };

  const handleRemoveAutomation = async () => {
    if (!selectedSection) return;

    setIsRemovingAutomation(true);
    try {
      await dispatch(updateSectionAutomation({
        id: selectedSection._id,
        automation: false,
      })).unwrap();

      toast.success(`Automation removed from section "${selectedSection.name}"`);
      setRemoveAutomationDialogOpen(false);
      setAutomateDialogOpen(false);
      setSelectedSection(null);

      if (curriculumId) {
        await dispatch(fetchSectionsByCurriculum(curriculumId)).unwrap();
      }
    } catch (error: any) {
      toast.error(error || 'Failed to remove section automation');
    } finally {
      setIsRemovingAutomation(false);
    }
  };

  const handleAutomationSubmit = async () => {
    if (!selectedSection) return;
    
    try {
      // Calculate days from day range if period is days
      const days = (automationPeriod === 'days' && startDay && endDay) 
        ? getDaysFromDayRange(startDay, endDay)
        : undefined;
      
      // Calculate months from date range if period is months
      const months = (automationPeriod === 'months' && startDate && endDate) 
        ? getMonthsFromDateRange(startDate, endDate)
        : undefined;
      
      // Map frontend data structure to backend expected format
      const automationData = {
        automation: true,
        automation_period: automationPeriod,
        automation_days: automationPeriod === 'days' ? days : undefined,
        automation_months: automationPeriod === 'months' ? months?.map(d => d.toISOString()) : undefined,
        automation_start_day: automationPeriod === 'days' ? startDay : undefined,
        automation_end_day: automationPeriod === 'days' ? endDay : undefined,
        automation_start_date: automationPeriod === 'months' && startDate ? startDate.toISOString() : undefined,
        automation_end_date: automationPeriod === 'months' && endDate ? endDate.toISOString() : undefined,
        automation_type: automationType
      };

      await dispatch(updateSectionAutomation({
        id: selectedSection._id,
        ...automationData
      })).unwrap();

      toast.success(`Automation configured for section "${selectedSection.name}"`);
      setAutomateDialogOpen(false);
      
      // Reset form
      setAutomationPeriod('days');
      setAutomationType('automatic_suggestions');
      setStartDay('');
      setEndDay('');
      setStartDate(undefined);
      setEndDate(undefined);
      
      // Refresh sections to see updated data
      if (curriculumId) {
        await dispatch(fetchSectionsByCurriculum(curriculumId)).unwrap();
      }
    } catch (error: any) {
      toast.error(error || 'Failed to update section automation');
    }
  };

  const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      {/* Header with breadcrumb */}
      <div className="mb-6">
        <div className="flex items-center mb-2">
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              // Navigate to the curriculum list page
              navigate('/admin/curriculum');
            }}
            className="mr-2"
          >
            <ArrowLeft className="h-4 w-4 mr-1" /> Back to Curriculum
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
                      {section.automation && (
                        <span className="px-2 inline-flex items-center gap-1 text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">
                          <Zap className="h-3 w-3" />
                          Automated
                        </span>
                      )}
                      <span className="text-xs text-gray-500">
                        {section.materials?.length || 0} materials
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  {/* Manage User Selections button - only for automatic_suggestions */}
                  {section.automation && section.automation_type === 'automatic_suggestions' && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSectionForUserSelections(section);
                        setUserSelectionsDialogOpen(true);
                      }}
                      className="flex items-center gap-1"
                    >
                      <Users className="h-4 w-4" />
                      Manage Users
                    </Button>
                  )}
                  <Button
                    variant={section.automation ? "default" : "outline"}
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAutomate(section);
                    }}
                    className={`flex items-center gap-1 ${
                      section.automation 
                        ? "bg-green-600 hover:bg-green-700 text-white" 
                        : ""
                    }`}
                  >
                    {section.automation ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Configured
                      </>
                    ) : (
                      <>
                        <Zap className="h-4 w-4" />
                        Automate
                      </>
                    )}
                  </Button>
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
                        setSelectedSection(currentSection);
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
                      setSelectedSection(section);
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
                        <SelectItem value="student">Students Only</SelectItem>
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
                        <SelectItem value="student">Students Only</SelectItem>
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

      {/* Automation Dialog */}
      <Dialog open={automateDialogOpen} onOpenChange={setAutomateDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5" />
              Configure Automation - {selectedSection?.name || 'Section'}
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            {/* Type of Automation (First dropdown - moved to top) */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Type of Automation</label>
              <Select 
                value={automationType} 
                onValueChange={(value) => {
                  if (value === 'automatic_suggestions' || value === 'video_schedules_for_trainers' || value === 'monthly_schedule') {
                    setAutomationType(value);
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select automation type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="automatic_suggestions">Automatic Suggestions</SelectItem>
                  <SelectItem value="video_schedules_for_trainers">Video Schedules</SelectItem>
                  <SelectItem value="monthly_schedule">Monthly Schedule</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Only show Period, Start Day, End Day fields if NOT Video Schedules or Monthly Schedule */}
            {automationType !== 'video_schedules_for_trainers' && automationType !== 'monthly_schedule' && (
              <>
                {/* Period Dropdown */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">Period</label>
                  <Select 
                    value={automationPeriod} 
                    onValueChange={(value: 'days' | 'months') => setAutomationPeriod(value)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="days">Days</SelectItem>
                      <SelectItem value="months">Months</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Conditional Fields Based on Period */}
                {automationPeriod === 'days' && startDay && endDay && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Selected Days</label>
                    <div className="p-3 bg-gray-50 rounded-lg">
                      <p className="text-sm text-gray-600 mb-2">
                        Days selected from {startDay} to {endDay}:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {getDaysFromDayRange(startDay, endDay).map((day, idx) => (
                          <Badge key={idx} variant="secondary" className="text-xs">
                            {day}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {automationPeriod === 'months' && startDate && endDate && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Selected Months</label>
                    <div className="p-3 bg-gray-50 rounded-lg">
                      <p className="text-sm text-gray-600 mb-2">
                        Months will be calculated from the Start Date and End Date range:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {getMonthsFromDateRange(startDate, endDate).map((month, idx) => (
                          <Badge key={idx} variant="secondary" className="text-xs">
                            {format(month, "MMM yyyy")}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Start Day/Date */}
                {automationPeriod === 'days' ? (
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Start Day</label>
                    <Select value={startDay} onValueChange={setStartDay}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select start day" />
                      </SelectTrigger>
                      <SelectContent>
                        {daysOfWeek.map((day) => (
                          <SelectItem key={day} value={day}>
                            {day}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Start Date</label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start text-left font-normal",
                            !startDate && "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {startDate ? format(startDate, "PPP") : "Pick a start date"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={startDate}
                          onSelect={setStartDate}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                )}

                {/* End Day/Date */}
                {automationPeriod === 'days' ? (
                  <div className="space-y-2">
                    <label className="text-sm font-medium">End Day</label>
                    <Select value={endDay} onValueChange={setEndDay}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select end day" />
                      </SelectTrigger>
                      <SelectContent>
                        {daysOfWeek.map((day) => (
                          <SelectItem key={day} value={day}>
                            {day}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="text-sm font-medium">End Date</label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start text-left font-normal",
                            !endDate && "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {endDate ? format(endDate, "PPP") : "Pick an end date"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={endDate}
                          onSelect={setEndDate}
                          initialFocus
                          disabled={(date) => startDate ? date < startDate : false}
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                )}
              </>
            )}
          </div>

          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <div>
              {selectedSection?.automation && (
                <Button
                  variant="destructive"
                  onClick={() => setRemoveAutomationDialogOpen(true)}
                >
                  Remove Automation
                </Button>
              )}
            </div>
            <div className="flex gap-2 justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  setAutomateDialogOpen(false);
                  setSelectedSection(null);
                }}
              >
                Cancel
              </Button>
              <Button onClick={handleAutomationSubmit}>
                Configure Automation
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove Automation Confirmation */}
      <AlertDialog open={removeAutomationDialogOpen} onOpenChange={setRemoveAutomationDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove automation?</AlertDialogTitle>
            <AlertDialogDescription>
              This will turn off automation for &quot;{selectedSection?.name}&quot;, clear schedule settings,
              student selections, and reset material visibility dates for this section. Materials will follow
              normal display rules again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRemovingAutomation}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRemoveAutomation}
              className="bg-red-500 hover:bg-red-600"
              disabled={isRemovingAutomation}
            >
              {isRemovingAutomation ? 'Removing...' : 'Remove Automation'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* User Material Selections Manager Dialog */}
      {sectionForUserSelections && (
        <UserMaterialSelectionManager
          open={userSelectionsDialogOpen}
          onOpenChange={(open) => {
            setUserSelectionsDialogOpen(open);
            if (!open) {
              setSectionForUserSelections(null);
            }
          }}
          sectionId={sectionForUserSelections._id}
          sectionName={sectionForUserSelections.name}
          materials={(sectionForUserSelections.materials || []) as any}
          currentSelections={sectionForUserSelections.materialSelected || []}
          onSelectionChanged={() => {
            if (curriculumId) {
              dispatch(fetchSectionsByCurriculum(curriculumId));
            }
          }}
        />
      )}
    </div>
  );
};

export default SectionsPage;
