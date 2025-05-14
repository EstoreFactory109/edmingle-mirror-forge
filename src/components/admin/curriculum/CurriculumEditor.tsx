
import { useState, useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, Plus } from "lucide-react";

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
  const [addSectionDialogOpen, setAddSectionDialogOpen] = useState(false);
  
  const form = useForm<SectionFormData>({
    defaultValues: {
      name: "",
      description: "",
      is_prerequisite: false
    }
  });
  
  const fetchSections = async () => {
    if (!id) return;
    
    setIsLoading(true);
    
    try {
      const { data, error } = await supabase
        .from('curriculum_sections')
        .select('*')
        .eq('curriculum_id', id)
        .order('section_order', { ascending: true });
        
      if (error) {
        throw error;
      }
      
      setSections(data || []);
    } catch (error) {
      console.error("Error fetching sections:", error);
      toast.error("Failed to load sections");
    } finally {
      setIsLoading(false);
    }
  };
  
  useEffect(() => {
    fetchSections();
  }, [id]);
  
  const handleAddSection = async (data: SectionFormData) => {
    if (!id) return;
    
    try {
      // Get the highest order value
      const maxOrder = sections.length > 0 
        ? Math.max(...sections.map(section => section.section_order || 0)) + 1
        : 0;
      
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
        throw error;
      }
      
      if (newSection && newSection[0]) {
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
  
  const handleNavigateBack = () => {
    navigate(-1);
  };
  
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
        <div className="flex space-x-6">
          <button className="text-blue-600 font-medium border-b-2 border-blue-600 pb-2 px-1">
            Sections
          </button>
          <button className="text-gray-500 pb-2 px-1">
            Tests
          </button>
        </div>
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
    </div>
  );
};
