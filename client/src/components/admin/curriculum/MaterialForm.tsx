
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface MaterialFormProps {
  sectionId: string;
  materialType: string;
  onSave: () => void;
  onCancel: () => void;
}

interface MaterialFormData {
  title: string;
  description?: string;
  url?: string;
  file?: File;
  display: 'all' | 'trainer' | 'student' | 'none';
}

export const MaterialForm = ({ sectionId, materialType, onSave, onCancel }: MaterialFormProps) => {
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  
  const form = useForm<MaterialFormData>({
    defaultValues: {
      title: "",
      description: "",
      url: "",
      display: 'all'
    },
  });
  
  const requiresFile = ["video", "audio", "pdf", "image", "doc", "sheet", "slide", "zip", "scorm-zip"].includes(materialType);
  const requiresUrl = ["youtube", "link"].includes(materialType);
  
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
    }
  };
  
  const handleSubmit = async (data: MaterialFormData) => {
    try {
      setIsUploading(true);
      
      let fileUrl = "";
      
      // If material type requires a file and a file is selected, upload it
      if (requiresFile && selectedFile) {
        // Create course-materials bucket if it doesn't exist
        const { data: buckets } = await supabase.storage.listBuckets();
        if (!buckets?.some(bucket => bucket.name === 'course-materials')) {
          await supabase.storage.createBucket('course-materials', {
            public: true
          });
        }
        
        // Upload file to storage
        const fileName = `${sectionId}/${Date.now()}-${selectedFile.name}`;
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('course-materials')
          .upload(fileName, selectedFile, {
            cacheControl: '3600',
            upsert: false
          });
          
        if (uploadError) {
          throw new Error(`Error uploading file: ${uploadError.message}`);
        }
        
        // Get public URL for the uploaded file
        const { data: publicUrlData } = supabase.storage
          .from('course-materials')
          .getPublicUrl(fileName);
          
        fileUrl = publicUrlData.publicUrl;
      }
      
      // Insert material record into database
      const { error } = await supabase
        .from('curriculum_materials')
        .insert({
          section_id: sectionId,
          title: data.title,
          description: data.description || null,
          type: materialType,
          url: requiresUrl ? data.url : fileUrl,
          content: null, // For text/HTML type content would go here
          is_required: false,
          material_order: 0, // Will be updated later with proper ordering
          display: data.display
        });
        
      if (error) {
        throw new Error(`Error saving material: ${error.message}`);
      }
      
      toast.success("Material added successfully!");
      onSave();
      
    } catch (error) {
      console.error("Error adding material:", error);
      toast.error("Failed to add material. Please try again.");
    } finally {
      setIsUploading(false);
    }
  };
  
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
        <FormField
          control={form.control}
          name="title"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Title</FormLabel>
              <FormControl>
                <Input placeholder="Enter material title" {...field} required />
              </FormControl>
            </FormItem>
          )}
        />
        
        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Description (optional)</FormLabel>
              <FormControl>
                <Textarea 
                  placeholder="Enter description" 
                  className="resize-none" 
                  {...field} 
                />
              </FormControl>
            </FormItem>
          )}
        />
        
        {requiresFile && (
          <div>
            <FormLabel className="block mb-2">Upload File</FormLabel>
            <Input 
              type="file" 
              onChange={handleFileChange}
              required
            />
          </div>
        )}
        
        {requiresUrl && (
          <FormField
            control={form.control}
            name="url"
            render={({ field }) => (
              <FormItem>
                <FormLabel>URL</FormLabel>
                <FormControl>
                  <Input placeholder="Enter URL" {...field} required />
                </FormControl>
              </FormItem>
            )}
          />
        )}
        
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
        
        <div className="flex justify-end space-x-2 pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isUploading}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isUploading}>
            {isUploading ? "Saving..." : "Continue"}
          </Button>
        </div>
      </form>
    </Form>
  );
};
