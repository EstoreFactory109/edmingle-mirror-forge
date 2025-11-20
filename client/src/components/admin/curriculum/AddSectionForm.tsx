
import { useForm } from "react-hook-form";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface SectionFormData {
  name: string;
  description: string;
  is_prerequisite: boolean;
  display: 'all' | 'trainer' | 'student' | 'none';
}

interface AddSectionFormProps {
  curriculumId: string;
  onSuccess: (section: any) => void;
  onCancel: () => void;
  currentSectionsCount: number;
}

export const AddSectionForm = ({ 
  curriculumId, 
  onSuccess, 
  onCancel,
  currentSectionsCount 
}: AddSectionFormProps) => {
  const form = useForm<SectionFormData>({
    defaultValues: {
      name: "",
      description: "",
      is_prerequisite: false,
      display: 'all'
    }
  });
  
  const handleAddSection = async (data: SectionFormData) => {
    if (!curriculumId) return;
    
    try {
      // Get the highest order value
      const maxOrder = currentSectionsCount;
      
      console.log("Adding section with order:", maxOrder);
      
      const { data: newSection, error } = await supabase
        .from('curriculum_sections')
        .insert({
          curriculum_id: curriculumId,
          name: data.name,
          description: data.description,
          is_prerequisite: data.is_prerequisite,
          section_order: maxOrder,
          display: data.display
        })
        .select();
        
      if (error) {
        console.error("Error adding section:", error);
        throw error;
      }
      
      if (newSection && newSection[0]) {
        console.log("Section added:", newSection[0]);
        toast.success("Section added successfully");
        
        // Update the sections count in the parent curriculum
        await supabase
          .from('curriculum')
          .update({ sections_count: currentSectionsCount + 1 })
          .eq('id', curriculumId);
          
        form.reset();
        onSuccess(newSection[0]);
      }
    } catch (error) {
      console.error("Error adding section:", error);
      toast.error("Failed to add section");
    }
  };
  
  return (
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
        
        <FormField
          control={form.control}
          name="display"
          render={({ field }) => (
            <FormItem>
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
            onClick={onCancel}
          >
            Back
          </Button>
          <Button type="submit">
            Add Section
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};
