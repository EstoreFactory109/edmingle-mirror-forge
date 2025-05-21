
import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Upload } from "lucide-react";

interface DetailsTabProps {
  courseId: string;
  courseData: {
    title: string;
    description: string;
    duration_hours: number | null;
    image_url: string | null;
    is_published: boolean | null;
  };
  onUpdateSuccess: () => void;
}

interface FormData {
  title: string;
  description: string;
  prettyName: string;
  courseType: string;
  promoVideoUrl: string;
  allowAccessAfterCompletion: boolean;
  allowCourseCompletion: boolean;
  category: string;
  overview: string;
  image_url: string | null;
}

export const DetailsTab = ({ courseId, courseData, onUpdateSuccess }: DetailsTabProps) => {
  const [formData, setFormData] = useState<FormData>({
    title: courseData.title || "",
    description: courseData.description || "",
    prettyName: courseData.title || "",
    courseType: courseData.duration_hours && courseData.duration_hours > 0 ? "online" : "classroom",
    promoVideoUrl: "",
    allowAccessAfterCompletion: false,
    allowCourseCompletion: false,
    category: "uncategorized",
    overview: "",
    image_url: courseData.image_url || null
  });
  const [isUploading, setIsUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(courseData.image_url);

  useEffect(() => {
    // Update the form data when courseData changes
    if (courseData) {
      setFormData(prev => ({
        ...prev,
        title: courseData.title || prev.title,
        description: courseData.description || prev.description,
        prettyName: courseData.title || prev.prettyName,
        courseType: courseData.duration_hours && courseData.duration_hours > 0 ? "online" : "classroom",
        image_url: courseData.image_url || prev.image_url
      }));
      setPreviewUrl(courseData.image_url);
    }
  }, [courseData]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleCheckboxChange = (name: string, checked: boolean) => {
    setFormData(prev => ({ ...prev, [name]: checked }));
  };

  const handleSaveDetails = async () => {
    if (!courseId) return;
    
    try {
      const { error } = await supabase
        .from('courses')
        .update({
          title: formData.title,
          description: formData.description,
          duration_hours: formData.courseType === "online" ? 1 : 0,
          image_url: formData.image_url,
          is_published: courseData.is_published,
          updated_at: new Date().toISOString()
        })
        .eq('id', courseId);

      if (error) {
        toast.error("Error updating course");
        console.error(error);
        return;
      }

      toast.success("Course details updated successfully");
      onUpdateSuccess();
    } catch (error) {
      console.error("Error saving course details:", error);
      toast.error("Error saving course details");
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setIsUploading(true);
    
    try {
      // Validate file size
      if (file.size > 5 * 1024 * 1024) { // 5MB limit
        throw new Error("File size should be less than 5MB");
      }
      
      // Validate file type
      if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
        throw new Error("Only JPEG, PNG, WebP, and GIF files are allowed");
      }
      
      // Create a unique file path for the image
      const fileExt = file.name.split('.').pop();
      const fileName = `${courseId}-${Math.random().toString(36).substring(2)}.${fileExt}`;
      const filePath = `course-thumbnails/${fileName}`;
      
      console.log("Uploading file to:", filePath);
      
      // Upload the file to Supabase Storage
      const { error: uploadError, data: uploadData } = await supabase.storage
        .from('course-assets')
        .upload(filePath, file);

      if (uploadError) {
        console.error("Upload error:", uploadError);
        throw uploadError;
      }
      
      console.log("File uploaded successfully:", uploadData);
      
      // Get the public URL for the uploaded file
      const { data: publicUrlData } = supabase.storage
        .from('course-assets')
        .getPublicUrl(filePath);

      if (publicUrlData) {
        console.log("Public URL:", publicUrlData.publicUrl);
        
        // Update the form data with the new image URL
        setFormData(prev => ({ ...prev, image_url: publicUrlData.publicUrl }));
        setPreviewUrl(publicUrlData.publicUrl);
        toast.success("Image uploaded successfully");
      }
    } catch (error) {
      console.error("Error uploading image:", error);
      toast.error(error instanceof Error ? error.message : "Error uploading image");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="space-y-6">
          {/* Thumbnail Image Upload */}
          <div>
            <h3 className="text-base font-medium mb-2">Thumbnail Image</h3>
            <label htmlFor="thumbnail-upload" className="cursor-pointer block">
              <div className="border border-dashed border-gray-300 rounded-md p-4 md:p-8 text-center hover:bg-gray-50 transition-colors">
                {previewUrl ? (
                  <div className="relative">
                    <img 
                      src={previewUrl} 
                      alt="Course thumbnail" 
                      className="mx-auto max-h-[200px] object-contain mb-2"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50 opacity-0 hover:opacity-100 transition-opacity">
                      <p className="text-white text-sm">Click to change image</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <Upload className="h-10 w-10 text-gray-300 mb-2" />
                    <p className="text-sm font-medium mb-1">{isUploading ? "Uploading..." : "Click or drag file to this area to upload"}</p>
                    <p className="text-xs text-gray-500">Max. file size supported is 5MB. Preferred dimensions for upload is 1080px x 720px</p>
                  </div>
                )}
              </div>
              <input 
                id="thumbnail-upload" 
                type="file" 
                accept="image/*" 
                className="hidden"
                onChange={handleFileUpload} 
                disabled={isUploading}
              />
            </label>
          </div>

          {/* Course Name */}
          <div>
            <label htmlFor="title" className="block text-sm font-medium mb-1">
              Course name <span className="text-red-500">*</span>
            </label>
            <Input 
              id="title" 
              name="title"
              value={formData.title}
              onChange={handleInputChange}
              maxLength={350}
            />
            <div className="text-xs text-right mt-1 text-gray-500">
              {formData.title.length} / 350
            </div>
          </div>

          {/* Description */}
          <div>
            <label htmlFor="description" className="block text-sm font-medium mb-1">
              Description
            </label>
            <Textarea 
              id="description" 
              name="description"
              value={formData.description}
              onChange={handleInputChange}
              className="min-h-[100px]"
              maxLength={2000}
            />
            <div className="text-xs text-right mt-1 text-gray-500">
              {formData.description.length} / 2000
            </div>
          </div>

          {/* Pretty Name */}
          <div>
            <label htmlFor="prettyName" className="block text-sm font-medium mb-1">
              Pretty name
            </label>
            <Input 
              id="prettyName" 
              name="prettyName"
              value={formData.prettyName}
              onChange={handleInputChange}
              maxLength={50}
            />
            <div className="text-xs text-right mt-1 text-gray-500">
              {formData.prettyName.length} / 50
            </div>
          </div>

          {/* Overview */}
          <div>
            <label htmlFor="overview" className="block text-sm font-medium mb-1">
              Overview
            </label>
            <div className="border border-input rounded-md">
              <div className="flex flex-wrap gap-2 border-b border-gray-200 p-2">
                <select className="text-sm border border-gray-200 rounded px-2 py-1">
                  <option>Paragraph</option>
                  <option>Heading 1</option>
                  <option>Heading 2</option>
                  <option>Heading 3</option>
                </select>
                <button type="button" className="px-2 py-1 hover:bg-gray-100 rounded">B</button>
                <button type="button" className="px-2 py-1 hover:bg-gray-100 rounded">I</button>
                <button type="button" className="px-2 py-1 hover:bg-gray-100 rounded">U</button>
              </div>
              <Textarea 
                id="overview" 
                name="overview"
                value={formData.overview}
                onChange={handleInputChange}
                placeholder="Write your course overview here..."
                className="min-h-[150px] border-0 focus-visible:ring-0"
              />
            </div>
          </div>

          {/* Course Type */}
          <div>
            <label className="block text-sm font-medium mb-2">
              Course Type <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className={`border ${formData.courseType === 'online' ? 'border-blue-500 bg-blue-50' : 'border-gray-200'} rounded-md p-4 cursor-pointer`}
                onClick={() => setFormData(prev => ({ ...prev, courseType: 'online' }))}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-medium">Online only</h3>
                    <p className="text-sm text-gray-500">Select this if this package is intended only for online coaching.</p>
                  </div>
                  <div className="h-4 w-4 rounded-full border border-blue-500 flex items-center justify-center">
                    {formData.courseType === 'online' && (
                      <div className="h-2 w-2 rounded-full bg-blue-500"></div>
                    )}
                  </div>
                </div>
              </div>
              
              <div className={`border ${formData.courseType === 'classroom' ? 'border-blue-500 bg-blue-50' : 'border-gray-200'} rounded-md p-4 cursor-pointer`}
                onClick={() => setFormData(prev => ({ ...prev, courseType: 'classroom' }))}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-medium">Classroom Program</h3>
                    <p className="text-sm text-gray-500">Select this if the learners can enrol in this package for classroom program at your institution.</p>
                  </div>
                  <div className="h-4 w-4 rounded-full border border-blue-500 flex items-center justify-center">
                    {formData.courseType === 'classroom' && (
                      <div className="h-2 w-2 rounded-full bg-blue-500"></div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Sub-categories */}
          <div>
            <label className="block text-sm font-medium mb-1">
              Sub-categories
            </label>
            <p className="text-sm text-gray-500 mb-2">Learners will be able to filter the courses by these categories</p>
            <Select 
              defaultValue={formData.category}
              onValueChange={(value) => setFormData(prev => ({ ...prev, category: value }))}
            >
              <SelectTrigger className="w-full md:w-1/2">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="uncategorized">Uncategorized</SelectItem>
                <SelectItem value="development">Development</SelectItem>
                <SelectItem value="business">Business</SelectItem>
                <SelectItem value="finance">Finance & Accounting</SelectItem>
                <SelectItem value="health">Health & Fitness</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Promo Video URL */}
          <div>
            <label htmlFor="promoVideoUrl" className="block text-sm font-medium mb-1">
              Promo video URL
            </label>
            <Input 
              id="promoVideoUrl" 
              name="promoVideoUrl"
              placeholder="Enter Promo video URL"
              value={formData.promoVideoUrl}
              onChange={handleInputChange}
              className="w-full md:w-2/3"
            />
          </div>

          {/* Course Access Settings */}
          <div className="space-y-3">
            <div className="flex items-start space-x-3">
              <Checkbox 
                id="allowAccessAfterCompletion" 
                checked={formData.allowAccessAfterCompletion}
                onCheckedChange={(checked) => handleCheckboxChange('allowAccessAfterCompletion', checked as boolean)}
              />
              <div>
                <Label htmlFor="allowAccessAfterCompletion" className="font-medium">Content access after completion</Label>
                <p className="text-sm text-gray-500">Allow enrolled learners to access course content even after the batch running in this course is marked as completed.</p>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <Checkbox 
                id="allowCourseCompletion" 
                checked={formData.allowCourseCompletion}
                onCheckedChange={(checked) => handleCheckboxChange('allowCourseCompletion', checked as boolean)}
              />
              <div>
                <Label htmlFor="allowCourseCompletion" className="font-medium">Course completion</Label>
                <p className="text-sm text-gray-500">Allow learner to mark course as complete.</p>
              </div>
            </div>
          </div>

          <div className="pt-4 flex flex-wrap gap-2">
            <Button onClick={handleSaveDetails} className="w-full sm:w-auto">Save</Button>
            <Button variant="outline" className="w-full sm:w-auto">Cancel</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
