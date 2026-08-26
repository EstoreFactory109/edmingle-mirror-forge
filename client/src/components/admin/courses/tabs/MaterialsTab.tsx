import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api-config";
import { useAppSelector } from "@/store/hooks";
import { Plus, FileText, Trash2, Edit, ExternalLink, Video, Image, File, CalendarIcon, Check, ChevronsUpDown, Play } from "lucide-react";
import VideoPlayerModal from "@/components/ui/VideoPlayerModal";
import { isYoutubeUrl, getYoutubeEmbedUrl } from "@/utils/videoUtils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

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

interface Material {
  _id: string;
  id: string;
  title: string;
  description: string;
  type: string;
  url?: string;
  content?: string;
  material_order: number;
  is_required: boolean;
  section_id: string;
  display: 'all' | 'trainer' | 'student' | 'none';
  created_at: string;
  automate?: boolean;
  schedule_type?: 'date' | 'day'; // 'date' = fixed date (48h window), 'day' = recurring weekday(s)
  schedule_date?: string;
  schedule_days?: string[]; // IST weekdays for day-wise automation
  user_display_dates?: Array<{user_id: string, display_date: string | Date}>;
}

interface Section {
  _id: string;
  id: string;
  name: string;
  description: string;
  section_order: number;
  is_prerequisite: boolean;
  curriculum_id: string;
  created_at: string;
  materials?: Material[];
  automation?: boolean;
  automation_type?: 'automatic_suggestions' | 'video_schedules_for_trainers' | 'monthly_schedule' | 'webinar_schedules_for_students';
}

interface MaterialsTabProps {
  courseId: string;
  curriculum: any[];
  onUpdateSuccess?: () => void;
}

export const MaterialsTab = ({ courseId, curriculum, onUpdateSuccess }: MaterialsTabProps) => {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);
  const [addMaterialDialog, setAddMaterialDialog] = useState(false);
  const [editMaterialDialog, setEditMaterialDialog] = useState(false);
  const [selectedMaterial, setSelectedMaterial] = useState<Material | null>(null);
  // Embedded video preview — plays in the same iframe player students use, so an
  // admin sees exactly what a student would (incl. embedding-disabled failures).
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<{ url: string; title: string; type: string } | null>(null);
  const [materialVisibilityDate, setMaterialVisibilityDate] = useState<Date | undefined>(undefined);
  const [editMaterialVisibilityDate, setEditMaterialVisibilityDate] = useState<Date | undefined>(undefined);
  const [editingMaterialHasAutomation, setEditingMaterialHasAutomation] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [studentDisplayDate, setStudentDisplayDate] = useState<Date | undefined>(undefined);
  const [enrolledStudents, setEnrolledStudents] = useState<Array<{_id: string, first_name: string, last_name: string, email: string, display_date: Date}>>([]);
  const [allStudents, setAllStudents] = useState<Array<{_id: string, first_name: string, last_name: string, email: string}>>([]);
  const [studentSearchQuery, setStudentSearchQuery] = useState<string>('');
  const [studentComboboxOpen, setStudentComboboxOpen] = useState(false);
  const user = useAppSelector(state => state.user.user);

  const form = useForm<{
    title: string;
    description: string;
    type: string;
    url?: string;
    content?: string;
    material_order: number;
    is_required: boolean;
    section_id: string;
    display: 'all' | 'trainer' | 'student' | 'none';
  }>({
    defaultValues: {
      title: "",
      description: "",
      type: "text",
      url: "",
      content: "",
      material_order: 1,
      is_required: false,
      section_id: "",
      display: 'all',
    },
  });

  // Get all materials from all sections
  useEffect(() => {
    const allMaterials: Material[] = [];
    const allSections: Section[] = [];
    
    curriculum.forEach(curriculumItem => {
      if (curriculumItem.sections && Array.isArray(curriculumItem.sections)) {
        curriculumItem.sections.forEach((section: any) => {
          const sectionData = {
            _id: section._id,
            id: section._id,
            name: section.name,
            description: section.description || "",
            section_order: section.section_order || 0,
            is_prerequisite: section.is_prerequisite || false,
            curriculum_id: section.curriculum_id || curriculumItem._id,
            created_at: section.createdAt || "",
            materials: section.materials || [],
            automation: section.automation,
            automation_type: section.automation_type
          };
          allSections.push(sectionData);
          
          if (section.materials && Array.isArray(section.materials)) {
            section.materials.forEach((material: any) => {
              allMaterials.push({
                _id: material._id,
                id: material._id,
                title: material.title,
                description: material.description || "",
                type: material.type || "text",
                url: material.url || "",
                content: material.content || "",
                material_order: material.material_order || 0,
                is_required: material.is_required || false,
                section_id: material.section_id || section._id,
                created_at: material.createdAt || "",
                automate: material.automate || false,
                schedule_date: material.schedule_date || undefined,
                display: material.display || 'all'
              });
            });
          }
        });
      }
    });
    
    setMaterials(allMaterials);
    setSections(allSections);
    setLoading(false);
  }, [curriculum]);

  const getMaterialIcon = (type: string) => {
    switch (type) {
      case "video":
        return <Video className="h-4 w-4" />;
      case "image":
        return <Image className="h-4 w-4" />;
      case "file":
        return <File className="h-4 w-4" />;
      default:
        return <FileText className="h-4 w-4" />;
    }
  };

  const getSectionName = (sectionId: string) => {
    const section = sections.find(s => s._id === sectionId);
    return section ? section.name : "Unknown Section";
  };

  const getSelectedSection = () => {
    const sectionId = form.watch('section_id');
    return sections.find(s => s._id === sectionId);
  };

  // Check if selected section has video schedules automation enabled
  const selectedSection = getSelectedSection();
  const hasVideoSchedulesAutomation = selectedSection?.automation === true && 
    selectedSection?.automation_type === 'video_schedules_for_trainers';
  
  // Check if selected section has monthly_schedule automation enabled
  const hasMonthlyScheduleAutomation = selectedSection?.automation === true &&
    selectedSection?.automation_type === 'monthly_schedule';

  // Webinar send config (link + send schedule) is only editable on the dedicated
  // Materials page — this tab intentionally leaves those fields untouched rather
  // than saving partial config that would stop a link from going out.
  const hasWebinarSchedulesAutomation = selectedSection?.automation === true &&
    selectedSection?.automation_type === 'webinar_schedules_for_students';

  const handleAddMaterial = async (data: any) => {
    if (!user?.accessToken) {
      toast.error("Authentication required");
      return;
    }

    // Validate material visibility date if video schedules automation is enabled
    // Skip validation if section has monthly_schedule automation (field is hidden)
    if (hasVideoSchedulesAutomation && !hasMonthlyScheduleAutomation && !materialVisibilityDate) {
      toast.error("Please select a material visibility date");
      return;
    }

    // Validate for monthly_schedule: student and date must be selected
    if (hasMonthlyScheduleAutomation) {
      if (!selectedStudentId || !studentDisplayDate) {
        toast.error("Please select a student and display date for monthly schedule");
        return;
      }
    }

    try {
      const materialData: any = { ...data };
      
      // If section has video schedules automation, include automate and schedule_date.
      // Date-only string preserves the picked calendar day; server anchors it to IST midnight.
      // (Day-wise scheduling is managed from the Materials page.)
      if (hasVideoSchedulesAutomation && materialVisibilityDate) {
        materialData.automate = true;
        materialData.schedule_type = 'date';
        materialData.schedule_date = format(materialVisibilityDate, 'yyyy-MM-dd');
      }

      // If monthly_schedule, include user_display_dates
      if (hasMonthlyScheduleAutomation && selectedStudentId && studentDisplayDate) {
        materialData.user_display_dates = [{
          user_id: selectedStudentId,
          display_date: format(studentDisplayDate, 'yyyy-MM-dd')
        }];
      }

      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.createMaterial}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify(materialData)
      });

      const responseData = await response.json();

      if (!response.ok) {
        toast.error(responseData.message || "Failed to create material");
        return;
      }

      toast.success("Material created successfully");
      setAddMaterialDialog(false);
      setMaterialVisibilityDate(undefined);
      setSelectedStudentId('');
      setStudentDisplayDate(undefined);
      setStudentSearchQuery('');
      setAllStudents([]);
      form.reset();
      
      if (onUpdateSuccess) {
        onUpdateSuccess();
      }
    } catch (error) {
      console.error("Error adding material:", error);
      toast.error("An error occurred");
    }
  };

  const handleEditMaterial = async (data: any) => {
    if (!user?.accessToken || !selectedMaterial) {
      toast.error("Authentication required");
      return;
    }

    // Check if section has monthly_schedule automation
    const materialSection = sections.find(s => s._id === selectedMaterial.section_id);
    const isMonthlySchedule = materialSection?.automation === true && 
      materialSection?.automation_type === 'monthly_schedule';

    // Validate for monthly_schedule: student and date must be selected
    if (isMonthlySchedule) {
      if (!selectedStudentId || !studentDisplayDate) {
        toast.error("Please select a student and display date for monthly schedule");
        return;
      }
    }

    // Whether the material being edited uses a day-wise (recurring weekday) schedule.
    // Day-wise schedules are managed from the Materials page - this tab must not
    // overwrite or require a date for them.
    const isDayWiseMaterial = selectedMaterial.schedule_type === 'day';

    // Validate material visibility date if material has automation or section has video schedules automation
    // But skip validation if section has monthly_schedule automation (field is hidden)
    // or the material uses a day-wise schedule (no date needed)
    if ((editingMaterialHasAutomation || hasVideoSchedulesAutomation) && !hasMonthlyScheduleAutomation && !isDayWiseMaterial && !editMaterialVisibilityDate) {
      toast.error("Please select a material visibility date");
      return;
    }

    try {
      const updateData: any = { ...data };

      // If monthly_schedule, update user_display_dates
      if (isMonthlySchedule && selectedStudentId && studentDisplayDate) {
        // Get current user_display_dates or initialize empty array
        const currentUserDisplayDates = selectedMaterial.user_display_dates || [];
        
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
          display_date: studentDisplayDate.toISOString()   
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

      // If material has automation or section has video schedules automation, include automate and schedule_date.
      // Skipped for monthly_schedule sections (they use user_display_dates) and for
      // day-wise materials (their weekday schedule is managed from the Materials page).
      if (!isMonthlySchedule && !isDayWiseMaterial) {
        if ((editingMaterialHasAutomation || hasVideoSchedulesAutomation) && editMaterialVisibilityDate) {
          updateData.automate = true;
          updateData.schedule_type = 'date';
          // Date-only string preserves the picked calendar day; server anchors it to IST midnight
          updateData.schedule_date = format(editMaterialVisibilityDate, 'yyyy-MM-dd');
        } else if (editingMaterialHasAutomation && !editMaterialVisibilityDate) {
          // If editing a material that had automation but user removes the date, disable automation
          updateData.automate = false;
        }
      }

      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.updateMaterial}/${selectedMaterial._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify(updateData)
      });

      const responseData = await response.json();

      if (!response.ok) {
        toast.error(responseData.message || "Failed to update material");
        return;
      }

      toast.success("Material updated successfully");
      setEditMaterialDialog(false);
      setSelectedMaterial(null);
      setEditMaterialVisibilityDate(undefined);
      setEditingMaterialHasAutomation(false);
      setSelectedStudentId('');
      setStudentDisplayDate(undefined);
      form.reset();
      
      if (onUpdateSuccess) {
        onUpdateSuccess();
      }
    } catch (error) {
      console.error("Error updating material:", error);
      toast.error("An error occurred");
    }
  };

  const handleDeleteMaterial = async (materialId: string) => {
    if (!user?.accessToken) {
      toast.error("Authentication required");
      return;
    }

    if (!confirm("Are you sure you want to delete this material?")) {
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.deleteMaterial}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify({ id: materialId })
      });

      const responseData = await response.json();

      if (!response.ok) {
        toast.error(responseData.message || "Failed to delete material");
        return;
      }

      toast.success("Material deleted successfully");
      
      if (onUpdateSuccess) {
        onUpdateSuccess();
      }
    } catch (error) {
      console.error("Error deleting material:", error);
      toast.error("An error occurred");
    }
  };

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

  // Treat a material as a video if it's typed 'video' or its URL is a YouTube link.
  const isVideoMaterial = (material: Material) =>
    material.type?.toLowerCase() === 'video' ||
    (!!material.url && (isYoutubeUrl(material.url) || material.url.includes('youtube.com') || material.url.includes('youtu.be')));

  // Videos open in the embedded player (same as students); other files open in a new tab.
  const handleOpenMaterial = (material: Material) => {
    if (!material.url) {
      toast.error('No URL set for this material');
      return;
    }
    if (!isVideoMaterial(material)) {
      window.open(material.url, '_blank');
      return;
    }
    let videoUrl = material.url;
    let videoType = (material.type || 'video').toLowerCase();
    if (isYoutubeUrl(material.url) || material.url.includes('youtube.com') || material.url.includes('youtu.be')) {
      videoUrl = getYoutubeEmbedUrl(material.url) || material.url;
      videoType = 'youtube';
    }
    setSelectedVideo({ url: videoUrl, title: material.title, type: videoType });
    setVideoModalOpen(true);
  };

  const openEditDialog = (material: Material) => {
    setSelectedMaterial(material);
    form.reset({
      title: material.title,
      description: material.description,
      type: material.type,
      url: material.url || "",
      content: material.content || "",
      material_order: material.material_order,
      is_required: material.is_required,
      section_id: material.section_id,
      display: material.display || 'all',
    });
    // Set automation fields if material has automation
    const hasAutomation = material.automate === true;
    setEditingMaterialHasAutomation(hasAutomation);
    setEditMaterialVisibilityDate(material.schedule_date ? istDateToLocalPickerDate(material.schedule_date) : undefined);
    
    // Check if section has monthly_schedule automation
    const materialSection = sections.find(s => s._id === material.section_id);
    const isMonthlySchedule = materialSection?.automation === true && 
      materialSection?.automation_type === 'monthly_schedule';
    
    // If monthly_schedule, fetch all students and extract students from user_display_dates
    if (isMonthlySchedule) {
      fetchAllStudents();
      // Extract students from user_display_dates for display dates
      const studentsFromDisplayDates: Array<{_id: string, first_name: string, last_name: string, email: string, display_date: Date}> = [];
      if (material.user_display_dates && Array.isArray(material.user_display_dates)) {
        material.user_display_dates.forEach((entry: any) => {
          if (entry.user_id) {
            const userId = typeof entry.user_id === 'object' ? (entry.user_id._id || entry.user_id.id) : entry.user_id;
            const userData = typeof entry.user_id === 'object' ? entry.user_id : null;
            if (userId && userData) {
              studentsFromDisplayDates.push({
                _id: userId,
                first_name: userData.first_name || '',
                last_name: userData.last_name || '',
                email: userData.email || '',
                display_date: entry.display_date ? new Date(entry.display_date) : new Date()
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
  };

  if (loading) {
    return (
      <div className="text-center py-12">
        <p className="text-lg text-gray-500">Loading materials...</p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-semibold">Materials</h2>
        <Button onClick={() => setAddMaterialDialog(true)}>
          <Plus className="mr-2 h-4 w-4" /> Add Material
        </Button>
      </div>

      {materials.length === 0 ? (
        <div className="py-12 border border-dashed rounded-lg flex flex-col items-center justify-center text-center">
          <div className="bg-gray-100 p-3 rounded-full mb-3">
            <FileText className="h-6 w-6 text-gray-500" />
          </div>
          <h3 className="font-medium mb-1">No materials created yet</h3>
          <p className="text-sm text-gray-500 mb-4">
            Start by adding materials to your course sections
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => setAddMaterialDialog(true)}
          >
            <Plus className="mr-2 h-4 w-4" />
            Create Material
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {materials.map((material) => (
            <Card key={material._id} className="w-full">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {getMaterialIcon(material.type)}
                    <div>
                      <CardTitle className="text-lg">{material.title}</CardTitle>
                      <p className="text-sm text-gray-500 mt-1">{material.description}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <Badge variant="secondary" className="text-xs">
                          {getSectionName(material.section_id)}
                        </Badge>
                        <Badge variant="outline" className="text-xs">
                          {material.type}
                        </Badge>
                        <Badge variant="secondary" className="text-xs">
                          Order: {material.material_order}
                        </Badge>
                        {material.is_required && (
                          <Badge variant="destructive" className="text-xs">Required</Badge>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {material.url && (
                      <Button
                        variant="outline"
                        size="sm"
                        title={isVideoMaterial(material) ? 'Play (embedded — what students see)' : 'Open in new tab'}
                        onClick={() => handleOpenMaterial(material)}
                      >
                        {isVideoMaterial(material) ? <Play className="h-4 w-4" /> : <ExternalLink className="h-4 w-4" />}
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEditDialog(material)}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDeleteMaterial(material._id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              
              {material.content && (
                <CardContent className="pt-0">
                  <div className="bg-gray-50 p-3 rounded-lg">
                    <p className="text-sm text-gray-700">{material.content}</p>
                  </div>
                </CardContent>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Add Material Dialog */}
      <Dialog open={addMaterialDialog} onOpenChange={setAddMaterialDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add New Material</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleAddMaterial)}>
              <FormField
                control={form.control}
                name="section_id"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Section</FormLabel>
                    <FormControl>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select Section" />
                        </SelectTrigger>
                        <SelectContent>
                          {sections.map((section) => (
                            <SelectItem key={section._id} value={section._id}>
                              {section.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Title</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Introduction Video" {...field} />
                    </FormControl>
                    <FormMessage />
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
                      <Textarea placeholder="Material description..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Type</FormLabel>
                    <FormControl>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select Type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="text">Text</SelectItem>
                          <SelectItem value="video">Video</SelectItem>
                          <SelectItem value="image">Image</SelectItem>
                          <SelectItem value="file">File</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="url"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>URL (Optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="https://example.com" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="content"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Content (Optional)</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Material content..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="material_order"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Order</FormLabel>
                    <FormControl>
                      <Input type="number" min="1" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="display"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Display Visibility</FormLabel>
                    <FormControl>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select visibility" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All (Students & Trainers)</SelectItem>
                          <SelectItem value="trainer">Trainers Only</SelectItem>
                          <SelectItem value="student">Students Only</SelectItem>
                          <SelectItem value="none">Hidden</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="is_required"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between mb-4">
                    <FormLabel>Is Required</FormLabel>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              {hasWebinarSchedulesAutomation && (
                <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  This section sends webinar links to students on WhatsApp. Set each material's webinar link and send schedule from the Materials page — until then, no link goes out for this material.
                </div>
              )}
              {hasVideoSchedulesAutomation && !hasMonthlyScheduleAutomation && (
                <FormItem className="mb-4">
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
                  <FormMessage />
                  <p className="text-sm text-muted-foreground mt-1">
                    Select the date when this material should be visible
                  </p>
                </FormItem>
              )}
              {hasMonthlyScheduleAutomation && (
                <>
                  <FormItem className="mb-4">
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
                    <FormMessage />
                    <p className="text-sm text-muted-foreground mt-1">
                      Search and select a student by name or email.
                    </p>
                  </FormItem>
                  <FormItem className="mb-4">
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
                    <FormMessage />
                    <p className="text-sm text-muted-foreground mt-1">
                      Select the date when this material should be displayed for the selected student.
                    </p>
                  </FormItem>
                </>
              )}
              <DialogFooter>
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
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Material</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleEditMaterial)}>
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Title</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Introduction Video" {...field} />
                    </FormControl>
                    <FormMessage />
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
                      <Textarea placeholder="Material description..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Type</FormLabel>
                    <FormControl>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select Type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="text">Text</SelectItem>
                          <SelectItem value="video">Video</SelectItem>
                          <SelectItem value="image">Image</SelectItem>
                          <SelectItem value="file">File</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="url"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>URL (Optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="https://example.com" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="content"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Content (Optional)</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Material content..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="material_order"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Order</FormLabel>
                    <FormControl>
                      <Input type="number" min="1" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="display"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Display Visibility</FormLabel>
                    <FormControl>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select visibility" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All (Students & Trainers)</SelectItem>
                          <SelectItem value="trainer">Trainers Only</SelectItem>
                          <SelectItem value="student">Students Only</SelectItem>
                          <SelectItem value="none">Hidden</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="is_required"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between mb-4">
                    <FormLabel>Is Required</FormLabel>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              {(editingMaterialHasAutomation || hasVideoSchedulesAutomation) && !hasMonthlyScheduleAutomation && (
                <FormItem className="mb-4">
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
                  <FormMessage />
                  <p className="text-sm text-muted-foreground mt-1">
                    Select the date when this material should be visible
                  </p>
                </FormItem>
              )}
              {(() => {
                const materialSection = sections.find(s => s._id === selectedMaterial?.section_id);
                const isMonthlySchedule = materialSection?.automation === true && 
                  materialSection?.automation_type === 'monthly_schedule';
                
                if (isMonthlySchedule) {
                  // Filter students based on search query
                  const filteredStudents = allStudents.filter((student) => {
                    const searchLower = studentSearchQuery.toLowerCase();
                    const fullName = `${student.first_name} ${student.last_name}`.toLowerCase();
                    const email = student.email.toLowerCase();
                    return fullName.includes(searchLower) || email.includes(searchLower);
                  });

                  // Get selected student info
                  const selectedStudent = allStudents.find(s => s._id === selectedStudentId);
                  const selectedStudentDisplayDate = enrolledStudents.find(s => s._id === selectedStudentId)?.display_date;

                  return (
                    <>
                      <FormItem className="mb-4">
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
                                {selectedStudent
                                  ? `${selectedStudent.first_name} ${selectedStudent.last_name} (${selectedStudent.email})`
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
                                    {filteredStudents.map((student) => {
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
                        <FormMessage />
                        <p className="text-sm text-muted-foreground mt-1">
                          Search and select a student by name or email. Current display date is shown if available.
                        </p>
                      </FormItem>
                      <FormItem className="mb-4">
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
                        <FormMessage />
                        <p className="text-sm text-muted-foreground mt-1">
                          Select the new date when this material should be displayed for the selected student. Subsequent materials will be automatically adjusted.
                        </p>
                      </FormItem>
                    </>
                  );
                }
                return null;
              })()}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditMaterialDialog(false);
                    setEditMaterialVisibilityDate(undefined);
                    setEditingMaterialHasAutomation(false);
                    setSelectedStudentId('');
                    setStudentDisplayDate(undefined);
                    setStudentSearchQuery('');
                    setAllStudents([]);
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
