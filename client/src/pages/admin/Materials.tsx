import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { Plus, ArrowLeft, FileText, Edit, Trash2, GripVertical, Video, FileIcon, BookOpen, ClipboardList, PenTool, Activity, MoreHorizontal, CalendarIcon, Check, ChevronsUpDown, Play } from 'lucide-react';
import VideoPlayerModal from '@/components/ui/VideoPlayerModal';
import { isYoutubeUrl, getYoutubeEmbedUrl } from '@/utils/videoUtils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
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
  fetchMaterialsBySection,
  createMaterial,
  updateMaterial,
  deleteMaterial,
  clearMaterials,
  MaterialType,
} from '@/store/slices/materialsSlice';
import { fetchSectionById } from '@/store/slices/sectionsSlice';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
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

interface MaterialFormData {
  title: string;
  description: string;
  type: MaterialType;
  url: string;
  content: string;
  is_required: boolean;
  material_order: number;
  display: 'all' | 'trainer' | 'student' | 'none';
}

/**
 * Convert a stored schedule/display date (anchored to IST midnight) into a local
 * Date for the calendar picker, preserving the intended IST calendar day so it
 * displays and round-trips correctly for admins in any timezone.
 */
const istDateToLocalPickerDate = (value: string | Date): Date => {
  const date = new Date(value);
  const year = parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric' }));
  const month = parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', month: 'numeric' }));
  const day = parseInt(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric' }));
  return new Date(year, month - 1, day);
};

// Weekday options for day-wise scheduling (values must match the server's WEEKDAY_NAMES)
const WEEKDAY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'monday', label: 'Monday' },
  { value: 'tuesday', label: 'Tuesday' },
  { value: 'wednesday', label: 'Wednesday' },
  { value: 'thursday', label: 'Thursday' },
  { value: 'friday', label: 'Friday' },
  { value: 'saturday', label: 'Saturday' },
  { value: 'sunday', label: 'Sunday' },
];

const materialTypeIcons: Record<MaterialType, React.ReactNode> = {
  video: <Video className="h-5 w-5" />,
  document: <FileIcon className="h-5 w-5" />,
  quiz: <ClipboardList className="h-5 w-5" />,
  assignment: <PenTool className="h-5 w-5" />,
  reading: <BookOpen className="h-5 w-5" />,
  exercise: <Activity className="h-5 w-5" />,
  other: <MoreHorizontal className="h-5 w-5" />,
};

const MaterialsPage: React.FC = () => {
  const { sectionId } = useParams<{ sectionId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { materials, loading, error } = useAppSelector((state) => state.materials);
  const { currentSection } = useAppSelector((state) => state.sections);
  
  const sectionName = searchParams.get('name') || 'Section';
  const curriculumId = searchParams.get('curriculumId');
  const curriculumName = searchParams.get('curriculumName') || 'Curriculum';
  
  const [addMaterialDialog, setAddMaterialDialog] = useState(false);
  const [editMaterialDialog, setEditMaterialDialog] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedMaterial, setSelectedMaterial] = useState<{ id: string; title: string } | null>(null);
  // Embedded video preview — same iframe player students use, so embedding issues show here too.
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<{ url: string; title: string; type: string } | null>(null);

  const isVideoMaterial = (material: any) =>
    material.type?.toLowerCase() === 'video' ||
    (!!material.url && (isYoutubeUrl(material.url) || material.url.includes('youtube.com') || material.url.includes('youtu.be')));

  const playMaterialVideo = (material: any) => {
    if (!material.url) { toast.error('No URL set for this material'); return; }
    let videoUrl = material.url;
    let videoType = (material.type || 'video').toLowerCase();
    if (isYoutubeUrl(material.url) || material.url.includes('youtube.com') || material.url.includes('youtu.be')) {
      videoUrl = getYoutubeEmbedUrl(material.url) || material.url;
      videoType = 'youtube';
    }
    setSelectedVideo({ url: videoUrl, title: material.title, type: videoType });
    setVideoModalOpen(true);
  };
  const [materialVisibilityDate, setMaterialVisibilityDate] = useState<Date | undefined>(undefined);
  const [materialScheduleType, setMaterialScheduleType] = useState<'date' | 'day'>('date');
  const [materialScheduleDays, setMaterialScheduleDays] = useState<string[]>([]);
  const [editMaterialVisibilityDate, setEditMaterialVisibilityDate] = useState<Date | undefined>(undefined);
  const [editMaterialScheduleType, setEditMaterialScheduleType] = useState<'date' | 'day'>('date');
  const [editMaterialScheduleDays, setEditMaterialScheduleDays] = useState<string[]>([]);
  const [editingMaterialHasAutomation, setEditingMaterialHasAutomation] = useState(false);
  // Webinar send schedule (webinar_schedules_for_students) — deliberately separate
  // state from the video schedule above, so the two features never share a field.
  const [webinarLink, setWebinarLink] = useState<string>('');
  const [webinarLinkMode, setWebinarLinkMode] = useState<'single' | 'multiple'>('single');
  const [webinarScheduleType, setWebinarScheduleType] = useState<'date' | 'day'>('date');
  const [webinarScheduleDate, setWebinarScheduleDate] = useState<Date | undefined>(undefined);
  const [webinarScheduleDays, setWebinarScheduleDays] = useState<string[]>([]);
  const [editWebinarLink, setEditWebinarLink] = useState<string>('');
  const [editWebinarLinkMode, setEditWebinarLinkMode] = useState<'single' | 'multiple'>('single');
  const [editWebinarScheduleType, setEditWebinarScheduleType] = useState<'date' | 'day'>('date');
  const [editWebinarScheduleDate, setEditWebinarScheduleDate] = useState<Date | undefined>(undefined);
  const [editWebinarScheduleDays, setEditWebinarScheduleDays] = useState<string[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [studentDisplayDate, setStudentDisplayDate] = useState<Date | undefined>(undefined);
  const [enrolledStudents, setEnrolledStudents] = useState<Array<{_id: string, first_name: string, last_name: string, email: string, display_date: Date}>>([]);
  const [allStudents, setAllStudents] = useState<Array<{_id: string, first_name: string, last_name: string, email: string}>>([]);
  const [studentSearchQuery, setStudentSearchQuery] = useState<string>('');
  const [studentComboboxOpen, setStudentComboboxOpen] = useState(false);
  const user = useAppSelector(state => state.user.user);
  
  // Check if section has video schedules automation enabled
  const hasVideoSchedulesAutomation = currentSection?.automation === true && 
    currentSection?.automation_type === 'video_schedules_for_trainers';
  
  // Check if section has monthly_schedule automation enabled
  const hasMonthlyScheduleAutomation = currentSection?.automation === true &&
    currentSection?.automation_type === 'monthly_schedule';

  // Check if section sends webinar links over WhatsApp instead of showing materials
  const hasWebinarSchedulesAutomation = currentSection?.automation === true &&
    currentSection?.automation_type === 'webinar_schedules_for_students';
  
  const form = useForm<MaterialFormData>({
    defaultValues: {
      title: '',
      description: '',
      type: 'document',
      url: '',
      content: '',
      is_required: false,
      material_order: 0,
      display: 'all',
    },
  });

  useEffect(() => {
    if (sectionId) {
      dispatch(fetchMaterialsBySection(sectionId));
      dispatch(fetchSectionById(sectionId));
    }
    
    return () => {
      dispatch(clearMaterials());
    };
  }, [dispatch, sectionId]);

  // Fetch all registered students
  const fetchAllStudents = async () => {
    if (!user?.accessToken) return;

    try {
      let allStudentsData: Array<{_id: string, first_name: string, last_name: string, email: string}> = [];
      let nextToken: string | null = null;
      let hasMore = true;
      const maxIterations = 100;
      let iterations = 0;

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
        
        const mappedStudents = students.map((s: any) => ({
          _id: s._id || s.id,
          first_name: s.first_name || '',
          last_name: s.last_name || '',
          email: s.email || '',
        }));
        
        allStudentsData = [...allStudentsData, ...mappedStudents];
        
        nextToken = data.data?.nextToken || null;
        hasMore = !!nextToken && students.length > 0;
        iterations++;
      }

      setAllStudents(allStudentsData);
    } catch (error) {
      console.error("Error fetching students:", error);
      toast.error("Failed to load students");
    }
  };

  const handleAddMaterial = async (data: MaterialFormData) => {
    if (!sectionId) return;
    
    // Validate the schedule only if video schedules automation is enabled AND the fields are visible
    // Skip validation if section has monthly_schedule automation (fields are hidden)
    if (hasVideoSchedulesAutomation && !hasMonthlyScheduleAutomation) {
      if (materialScheduleType === 'day') {
        if (materialScheduleDays.length === 0) {
          toast.error('Please select at least one day for day-wise scheduling');
          return;
        }
      } else if (!materialVisibilityDate) {
        toast.error('Please select a material visibility date');
        return;
      }
    }

    // Validate for monthly_schedule: student and date must be selected
    if (hasMonthlyScheduleAutomation) {
      if (!selectedStudentId || !studentDisplayDate) {
        toast.error('Please select a student and display date for monthly schedule');
        return;
      }
    }

    // Validate the webinar send schedule. Without a link there is nothing to send,
    // and without a schedule the link would silently never go out.
    if (hasWebinarSchedulesAutomation) {
      if (!webinarLink.trim()) {
        toast.error('Please enter a webinar link');
        return;
      }
      if (webinarScheduleType === 'day') {
        if (webinarScheduleDays.length === 0) {
          toast.error('Please select at least one day to send the webinar link');
          return;
        }
      } else if (!webinarScheduleDate) {
        toast.error('Please select a date to send the webinar link');
        return;
      }
    }

    try {
      // Set the order to be after the last material
      const maxOrder = materials.reduce((max, material) => 
        Math.max(max, material.material_order), 0
      );
      
      const materialData: any = {
        section_id: sectionId,
        title: data.title,
        description: data.description,
        type: data.type,
        url: data.url,
        content: data.content,
        is_required: data.is_required,
        material_order: maxOrder + 1,
        display: data.display,
      };

      // If section has video schedules automation, include the schedule.
      // Date-wise: a date-only string (yyyy-MM-dd) the server anchors to IST midnight.
      // Day-wise: recurring weekday names - visible every matching IST weekday.
      if (hasVideoSchedulesAutomation && !hasMonthlyScheduleAutomation) {
        if (materialScheduleType === 'day' && materialScheduleDays.length > 0) {
          materialData.automate = true;
          materialData.schedule_type = 'day';
          materialData.schedule_days = materialScheduleDays;
        } else if (materialVisibilityDate) {
          materialData.automate = true;
          materialData.schedule_type = 'date';
          materialData.schedule_date = format(materialVisibilityDate, 'yyyy-MM-dd');
        }
      }

      // If section sends webinar links, include the link and its send schedule.
      // Note these are separate fields from the video schedule above, and
      // `automate` is deliberately NOT set — a webinar material is never rendered.
      if (hasWebinarSchedulesAutomation) {
        materialData.webinar_link = webinarLink.trim();
        materialData.webinar_link_mode = webinarLinkMode;
        if (webinarScheduleType === 'day') {
          materialData.webinar_schedule_type = 'day';
          materialData.webinar_schedule_days = webinarScheduleDays;
        } else if (webinarScheduleDate) {
          materialData.webinar_schedule_type = 'date';
          materialData.webinar_schedule_date = format(webinarScheduleDate, 'yyyy-MM-dd');
        }
      }

      // If monthly_schedule, include user_display_dates
      if (hasMonthlyScheduleAutomation && selectedStudentId && studentDisplayDate) {
        materialData.user_display_dates = [{
          user_id: selectedStudentId,
          display_date: format(studentDisplayDate, 'yyyy-MM-dd')
        }];
      }

      await dispatch(createMaterial(materialData)).unwrap();
      
      // Re-fetch all materials to pick up cascaded date changes from monthly_schedule
      if (sectionId) {
        await dispatch(fetchMaterialsBySection(sectionId)).unwrap();
      }
      
      toast.success('Material created successfully');
      setAddMaterialDialog(false);
      setMaterialVisibilityDate(undefined);
      setMaterialScheduleType('date');
      setMaterialScheduleDays([]);
      setWebinarLink('');
      setWebinarLinkMode('single');
      setWebinarScheduleType('date');
      setWebinarScheduleDate(undefined);
      setWebinarScheduleDays([]);
      setSelectedStudentId('');
      setStudentDisplayDate(undefined);
      setStudentSearchQuery('');
      setAllStudents([]);
      form.reset();
    } catch (error: any) {
      toast.error(error || 'Failed to create material');
    }
  };

  const handleEditMaterial = async (data: MaterialFormData) => {
    if (!selectedMaterial) return;
    
    // Check if section has monthly_schedule automation
    const isMonthlySchedule = hasMonthlyScheduleAutomation;

    // Validate for monthly_schedule: student and date must be selected
    if (isMonthlySchedule) {
      if (!selectedStudentId || !studentDisplayDate) {
        toast.error('Please select a student and display date for monthly schedule');
        return;
      }
    }
    
    // Validate the schedule if material has automation or section has video schedules automation
    // But skip validation if section has monthly_schedule automation (fields are hidden)
    if ((editingMaterialHasAutomation || hasVideoSchedulesAutomation) && !hasMonthlyScheduleAutomation) {
      if (editMaterialScheduleType === 'day') {
        if (editMaterialScheduleDays.length === 0) {
          toast.error('Please select at least one day for day-wise scheduling');
          return;
        }
      } else if (!editMaterialVisibilityDate) {
        toast.error('Please select a material visibility date');
        return;
      }
    }

    // Validate the webinar send schedule
    if (hasWebinarSchedulesAutomation) {
      if (!editWebinarLink.trim()) {
        toast.error('Please enter a webinar link');
        return;
      }
      if (editWebinarScheduleType === 'day') {
        if (editWebinarScheduleDays.length === 0) {
          toast.error('Please select at least one day to send the webinar link');
          return;
        }
      } else if (!editWebinarScheduleDate) {
        toast.error('Please select a date to send the webinar link');
        return;
      }
    }

    try {
      const updateData: any = {
        id: selectedMaterial.id,
        title: data.title,
        description: data.description,
        type: data.type,
        url: data.url,
        content: data.content,
        is_required: data.is_required,
        material_order: data.material_order,
        display: data.display,
      };

      // If monthly_schedule, update user_display_dates
      if (isMonthlySchedule && selectedStudentId && studentDisplayDate) {
        // Get current material to access user_display_dates
        const currentMaterial = materials.find(m => m._id === selectedMaterial.id) as any;
        const currentUserDisplayDates = currentMaterial?.user_display_dates || [];
        
        // Find if user already has an entry (handle populated objects and raw strings)
        const existingIndex = currentUserDisplayDates.findIndex((entry: any) => {
          if (!entry.user_id) return false;
          const entryUserId = typeof entry.user_id === 'object' && entry.user_id._id
            ? String(entry.user_id._id)
            : String(entry.user_id);
          return entryUserId === selectedStudentId;
        });
        
        const newUserDisplayEntry = {
          user_id: selectedStudentId,
          // Date-only string preserves the picked calendar day; server anchors it to IST midnight
          display_date: format(studentDisplayDate, 'yyyy-MM-dd')
        };
        
        let updatedUserDisplayDates;
        if (existingIndex >= 0) {
          // Update existing entry
          updatedUserDisplayDates = [...currentUserDisplayDates];
          updatedUserDisplayDates[existingIndex] = newUserDisplayEntry;
        } else {
          // Add new entry
          updatedUserDisplayDates = [...currentUserDisplayDates, newUserDisplayEntry];
        }
        
        updateData.user_display_dates = updatedUserDisplayDates;
      }

      // If material has automation or section has video schedules automation, include the schedule.
      // Skipped entirely for monthly_schedule sections - they use user_display_dates instead,
      // and the schedule fields are hidden in that case.
      if (!isMonthlySchedule && (editingMaterialHasAutomation || hasVideoSchedulesAutomation)) {
        if (editMaterialScheduleType === 'day' && editMaterialScheduleDays.length > 0) {
          // Day-wise: visible every selected IST weekday, midnight to midnight
          updateData.automate = true;
          updateData.schedule_type = 'day';
          updateData.schedule_days = editMaterialScheduleDays;
        } else if (editMaterialScheduleType === 'date' && editMaterialVisibilityDate) {
          // Date-wise: date-only string preserves the picked calendar day; server anchors it to IST midnight
          updateData.automate = true;
          updateData.schedule_type = 'date';
          updateData.schedule_date = format(editMaterialVisibilityDate, 'yyyy-MM-dd');
        } else if (editingMaterialHasAutomation && editMaterialScheduleType === 'date' && !editMaterialVisibilityDate) {
          // If editing a material that had automation but user removes the date, disable automation
          updateData.automate = false;
        }
      }

      // Webinar send config. Separate from the video schedule above; `automate` is
      // never touched here so the two features stay independent.
      if (hasWebinarSchedulesAutomation) {
        updateData.webinar_link = editWebinarLink.trim();
        updateData.webinar_link_mode = editWebinarLinkMode;
        if (editWebinarScheduleType === 'day') {
          updateData.webinar_schedule_type = 'day';
          updateData.webinar_schedule_days = editWebinarScheduleDays;
        } else if (editWebinarScheduleDate) {
          updateData.webinar_schedule_type = 'date';
          updateData.webinar_schedule_date = format(editWebinarScheduleDate, 'yyyy-MM-dd');
          updateData.webinar_schedule_days = [];
        }
      }

      await dispatch(updateMaterial(updateData)).unwrap();
      
      // Re-fetch all materials to pick up cascaded date changes from monthly_schedule
      if (sectionId) {
        await dispatch(fetchMaterialsBySection(sectionId)).unwrap();
      }
      
      toast.success('Material updated successfully');
      setEditMaterialDialog(false);
      setSelectedMaterial(null);
      setEditMaterialVisibilityDate(undefined);
      setEditMaterialScheduleType('date');
      setEditMaterialScheduleDays([]);
      setEditingMaterialHasAutomation(false);
      setEditWebinarLink('');
      setEditWebinarLinkMode('single');
      setEditWebinarScheduleType('date');
      setEditWebinarScheduleDate(undefined);
      setEditWebinarScheduleDays([]);
      setSelectedStudentId('');
      setStudentDisplayDate(undefined);
      form.reset();
    } catch (error: any) {
      toast.error(error || 'Failed to update material');
    }
  };

  const handleDeleteMaterial = async () => {
    if (!selectedMaterial) return;
    
    try {
      await dispatch(deleteMaterial(selectedMaterial.id)).unwrap();
      toast.success('Material deleted successfully');
      setDeleteDialogOpen(false);
      setSelectedMaterial(null);
    } catch (error: any) {
      toast.error(error || 'Failed to delete material');
    }
  };

  const handleBackToSections = () => {
    if (curriculumId) {
      // Navigate to the sections page for this curriculum
      navigate(`/admin/sections/${curriculumId}?name=${encodeURIComponent(curriculumName)}`);
    } else {
      // Try to go back, fallback to courses if no history
      if (window.history.length > 1) {
        navigate(-1);
      } else {
        navigate('/admin/courses');
      }
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      {/* Header with breadcrumb */}
      <div className="mb-6">
        <div className="flex items-center mb-2">
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={handleBackToSections}
            className="mr-2"
          >
            <ArrowLeft className="h-4 w-4 mr-1" /> Back to Sections
          </Button>
        </div>
        <h1 className="text-3xl font-bold text-gray-900">Materials for {sectionName}</h1>
        <p className="text-gray-500 mt-1">Manage learning materials for this section</p>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end mb-6">
        <Button 
          onClick={() => setAddMaterialDialog(true)}
          className="flex items-center"
        >
          <Plus className="h-4 w-4 mr-2" />
          Add Material
        </Button>
      </div>

      {/* Materials List */}
      <div className="bg-white rounded-lg shadow">
        {loading ? (
          <div className="p-8 text-center">
            <p className="text-gray-500">Loading materials...</p>
          </div>
        ) : materials.length === 0 ? (
          <div className="p-16 text-center">
            <FileText className="mx-auto h-12 w-12 text-gray-300 mb-4" strokeWidth={1.5} />
            <div className="text-gray-400 text-lg font-medium">No materials found</div>
            <p className="text-gray-400 mt-1">Get started by adding a material</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {materials.map((material) => (
              <div
                key={material._id}
                className="p-4 hover:bg-gray-50 flex items-center justify-between"
              >
                <div className="flex items-center space-x-3 flex-1">
                  <GripVertical className="h-5 w-5 text-gray-400" />
                  <div className="text-gray-500">
                    {materialTypeIcons[material.type]}
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-900">{material.title}</h3>
                    {material.description && (
                      <p className="text-sm text-gray-500 mt-1">{material.description}</p>
                    )}
                    <div className="flex items-center space-x-4 mt-2">
                      <span className="text-xs text-gray-500">Order: {material.material_order}</span>
                      <span className="text-xs text-gray-500 capitalize">{material.type}</span>
                      {material.is_required && (
                        <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">
                          Required
                        </span>
                      )}
                      {material.url && (
                        isVideoMaterial(material) ? (
                          <button
                            type="button"
                            className="text-xs text-blue-600 hover:underline inline-flex items-center gap-1"
                            onClick={(e) => { e.stopPropagation(); playMaterialVideo(material); }}
                          >
                            <Play className="h-3 w-3" /> Play video
                          </button>
                        ) : (
                          <a
                            href={material.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-blue-600 hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            View Resource
                          </a>
                        )
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      const currentMaterial = materials.find(m => m._id === material._id);
                      if (currentMaterial) {
                        setSelectedMaterial({ id: material._id, title: material.title });
                        form.setValue('title', currentMaterial.title);
                        form.setValue('description', currentMaterial.description || '');
                        form.setValue('type', currentMaterial.type);
                        form.setValue('url', currentMaterial.url || '');
                        form.setValue('content', currentMaterial.content || '');
                        form.setValue('is_required', currentMaterial.is_required);
                        form.setValue('material_order', currentMaterial.material_order);
                        form.setValue('display', currentMaterial.display || 'all');
                        // Set automation fields if material has automation
                        const hasAutomation = currentMaterial.automate === true;
                        setEditingMaterialHasAutomation(hasAutomation);
                        setEditMaterialScheduleType(currentMaterial.schedule_type === 'day' ? 'day' : 'date');
                        setEditMaterialScheduleDays(currentMaterial.schedule_days || []);
                        setEditMaterialVisibilityDate(currentMaterial.schedule_date ? istDateToLocalPickerDate(currentMaterial.schedule_date) : undefined);
                        // Webinar send config (webinar_schedules_for_students)
                        setEditWebinarLink((currentMaterial as any).webinar_link || '');
                        setEditWebinarLinkMode((currentMaterial as any).webinar_link_mode === 'multiple' ? 'multiple' : 'single');
                        setEditWebinarScheduleType((currentMaterial as any).webinar_schedule_type === 'day' ? 'day' : 'date');
                        setEditWebinarScheduleDays((currentMaterial as any).webinar_schedule_days || []);
                        setEditWebinarScheduleDate((currentMaterial as any).webinar_schedule_date ? istDateToLocalPickerDate((currentMaterial as any).webinar_schedule_date) : undefined);

                        // Check if section has monthly_schedule automation
                        if (hasMonthlyScheduleAutomation) {
                          fetchAllStudents();
                          // Extract students from user_display_dates for display dates
                          const studentsFromDisplayDates: Array<{_id: string, first_name: string, last_name: string, email: string, display_date: Date}> = [];
                          if (currentMaterial.user_display_dates && Array.isArray(currentMaterial.user_display_dates)) {
                            currentMaterial.user_display_dates.forEach((entry: any) => {
                              if (entry.user_id) {
                                const userId = typeof entry.user_id === 'object' ? (entry.user_id._id || entry.user_id.id) : entry.user_id;
                                const userData = typeof entry.user_id === 'object' ? entry.user_id : null;
                                if (userId && userData) {
                                  studentsFromDisplayDates.push({
                                    _id: userId,
                                    first_name: userData.first_name || '',
                                    last_name: userData.last_name || '',
                                    email: userData.email || '',
                                    display_date: entry.display_date ? istDateToLocalPickerDate(entry.display_date) : new Date()
                                  });
                                }
                              }
                            });
                          }
                          setEnrolledStudents(studentsFromDisplayDates);
                          
                          // Pre-select the first student if any exist, and set their display date
                          if (studentsFromDisplayDates.length > 0) {
                            const firstStudent = studentsFromDisplayDates[0];
                            setSelectedStudentId(firstStudent._id);
                            setStudentDisplayDate(firstStudent.display_date);
                          } else {
                            setSelectedStudentId('');
                            setStudentDisplayDate(undefined);
                          }
                        } else {
                          setEnrolledStudents([]);
                          setAllStudents([]);
                          setSelectedStudentId('');
                          setStudentDisplayDate(undefined);
                        }
                        
                        setStudentSearchQuery('');
                        
                        setEditMaterialDialog(true);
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
                      setSelectedMaterial({ id: material._id, title: material.title });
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

      {/* Add Material Dialog */}
      <Dialog open={addMaterialDialog} onOpenChange={setAddMaterialDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add New Material</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleAddMaterial)}>
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Material Title</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Introduction Video" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Material Type</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select a type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="video">Video</SelectItem>
                          <SelectItem value="document">Document</SelectItem>
                          <SelectItem value="quiz">Quiz</SelectItem>
                          <SelectItem value="assignment">Assignment</SelectItem>
                          <SelectItem value="reading">Reading</SelectItem>
                          <SelectItem value="exercise">Exercise</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem className="mt-4">
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Brief description of the material" 
                        {...field} 
                        rows={3}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="url"
                render={({ field }) => (
                  <FormItem className="mt-4">
                    <FormLabel>Resource URL (Optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="https://example.com/resource" {...field} />
                    </FormControl>
                    <FormDescription>
                      External link to the resource (video, document, etc.)
                    </FormDescription>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="content"
                render={({ field }) => (
                  <FormItem className="mt-4">
                    <FormLabel>Content (Optional)</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Additional content or instructions" 
                        {...field} 
                        rows={4}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="display"
                render={({ field }) => (
                  <FormItem className="mt-4">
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
                      Control who can see this material
                    </FormDescription>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="is_required"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 mt-4">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>
                        Required Material
                      </FormLabel>
                      <FormDescription>
                        Students must complete this material
                      </FormDescription>
                    </div>
                  </FormItem>
                )}
              />
              {hasVideoSchedulesAutomation && !hasMonthlyScheduleAutomation && (
                <>
                  <FormItem className="mt-4">
                    <FormLabel>Schedule Type <span className="text-red-500">*</span></FormLabel>
                    <Select
                      value={materialScheduleType}
                      onValueChange={(value) => setMaterialScheduleType(value as 'date' | 'day')}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select schedule type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="date">Date-wise (specific date)</SelectItem>
                        <SelectItem value="day">Day-wise (every week on chosen days)</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Date-wise: visible for 48 hours from the chosen date. Day-wise: visible every selected weekday from midnight to midnight.
                    </FormDescription>
                  </FormItem>
                  {materialScheduleType === 'date' ? (
                    <FormItem className="mt-4">
                      <FormLabel>Material Visibility Date <span className="text-red-500">*</span></FormLabel>
                      <FormControl>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              className={cn(
                                "w-full justify-start text-left font-normal",
                                !materialVisibilityDate && "text-muted-foreground"
                              )}
                            >
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {materialVisibilityDate ? format(materialVisibilityDate, "PPP") : "Pick a date"}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={materialVisibilityDate}
                              onSelect={setMaterialVisibilityDate}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </FormControl>
                      <FormDescription>
                        Select the date when this material should be visible
                      </FormDescription>
                    </FormItem>
                  ) : (
                    <FormItem className="mt-4">
                      <FormLabel>Visible On Days <span className="text-red-500">*</span></FormLabel>
                      <div className="grid grid-cols-2 gap-2 mt-1">
                        {WEEKDAY_OPTIONS.map((day) => (
                          <label
                            key={day.value}
                            className="flex items-center gap-2 text-sm font-normal cursor-pointer"
                          >
                            <Checkbox
                              checked={materialScheduleDays.includes(day.value)}
                              onCheckedChange={(checked) => {
                                setMaterialScheduleDays((prev) =>
                                  checked ? [...prev, day.value] : prev.filter((d) => d !== day.value)
                                );
                              }}
                            />
                            {day.label}
                          </label>
                        ))}
                      </div>
                      <FormDescription>
                        The material will be visible every selected day (midnight to midnight) and hidden on all other days
                      </FormDescription>
                    </FormItem>
                  )}
                </>
              )}
              {hasWebinarSchedulesAutomation && (
                <>
                  <FormItem className="mt-4">
                    <FormLabel>Webinar Link <span className="text-red-500">*</span></FormLabel>
                    <FormControl>
                      <Input
                        placeholder="https://event.webinarjam.com/k50r1k/register/abc123"
                        value={webinarLink}
                        onChange={(e) => setWebinarLink(e.target.value)}
                      />
                    </FormControl>
                    <FormDescription>
                      Sent to enrolled students on WhatsApp as a "Join Now" button. A link outside the approved base URL still sends, but with the link written in the message body instead.
                    </FormDescription>
                  </FormItem>
                  <FormItem className="mt-4">
                    <FormLabel>Link Type <span className="text-red-500">*</span></FormLabel>
                    <Select
                      value={webinarLinkMode}
                      onValueChange={(value) => setWebinarLinkMode(value as 'single' | 'multiple')}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select link type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="single">Single webinar (registration link)</SelectItem>
                        <SelectItem value="multiple">Multiple webinars (listing page)</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Chooses which approved WhatsApp template is used
                    </FormDescription>
                  </FormItem>
                  <FormItem className="mt-4">
                    <FormLabel>Send Schedule <span className="text-red-500">*</span></FormLabel>
                    <Select
                      value={webinarScheduleType}
                      onValueChange={(value) => setWebinarScheduleType(value as 'date' | 'day')}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select schedule type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="date">Date-wise (send once, on a specific date)</SelectItem>
                        <SelectItem value="day">Day-wise (send every week on chosen days)</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      The link goes out from 8:00 AM IST on each scheduled day
                    </FormDescription>
                  </FormItem>
                  {webinarScheduleType === 'date' ? (
                    <FormItem className="mt-4">
                      <FormLabel>Send Date <span className="text-red-500">*</span></FormLabel>
                      <FormControl>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              className={cn(
                                "w-full justify-start text-left font-normal",
                                !webinarScheduleDate && "text-muted-foreground"
                              )}
                            >
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {webinarScheduleDate ? format(webinarScheduleDate, "PPP") : "Pick a date"}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={webinarScheduleDate}
                              onSelect={setWebinarScheduleDate}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </FormControl>
                      <FormDescription>
                        The link is sent once, on this date only
                      </FormDescription>
                    </FormItem>
                  ) : (
                    <FormItem className="mt-4">
                      <FormLabel>Send On Days <span className="text-red-500">*</span></FormLabel>
                      <div className="grid grid-cols-2 gap-2 mt-1">
                        {WEEKDAY_OPTIONS.map((day) => (
                          <label
                            key={day.value}
                            className="flex items-center gap-2 text-sm font-normal cursor-pointer"
                          >
                            <Checkbox
                              checked={webinarScheduleDays.includes(day.value)}
                              onCheckedChange={(checked) => {
                                setWebinarScheduleDays((prev) =>
                                  checked ? [...prev, day.value] : prev.filter((d) => d !== day.value)
                                );
                              }}
                            />
                            {day.label}
                          </label>
                        ))}
                      </div>
                      <FormDescription>
                        The link is sent every selected weekday
                      </FormDescription>
                    </FormItem>
                  )}
                </>
              )}
              {hasMonthlyScheduleAutomation && (
                <>
                  <FormItem className="mt-4">
                    <FormLabel>Student Name <span className="text-red-500">*</span></FormLabel>
                    <FormControl>
                      <Popover open={studentComboboxOpen} onOpenChange={setStudentComboboxOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            role="combobox"
                            aria-expanded={studentComboboxOpen}
                            className="w-full justify-between"
                            onClick={() => {
                              if (allStudents.length === 0) {
                                fetchAllStudents();
                              }
                            }}
                          >
                            {selectedStudentId && allStudents.find(s => s._id === selectedStudentId)
                              ? `${allStudents.find(s => s._id === selectedStudentId)?.first_name} ${allStudents.find(s => s._id === selectedStudentId)?.last_name} (${allStudents.find(s => s._id === selectedStudentId)?.email})`
                              : "Search student by name or email..."}
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                          <Command shouldFilter={false}>
                            <CommandInput
                              placeholder="Search by name or email..."
                              value={studentSearchQuery}
                              onValueChange={setStudentSearchQuery}
                            />
                            <CommandList>
                              <CommandEmpty>No students found.</CommandEmpty>
                              <CommandGroup>
                                {allStudents
                                  .filter((student) => {
                                    const searchLower = studentSearchQuery.toLowerCase();
                                    const fullName = `${student.first_name} ${student.last_name}`.toLowerCase();
                                    const email = student.email.toLowerCase();
                                    return fullName.includes(searchLower) || email.includes(searchLower);
                                  })
                                  .map((student) => {
                                    const isSelected = selectedStudentId === student._id;
                                    return (
                                      <CommandItem
                                        key={student._id}
                                        value={student._id}
                                        onSelect={() => {
                                          setSelectedStudentId(student._id);
                                          setStudentComboboxOpen(false);
                                          setStudentSearchQuery('');
                                        }}
                                      >
                                        <Check
                                          className={cn(
                                            "mr-2 h-4 w-4",
                                            isSelected ? "opacity-100" : "opacity-0"
                                          )}
                                        />
                                        <div className="flex-1">
                                          <div className="font-medium">
                                            {student.first_name} {student.last_name}
                                          </div>
                                          <div className="text-sm text-gray-500">
                                            {student.email}
                                          </div>
                                        </div>
                                      </CommandItem>
                                    );
                                  })}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </FormControl>
                    <FormDescription>
                      Search and select a student by name or email.
                    </FormDescription>
                  </FormItem>
                  <FormItem className="mt-4">
                    <FormLabel>Display Date <span className="text-red-500">*</span></FormLabel>
                    <FormControl>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            className={cn(
                              "w-full justify-start text-left font-normal",
                              !studentDisplayDate && "text-muted-foreground"
                            )}
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {studentDisplayDate ? format(studentDisplayDate, "PPP") : "Pick a display date"}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={studentDisplayDate}
                            onSelect={setStudentDisplayDate}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </FormControl>
                    <FormDescription>
                      Select the date when this material should be displayed for the selected student.
                    </FormDescription>
                  </FormItem>
                </>
              )}
              <DialogFooter className="mt-6">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setAddMaterialDialog(false);
                    setMaterialVisibilityDate(undefined);
                    setSelectedStudentId('');
                    setStudentDisplayDate(undefined);
                    setStudentSearchQuery('');
                    setAllStudents([]);
                    form.reset();
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit">Add Material</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Edit Material Dialog */}
      <Dialog open={editMaterialDialog} onOpenChange={setEditMaterialDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Material</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleEditMaterial)}>
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Material Title</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Introduction Video" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Material Type</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select a type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="video">Video</SelectItem>
                          <SelectItem value="document">Document</SelectItem>
                          <SelectItem value="quiz">Quiz</SelectItem>
                          <SelectItem value="assignment">Assignment</SelectItem>
                          <SelectItem value="reading">Reading</SelectItem>
                          <SelectItem value="exercise">Exercise</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem className="mt-4">
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Brief description of the material" 
                        {...field} 
                        rows={3}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="url"
                render={({ field }) => (
                  <FormItem className="mt-4">
                    <FormLabel>Resource URL (Optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="https://example.com/resource" {...field} />
                    </FormControl>
                    <FormDescription>
                      External link to the resource (video, document, etc.)
                    </FormDescription>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="content"
                render={({ field }) => (
                  <FormItem className="mt-4">
                    <FormLabel>Content (Optional)</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Additional content or instructions" 
                        {...field} 
                        rows={4}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="is_required"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 mt-4">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>
                        Required Material
                      </FormLabel>
                      <FormDescription>
                        Students must complete this material
                      </FormDescription>
                    </div>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="display"
                render={({ field }) => (
                  <FormItem className="mt-4">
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
                      Control who can see this material
                    </FormDescription>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="material_order"
                render={({ field }) => (
                  <FormItem className="mt-4">
                    <FormLabel>Material Order</FormLabel>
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
              {(editingMaterialHasAutomation || hasVideoSchedulesAutomation) && !hasMonthlyScheduleAutomation && (
                <>
                  <FormItem className="mt-4">
                    <FormLabel>Schedule Type <span className="text-red-500">*</span></FormLabel>
                    <Select
                      value={editMaterialScheduleType}
                      onValueChange={(value) => setEditMaterialScheduleType(value as 'date' | 'day')}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select schedule type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="date">Date-wise (specific date)</SelectItem>
                        <SelectItem value="day">Day-wise (every week on chosen days)</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Date-wise: visible for 48 hours from the chosen date. Day-wise: visible every selected weekday from midnight to midnight.
                    </FormDescription>
                  </FormItem>
                  {editMaterialScheduleType === 'date' ? (
                    <FormItem className="mt-4">
                      <FormLabel>Material Visibility Date <span className="text-red-500">*</span></FormLabel>
                      <FormControl>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              className={cn(
                                "w-full justify-start text-left font-normal",
                                !editMaterialVisibilityDate && "text-muted-foreground"
                              )}
                            >
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {editMaterialVisibilityDate ? format(editMaterialVisibilityDate, "PPP") : "Pick a date"}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={editMaterialVisibilityDate}
                              onSelect={setEditMaterialVisibilityDate}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </FormControl>
                      <FormDescription>
                        Select the date when this material should be visible
                      </FormDescription>
                    </FormItem>
                  ) : (
                    <FormItem className="mt-4">
                      <FormLabel>Visible On Days <span className="text-red-500">*</span></FormLabel>
                      <div className="grid grid-cols-2 gap-2 mt-1">
                        {WEEKDAY_OPTIONS.map((day) => (
                          <label
                            key={day.value}
                            className="flex items-center gap-2 text-sm font-normal cursor-pointer"
                          >
                            <Checkbox
                              checked={editMaterialScheduleDays.includes(day.value)}
                              onCheckedChange={(checked) => {
                                setEditMaterialScheduleDays((prev) =>
                                  checked ? [...prev, day.value] : prev.filter((d) => d !== day.value)
                                );
                              }}
                            />
                            {day.label}
                          </label>
                        ))}
                      </div>
                      <FormDescription>
                        The material will be visible every selected day (midnight to midnight) and hidden on all other days
                      </FormDescription>
                    </FormItem>
                  )}
                </>
              )}
              {hasWebinarSchedulesAutomation && (
                <>
                  <FormItem className="mt-4">
                    <FormLabel>Webinar Link <span className="text-red-500">*</span></FormLabel>
                    <FormControl>
                      <Input
                        placeholder="https://event.webinarjam.com/k50r1k/register/abc123"
                        value={editWebinarLink}
                        onChange={(e) => setEditWebinarLink(e.target.value)}
                      />
                    </FormControl>
                    <FormDescription>
                      Sent to enrolled students on WhatsApp as a "Join Now" button
                    </FormDescription>
                  </FormItem>
                  <FormItem className="mt-4">
                    <FormLabel>Link Type <span className="text-red-500">*</span></FormLabel>
                    <Select
                      value={editWebinarLinkMode}
                      onValueChange={(value) => setEditWebinarLinkMode(value as 'single' | 'multiple')}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select link type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="single">Single webinar (registration link)</SelectItem>
                        <SelectItem value="multiple">Multiple webinars (listing page)</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                  <FormItem className="mt-4">
                    <FormLabel>Send Schedule <span className="text-red-500">*</span></FormLabel>
                    <Select
                      value={editWebinarScheduleType}
                      onValueChange={(value) => setEditWebinarScheduleType(value as 'date' | 'day')}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select schedule type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="date">Date-wise (send once, on a specific date)</SelectItem>
                        <SelectItem value="day">Day-wise (send every week on chosen days)</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      The link goes out from 8:00 AM IST on each scheduled day
                    </FormDescription>
                  </FormItem>
                  {editWebinarScheduleType === 'date' ? (
                    <FormItem className="mt-4">
                      <FormLabel>Send Date <span className="text-red-500">*</span></FormLabel>
                      <FormControl>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              className={cn(
                                "w-full justify-start text-left font-normal",
                                !editWebinarScheduleDate && "text-muted-foreground"
                              )}
                            >
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {editWebinarScheduleDate ? format(editWebinarScheduleDate, "PPP") : "Pick a date"}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={editWebinarScheduleDate}
                              onSelect={setEditWebinarScheduleDate}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </FormControl>
                      <FormDescription>
                        The link is sent once, on this date only
                      </FormDescription>
                    </FormItem>
                  ) : (
                    <FormItem className="mt-4">
                      <FormLabel>Send On Days <span className="text-red-500">*</span></FormLabel>
                      <div className="grid grid-cols-2 gap-2 mt-1">
                        {WEEKDAY_OPTIONS.map((day) => (
                          <label
                            key={day.value}
                            className="flex items-center gap-2 text-sm font-normal cursor-pointer"
                          >
                            <Checkbox
                              checked={editWebinarScheduleDays.includes(day.value)}
                              onCheckedChange={(checked) => {
                                setEditWebinarScheduleDays((prev) =>
                                  checked ? [...prev, day.value] : prev.filter((d) => d !== day.value)
                                );
                              }}
                            />
                            {day.label}
                          </label>
                        ))}
                      </div>
                      <FormDescription>
                        The link is sent every selected weekday
                      </FormDescription>
                    </FormItem>
                  )}
                </>
              )}
              {hasMonthlyScheduleAutomation && (
                <>
                  <FormItem className="mt-4">
                    <FormLabel>Student Name <span className="text-red-500">*</span></FormLabel>
                    <FormControl>
                      <Popover open={studentComboboxOpen} onOpenChange={setStudentComboboxOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            role="combobox"
                            aria-expanded={studentComboboxOpen}
                            className="w-full justify-between"
                          >
                            {selectedStudentId && allStudents.find(s => s._id === selectedStudentId)
                              ? `${allStudents.find(s => s._id === selectedStudentId)?.first_name} ${allStudents.find(s => s._id === selectedStudentId)?.last_name} (${allStudents.find(s => s._id === selectedStudentId)?.email})`
                              : "Search student by name or email..."}
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                          <Command shouldFilter={false}>
                            <CommandInput
                              placeholder="Search by name or email..."
                              value={studentSearchQuery}
                              onValueChange={setStudentSearchQuery}
                            />
                            <CommandList>
                              <CommandEmpty>No students found.</CommandEmpty>
                              <CommandGroup>
                                {allStudents
                                  .filter((student) => {
                                    const searchLower = studentSearchQuery.toLowerCase();
                                    const fullName = `${student.first_name} ${student.last_name}`.toLowerCase();
                                    const email = student.email.toLowerCase();
                                    return fullName.includes(searchLower) || email.includes(searchLower);
                                  })
                                  .map((student) => {
                                    const isSelected = selectedStudentId === student._id;
                                    const studentDisplayDate = enrolledStudents.find(s => s._id === student._id)?.display_date;
                                    
                                    return (
                                      <CommandItem
                                        key={student._id}
                                        value={student._id}
                                        onSelect={() => {
                                          setSelectedStudentId(student._id);
                                          if (studentDisplayDate) {
                                            setStudentDisplayDate(studentDisplayDate);
                                          } else {
                                            setStudentDisplayDate(undefined);
                                          }
                                          setStudentComboboxOpen(false);
                                          setStudentSearchQuery('');
                                        }}
                                      >
                                        <Check
                                          className={cn(
                                            "mr-2 h-4 w-4",
                                            isSelected ? "opacity-100" : "opacity-0"
                                          )}
                                        />
                                        <div className="flex-1">
                                          <div className="font-medium">
                                            {student.first_name} {student.last_name}
                                          </div>
                                          <div className="text-sm text-gray-500">
                                            {student.email}
                                            {studentDisplayDate && ` - Current: ${format(studentDisplayDate, "PPP")}`}
                                          </div>
                                        </div>
                                      </CommandItem>
                                    );
                                  })}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </FormControl>
                    <FormDescription>
                      Search and select a student by name or email. Current display date is shown if available.
                    </FormDescription>
                  </FormItem>
                  <FormItem className="mt-4">
                    <FormLabel>New Display Date <span className="text-red-500">*</span></FormLabel>
                    <FormControl>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            className={cn(
                              "w-full justify-start text-left font-normal",
                              !studentDisplayDate && "text-muted-foreground"
                            )}
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {studentDisplayDate ? format(studentDisplayDate, "PPP") : "Pick a new display date"}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={studentDisplayDate}
                            onSelect={setStudentDisplayDate}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </FormControl>
                    <FormDescription>
                      Select the new date when this material should be displayed for the selected student. Subsequent materials will be automatically adjusted.
                    </FormDescription>
                  </FormItem>
                </>
              )}
              <DialogFooter className="mt-6">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditMaterialDialog(false);
                    setSelectedMaterial(null);
                    setEditMaterialVisibilityDate(undefined);
                    setEditMaterialScheduleType('date');
                    setEditMaterialScheduleDays([]);
                    setEditingMaterialHasAutomation(false);
                    setEditWebinarLink('');
                    setEditWebinarLinkMode('single');
                    setEditWebinarScheduleType('date');
                    setEditWebinarScheduleDate(undefined);
                    setEditWebinarScheduleDays([]);
                    setSelectedStudentId('');
                    setStudentDisplayDate(undefined);
                    setStudentSearchQuery('');
                    setAllStudents([]);
                    form.reset();
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit">Update Material</Button>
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
              This will permanently delete the material "{selectedMaterial?.title}".
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSelectedMaterial(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteMaterial}
              className="bg-red-500 hover:bg-red-600"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Embedded video preview — same player students use, so embedding issues show here too. */}
      <VideoPlayerModal
        isOpen={videoModalOpen}
        onClose={() => setVideoModalOpen(false)}
        videoUrl={selectedVideo?.url || ''}
        title={selectedVideo?.title}
        type={selectedVideo?.type}
      />
    </div>
  );
};

export default MaterialsPage;
