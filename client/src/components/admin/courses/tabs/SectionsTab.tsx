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
import { Plus, BookOpen, Trash2, Edit, ChevronDown, ChevronRight } from "lucide-react";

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
  const [selectedSection, setSelectedSection] = useState<Section | null>(null);
  const [expandedSections, setExpandedSections] = useState<{ [key: string]: boolean }>({});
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
            materials: section.materials || []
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
                        <Badge variant="outline" className="text-xs">
                          {section.materials?.length || 0} materials
                        </Badge>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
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
    </div>
  );
};
