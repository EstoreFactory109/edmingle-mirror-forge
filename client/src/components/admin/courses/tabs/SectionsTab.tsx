import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api-config";
import { useAppSelector } from "@/store/hooks";
import { Plus, BookOpen, Trash2, Edit, ChevronDown, ChevronRight, Zap, CalendarIcon, CheckCircle2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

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
  automation_period?: 'days' | 'months';
  automation_days?: string[];
  automation_months?: string[] | Date[];
  automation_start_day?: string;
  automation_end_day?: string;
  automation_start_date?: string | Date;
  automation_end_date?: string | Date;
  automation_type?: 'automatic_suggestions' | 'video_schedules_for_trainers' | 'monthly_schedule';
}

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
  created_at: string;
}

interface SectionsTabProps {
  courseId: string;
  curriculum: any[];
  onUpdateSuccess?: () => void;
}

export const SectionsTab = ({ courseId, curriculum, onUpdateSuccess }: SectionsTabProps) => {
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);
  const [addSectionDialog, setAddSectionDialog] = useState(false);
  const [editSectionDialog, setEditSectionDialog] = useState(false);
  const [automateDialogOpen, setAutomateDialogOpen] = useState(false);
  const [removeAutomationDialogOpen, setRemoveAutomationDialogOpen] = useState(false);
  const [isRemovingAutomation, setIsRemovingAutomation] = useState(false);
  const [selectedSection, setSelectedSection] = useState<Section | null>(null);
  const [expandedSections, setExpandedSections] = useState<{ [key: string]: boolean }>({});
  const [automationPeriod, setAutomationPeriod] = useState<'days' | 'months'>('days');
  const [automationType, setAutomationType] = useState<string>('automatic_suggestions');
  const [startDay, setStartDay] = useState<string>('');
  const [endDay, setEndDay] = useState<string>('');
  const [startDate, setStartDate] = useState<Date>();
  const [endDate, setEndDate] = useState<Date>();
  const user = useAppSelector(state => state.user.user);

  const form = useForm<{
    name: string;
    description: string;
    section_order: number;
    is_prerequisite: boolean;
    curriculum_id: string;
  }>({
    defaultValues: {
      name: "",
      description: "",
      section_order: 1,
      is_prerequisite: false,
      curriculum_id: "",
    },
  });

  // Get all sections from all curriculums
  useEffect(() => {
    const allSections: Section[] = [];
    curriculum.forEach(curriculumItem => {
      if (curriculumItem.sections && Array.isArray(curriculumItem.sections)) {
        curriculumItem.sections.forEach((section: any) => {
          allSections.push({
            _id: section._id,
            id: section._id,
            name: section.name,
            description: section.description || "",
            section_order: section.section_order || 0,
            is_prerequisite: section.is_prerequisite || false,
            curriculum_id: section.curriculum_id || curriculumItem._id,
            created_at: section.createdAt || "",
            materials: section.materials || [],
            automation: section.automation || false,
            automation_period: section.automation_period,
            automation_days: section.automation_days,
            automation_months: section.automation_months,
            automation_start_day: section.automation_start_day,
            automation_end_day: section.automation_end_day,
            automation_start_date: section.automation_start_date,
            automation_end_date: section.automation_end_date,
            automation_type: section.automation_type
          });
        });
      }
    });
    setSections(allSections);
    setLoading(false);
  }, [curriculum]);

  const toggleSection = (sectionId: string) => {
    setExpandedSections(prev => ({
      ...prev,
      [sectionId]: !prev[sectionId]
    }));
  };

  const handleAddSection = async (data: any) => {
    if (!user?.accessToken) {
      toast.error("Authentication required");
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.createSection}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify(data)
      });

      const responseData = await response.json();

      if (!response.ok) {
        toast.error(responseData.message || "Failed to create section");
        return;
      }

      toast.success("Section created successfully");
      setAddSectionDialog(false);
      form.reset();
      
      if (onUpdateSuccess) {
        onUpdateSuccess();
      }
    } catch (error) {
      console.error("Error adding section:", error);
      toast.error("An error occurred");
    }
  };

  const handleEditSection = async (data: any) => {
    if (!user?.accessToken || !selectedSection) {
      toast.error("Authentication required");
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.updateSection}/${selectedSection._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify(data)
      });

      const responseData = await response.json();

      if (!response.ok) {
        toast.error(responseData.message || "Failed to update section");
        return;
      }

      toast.success("Section updated successfully");
      setEditSectionDialog(false);
      setSelectedSection(null);
      form.reset();
      
      if (onUpdateSuccess) {
        onUpdateSuccess();
      }
    } catch (error) {
      console.error("Error updating section:", error);
      toast.error("An error occurred");
    }
  };

  const handleDeleteSection = async (sectionId: string) => {
    if (!user?.accessToken) {
      toast.error("Authentication required");
      return;
    }

    if (!confirm("Are you sure you want to delete this section?")) {
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.deleteSection}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify({ id: sectionId })
      });

      const responseData = await response.json();

      if (!response.ok) {
        toast.error(responseData.message || "Failed to delete section");
        return;
      }

      toast.success("Section deleted successfully");
      
      if (onUpdateSuccess) {
        onUpdateSuccess();
      }
    } catch (error) {
      console.error("Error deleting section:", error);
      toast.error("An error occurred");
    }
  };

  const openEditDialog = (section: Section) => {
    setSelectedSection(section);
    form.reset({
      name: section.name,
      description: section.description,
      section_order: section.section_order,
      is_prerequisite: section.is_prerequisite,
      curriculum_id: section.curriculum_id,
    });
    setEditSectionDialog(true);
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
    if (!selectedSection || !user?.accessToken) {
      toast.error("Authentication required");
      return;
    }

    setIsRemovingAutomation(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}${API_ENDPOINTS.curriculum.updateSectionAutomation}/${selectedSection._id}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${user.accessToken}`,
          },
          credentials: 'include',
          body: JSON.stringify({ automation: false }),
        }
      );

      const responseData = await response.json();

      if (!response.ok) {
        toast.error(responseData.message || "Failed to remove section automation");
        return;
      }

      if (responseData.data) {
        setSections(prevSections =>
          prevSections.map(section =>
            section._id === selectedSection._id
              ? { ...section, ...responseData.data, automation: false }
              : section
          )
        );
      }

      toast.success(`Automation removed from section "${selectedSection.name}"`);
      setRemoveAutomationDialogOpen(false);
      setAutomateDialogOpen(false);
      setSelectedSection(null);

      if (onUpdateSuccess) {
        onUpdateSuccess();
      }
    } catch (error) {
      console.error("Error removing section automation:", error);
      toast.error("An error occurred while removing automation");
    } finally {
      setIsRemovingAutomation(false);
    }
  };

  const handleAutomationSubmit = async () => {
    if (!selectedSection || !user?.accessToken) {
      toast.error("Authentication required");
      return;
    }
    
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

      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.updateSectionAutomation}/${selectedSection._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify(automationData)
      });

      const responseData = await response.json();

      if (!response.ok) {
        toast.error(responseData.message || "Failed to update section automation");
        return;
      }

      // Update local state with the response
      if (responseData.data) {
        setSections(prevSections => 
          prevSections.map(section => 
            section._id === selectedSection._id 
              ? { ...section, ...responseData.data }
              : section
          )
        );
      }

      toast.success(`Automation configured for section "${selectedSection.name}"`);
      setAutomateDialogOpen(false);
      
      // Reset form
      setAutomationPeriod('days');
      setAutomationType('automatic_suggestions');
      setStartDay('');
      setEndDay('');
      setStartDate(undefined);
      setEndDate(undefined);
      
      if (onUpdateSuccess) {
        onUpdateSuccess();
      }
    } catch (error) {
      console.error("Error updating section automation:", error);
      toast.error("An error occurred while updating automation");
    }
  };

  const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  if (loading) {
    return (
      <div className="text-center py-12">
        <p className="text-lg text-gray-500">Loading sections...</p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-semibold">Sections</h2>
        <Button onClick={() => setAddSectionDialog(true)}>
          <Plus className="mr-2 h-4 w-4" /> Add Section
        </Button>
      </div>

      {sections.length === 0 ? (
        <div className="py-12 border border-dashed rounded-lg flex flex-col items-center justify-center text-center">
          <div className="bg-gray-100 p-3 rounded-full mb-3">
            <BookOpen className="h-6 w-6 text-gray-500" />
          </div>
          <h3 className="font-medium mb-1">No sections created yet</h3>
          <p className="text-sm text-gray-500 mb-4">
            Start by adding sections to organize your course content
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => setAddSectionDialog(true)}
          >
            <Plus className="mr-2 h-4 w-4" />
            Create Section
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map((section) => (
            <Card key={section._id} className="w-full">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <BookOpen className="h-5 w-5 text-blue-600" />
                    <div>
                      <CardTitle className="text-lg">{section.name}</CardTitle>
                      <p className="text-sm text-gray-500 mt-1">{section.description}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <Badge variant="secondary" className="text-xs">
                          Order: {section.section_order}
                        </Badge>
                        {section.is_prerequisite && (
                          <Badge variant="destructive" className="text-xs">Prerequisite</Badge>
                        )}
                        {section.automation && (
                          <Badge className="text-xs bg-green-100 text-green-800 hover:bg-green-100">
                            <Zap className="h-3 w-3 mr-1" />
                            Automated
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-xs">
                          {section.materials?.length || 0} materials
                        </Badge>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant={section.automation ? "default" : "outline"}
                      size="sm"
                      onClick={() => handleAutomate(section)}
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
                      onClick={() => openEditDialog(section)}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDeleteSection(section._id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              
              {section.materials && section.materials.length > 0 && (
                <CardContent className="pt-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleSection(section._id)}
                    className="mb-3"
                  >
                    {expandedSections[section._id] ? (
                      <ChevronDown className="h-4 w-4 mr-2" />
                    ) : (
                      <ChevronRight className="h-4 w-4 mr-2" />
                    )}
                    View Materials ({section.materials.length})
                  </Button>
                  
                  {expandedSections[section._id] && (
                    <div className="space-y-2">
                      {section.materials.map((material) => (
                        <div
                          key={material._id}
                          className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg"
                        >
                          <div className="flex-1">
                            <h5 className="font-medium text-sm">{material.title}</h5>
                            <p className="text-xs text-gray-500">{material.description}</p>
                          </div>
                          <Badge variant="outline" className="text-xs">
                            {material.type}
                          </Badge>
                          {material.is_required && (
                            <Badge variant="secondary" className="text-xs">Required</Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              )}
            </Card>
          ))}
        </div>
      )}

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
                name="curriculum_id"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Curriculum</FormLabel>
                    <FormControl>
                      <select {...field} className="w-full p-2 border rounded-md">
                        <option value="">Select Curriculum</option>
                        {curriculum.map((curriculumItem) => (
                          <option key={curriculumItem._id} value={curriculumItem._id}>
                            {curriculumItem.name}
                          </option>
                        ))}
                      </select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Section Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Introduction" {...field} />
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
                      <Textarea placeholder="Section description..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="section_order"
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
                name="is_prerequisite"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between mb-4">
                    <FormLabel>Is Prerequisite</FormLabel>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAddSectionDialog(false)}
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
                      <Input placeholder="e.g. Introduction" {...field} />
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
                      <Textarea placeholder="Section description..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="section_order"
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
                name="is_prerequisite"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between mb-4">
                    <FormLabel>Is Prerequisite</FormLabel>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditSectionDialog(false)}
                >
                  Cancel
                </Button>
                <Button type="submit">Update Section</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Automation Dialog */}
      <Dialog open={automateDialogOpen} onOpenChange={setAutomateDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5" />
              Configure Automation - {selectedSection?.name}
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            {/* Type of Automation (First dropdown - moved to top) */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Type of Automation</label>
              <Select value={automationType} onValueChange={setAutomationType}>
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
    </div>
  );
};
