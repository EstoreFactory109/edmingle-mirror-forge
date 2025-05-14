
import { useState, useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, Plus, ChevronDown, ChevronUp } from "lucide-react";
import { MaterialSelector } from "./MaterialSelector";
import { MaterialForm } from "./MaterialForm";
import { SectionMaterials } from "./SectionMaterials";
import { Skeleton } from "@/components/ui/skeleton";

interface Section {
  id: string;
  name: string;
  description: string | null;
  is_prerequisite: boolean | null;
  section_order: number;
}

interface SectionFormData {
  name: string;
  description: string;
  is_prerequisite: boolean;
}

export const CurriculumEditor = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  
  const curriculumName = searchParams.get("name") || "Curriculum";
  const courseId = searchParams.get("courseId");
  
  const [sections, setSections] = useState<Section[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addSectionDialogOpen, setAddSectionDialogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("sections");
  const [expandedSection, setExpandedSection] = useState<string | null>(null);
  const [materialDialogOpen, setMaterialDialogOpen] = useState(false);
  const [selectedMaterialType, setSelectedMaterialType] = useState<string | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [addMaterialFormOpen, setAddMaterialFormOpen] = useState(false);
  
  const form = useForm<SectionFormData>({
    defaultValues: {
      name: "",
      description: "",
      is_prerequisite: false
    }
  });
  
  const fetchSections = async () => {
    if (!id) {
      console.error("No curriculum ID provided");
      toast.error("Invalid curriculum ID");
      setError("Missing curriculum ID");
      setIsLoading(false);
      return;
    }
    
    setIsLoading(true);
    
    try {
      console.log("Fetching sections for curriculum ID:", id);
      const { data, error } = await supabase
        .from('curriculum_sections')
        .select('*')
        .eq('curriculum_id', id)
        .order('section_order', { ascending: true });
        
      if (error) {
        console.error("Error fetching sections:", error);
        throw error;
      }
      
      console.log("Sections fetched:", data);
      setSections(data || []);
      setError(null);
    } catch (error) {
      console.error("Error fetching sections:", error);
      toast.error("Failed to load sections");
      setError("Failed to load curriculum sections");
    } finally {
      setIsLoading(false);
    }
  };
  
  useEffect(() => {
    console.log("CurriculumEditor mounted with ID:", id);
    fetchSections();
  }, [id]);
  
  const handleAddSection = async (data: SectionFormData) => {
    if (!id) return;
    
    try {
      // Get the highest order value
      const maxOrder = sections.length > 0 
        ? Math.max(...sections.map(section => section.section_order || 0)) + 1
        : 0;
      
      console.log("Adding section with order:", maxOrder);
      
      const { data: newSection, error } = await supabase
        .from('curriculum_sections')
        .insert({
          curriculum_id: id,
          name: data.name,
          description: data.description,
          is_prerequisite: data.is_prerequisite,
          section_order: maxOrder
        })
        .select();
        
      if (error) {
        console.error("Error adding section:", error);
        throw error;
      }
      
      if (newSection && newSection[0]) {
        console.log("Section added:", newSection[0]);
        setSections([...sections, newSection[0]]);
        toast.success("Section added successfully");
        
        // Update the sections count in the parent curriculum
        await supabase
          .from('curriculum')
          .update({ sections_count: sections.length + 1 })
          .eq('id', id);
          
        setAddSectionDialogOpen(false);
        form.reset();
      }
    } catch (error) {
      console.error("Error adding section:", error);
      toast.error("Failed to add section");
    }
  };

  const toggleSectionExpansion = (sectionId: string) => {
    setExpandedSection(expandedSection === sectionId ? null : sectionId);
  };
  
  const handleNavigateBack = () => {
    navigate(-1);
  };

  const handleOpenMaterialDialog = (sectionId: string) => {
    setSelectedSectionId(sectionId);
    setMaterialDialogOpen(true);
  };

  const handleMaterialTypeSelect = (materialType: string) => {
    setSelectedMaterialType(materialType);
    setMaterialDialogOpen(false);
    setAddMaterialFormOpen(true);
  };

  const handleMaterialSave = () => {
    setAddMaterialFormOpen(false);
    setSelectedMaterialType(null);
    // Refresh data after saving
    fetchSections();
  };

  if (error) {
    return (
      <div className="container mx-auto p-4 md:p-6">
        <div className="flex flex-col items-center justify-center h-64">
          <p className="text-lg text-red-500 mb-4">{error}</p>
          <Button onClick={handleNavigateBack}>Go Back</Button>
        </div>
      </div>
    );
  }
  
  return (
    <div className="container mx-auto p-4 md:p-6">
      {/* Header */}
      <div className="mb-6">
        <button 
          onClick={handleNavigateBack}
          className="flex items-center text-blue-600 mb-3 hover:underline"
        >
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back to course
        </button>
        
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">{curriculumName}</h1>
            <p className="text-sm text-gray-500">Manage sections and materials</p>
          </div>
          
          <div className="flex space-x-2">
            <Button 
              variant="outline"
              disabled
            >
              Rearrange sections
            </Button>
            <Button 
              onClick={() => setAddSectionDialogOpen(true)}
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Section
            </Button>
          </div>
        </div>
      </div>
      
      {/* Tabs */}
      <div className="border-b mb-6">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="bg-transparent border-b-0">
            <TabsTrigger 
              value="sections" 
              className="data-[state=active]:border-b-2 data-[state=active]:border-blue-600 data-[state=active]:text-blue-600 rounded-none"
            >
              Sections
            </TabsTrigger>
            <TabsTrigger 
              value="tests" 
              className="data-[state=active]:border-b-2 data-[state=active]:border-blue-600 data-[state=active]:text-blue-600 rounded-none"
            >
              Tests
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      
      {/* Sections Count */}
      <div className="flex items-center mb-6">
        <div className="text-sm">
          Sections <span className="ml-2 bg-gray-200 px-2 py-1 rounded">{sections.length}</span>
        </div>
        <div className="text-sm ml-4">
          Materials <span className="ml-2 bg-gray-200 px-2 py-1 rounded">0</span>
        </div>
      </div>
      
      <TabsContent value="sections" className="mt-0 p-0">
        {/* Loading State */}
        {isLoading && (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="border rounded-lg overflow-hidden">
                <div className="p-4">
                  <Skeleton className="h-8 w-1/3 mb-2" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        )}
        
        {/* Empty State */}
        {!isLoading && sections.length === 0 && (
          <div className="py-20 text-center">
            <div className="mx-auto w-64 h-64 mb-6">
              <img 
                src="/placeholder.svg" 
                alt="Start creating your curriculum" 
                className="w-full h-full object-contain opacity-50"
              />
            </div>
            <h2 className="text-xl font-semibold mb-2">Start by adding your first section</h2>
            <p className="text-gray-500 mb-6 max-w-lg mx-auto">
              Ready to create? Start shaping your curriculum.
              Add your first section to begin
            </p>
            <Button 
              onClick={() => setAddSectionDialogOpen(true)}
              className="mx-auto"
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Section
            </Button>
          </div>
        )}
        
        {/* Sections List */}
        {!isLoading && sections.length > 0 && (
          <div className="space-y-4">
            {sections.map((section, index) => (
              <div key={section.id} className="border rounded-lg overflow-hidden">
                <div 
                  className="flex justify-between items-center bg-gray-50 p-4 cursor-pointer"
                  onClick={() => toggleSectionExpansion(section.id)}
                >
                  <div className="flex items-center">
                    <span className="text-gray-500 mr-2">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <h3 className="font-medium">{section.name}</h3>
                  </div>
                  <div className="flex items-center">
                    <Button variant="ghost" size="sm">
                      {expandedSection === section.id ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
                
                {expandedSection === section.id && (
                  <div className="p-4 border-t">
                    <div className="mb-4 pb-4 border-b">
                      <h4 className="text-sm font-medium mb-1">Description</h4>
                      <p className="text-sm text-gray-600">{section.description || "No description provided"}</p>
                    </div>
                    
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <h4 className="text-sm font-medium">Materials</h4>
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenMaterialDialog(section.id);
                          }}
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          Add Material
                        </Button>
                      </div>
                      
                      <SectionMaterials 
                        sectionId={section.id} 
                        onAddMaterial={() => handleOpenMaterialDialog(section.id)} 
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </TabsContent>
      
      <TabsContent value="tests" className="mt-0 p-0">
        <div className="py-12 text-center">
          <p className="text-gray-500">Test feature coming soon</p>
        </div>
      </TabsContent>
      
      {/* Add Section Dialog */}
      <Dialog open={addSectionDialogOpen} onOpenChange={setAddSectionDialogOpen}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle>Add New Section</DialogTitle>
          </DialogHeader>
          
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleAddSection)} className="space-y-6">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="after:content-['*'] after:ml-0.5 after:text-red-500">Section Name</FormLabel>
                    <FormControl>
                      <Input 
                        placeholder="Section Name" 
                        {...field}
                        required
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Short Description</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Section Description" 
                        {...field}
                        className="resize-none"
                        maxLength={250}
                      />
                    </FormControl>
                    <div className="text-xs text-right text-gray-500">
                      {field.value.length} / 250
                    </div>
                  </FormItem>
                )}
              />
              
              <div>
                <h3 className="text-sm font-medium mb-2">More Options</h3>
                <FormField
                  control={form.control}
                  name="is_prerequisite"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center space-x-2 space-y-0">
                      <FormControl>
                        <Checkbox 
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <FormLabel className="font-normal">Make this a prerequisite</FormLabel>
                    </FormItem>
                  )}
                />
              </div>
              
              <DialogFooter>
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => setAddSectionDialogOpen(false)}
                >
                  Back
                </Button>
                <Button type="submit">
                  Add Section
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
      
      {/* Material Type Selection Dialog */}
      <MaterialSelector
        isOpen={materialDialogOpen}
        onClose={() => setMaterialDialogOpen(false)}
        onSelect={handleMaterialTypeSelect}
        sectionId={selectedSectionId || ""}
      />
      
      {/* Add Material Form Dialog */}
      {selectedMaterialType && selectedSectionId && (
        <Dialog open={addMaterialFormOpen} onOpenChange={setAddMaterialFormOpen}>
          <DialogContent className="sm:max-w-[550px]">
            <DialogHeader>
              <DialogTitle>Add {selectedMaterialType} Material</DialogTitle>
            </DialogHeader>
            
            <MaterialForm
              sectionId={selectedSectionId}
              materialType={selectedMaterialType}
              onSave={handleMaterialSave}
              onCancel={() => setAddMaterialFormOpen(false)}
            />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
