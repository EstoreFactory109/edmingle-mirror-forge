
import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api-config";
import { useAppSelector } from "@/store/hooks";
import { Upload, Users, Clock, BookOpen, Calendar, Video, ExternalLink } from "lucide-react";
import MDEditor from '@uiw/react-md-editor';

// Function to convert Markdown to HTML
const markdownToHtml = (markdown: string): string => {
  if (!markdown) return '';
  
  // Simple markdown to HTML conversion
  let html = markdown
    // Headers
    .replace(/^### (.*$)/gim, '<h3>$1</h3>')
    .replace(/^## (.*$)/gim, '<h2>$1</h2>')
    .replace(/^# (.*$)/gim, '<h1>$1</h1>')
    // Bold
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    // Italic
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    // Code blocks
    .replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>')
    // Inline code
    .replace(/`(.*?)`/g, '<code>$1</code>')
    // Links
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    // Line breaks
    .replace(/\n/g, '<br>');
  
  // Handle lists
  html = html
    // Unordered lists
    .replace(/^[\s]*[-*+]\s+(.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>')
    // Ordered lists
    .replace(/^[\s]*\d+\.\s+(.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/s, '<ol>$1</ol>');
  
  return html;
};

interface DetailsTabProps {
  courseId: string;
  courseData: {
    _id: string;
    title: string;
    description: string;
    duration_hours: number | null;
    image_url: string | null;
    is_published: boolean | null;
    types: 'live' | 'video' | 'webinar';
    trainers: Array<{
      _id: string;
      first_name: string;
      last_name: string;
    }>;
    created_by: string;
    category: string;
  };
  onUpdateSuccess: () => void;
}

interface Pricing {
  _id?: string;
  duration: number; // 1-12 months
  amount: number;
}

interface FormData {
  title: string;
  description: string;
  duration_hours: number;
  types: 'live' | 'video' | 'webinar';
  image_url: string | null;
  is_published: boolean;
  price: Pricing[];
}

export const DetailsTab = ({ courseId, courseData, onUpdateSuccess }: DetailsTabProps) => {
  const [formData, setFormData] = useState<FormData>({
    title: courseData.title || "",
    description: courseData.description || "",
    duration_hours: courseData.duration_hours || 1,
    types: courseData.types || 'live',
    image_url: courseData.image_url || null,
    is_published: courseData.is_published || false,
    price: Array.isArray(courseData.price) ? courseData.price : []
  });
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(courseData.image_url);
  const user = useAppSelector(state => state.user.user);

  useEffect(() => {
    // Update the form data when courseData changes
    if (courseData) {
      setFormData(prev => ({
        ...prev,
        title: courseData.title || prev.title,
        description: courseData.description || prev.description,
        duration_hours: courseData.duration_hours || prev.duration_hours,
        types: courseData.types || prev.types,
        image_url: courseData.image_url || prev.image_url,
        is_published: courseData.is_published || prev.is_published,
        price: Array.isArray(courseData.price) ? courseData.price : prev.price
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
    if (!courseId || !user?.accessToken) return;
    
    try {
      setIsSaving(true);
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.course.update}/${courseId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify({
          title: formData.title,
          description: markdownToHtml(formData.description),
          duration_hours: formData.duration_hours,
          types: formData.types,
          image_url: formData.image_url,
          is_published: formData.is_published,
          price: JSON.stringify(formData.price),
          who_is_suitable_for: markdownToHtml(formData.who_is_suitable_for || ''),
          program_structure: markdownToHtml(formData.program_structure || '')
        })
      });

      const responseData = await response.json();

      if (!response.ok) {
        toast.error(responseData.message || "Error updating course");
        console.error("Update error:", responseData);
        return;
      }

      toast.success("Course details updated successfully");
      onUpdateSuccess();
    } catch (error) {
      console.error("Error saving course details:", error);
      toast.error("Error saving course details");
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Clear the input so the same file can be selected again if needed
    e.target.value = '';
    
    // Validate file size
    if (file.size > 5 * 1024 * 1024) { // 5MB limit
      toast.error("File size should be less than 5MB");
      return;
    }
    
    // Validate file type
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      toast.error("Only JPEG, PNG, WebP, and GIF files are allowed");
      return;
    }

    // Create immediate preview using FileReader
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      setPreviewUrl(result);
    };
    reader.readAsDataURL(file);
    
    if (!user?.accessToken) {
      toast.error("Not authenticated");
      return;
    }

    setIsUploading(true);

    try {
      // Uploads immediately (separately from the rest of this tab's unsaved fields,
      // which are only sent when "Save" is clicked) via the same Cloudinary path
      // course creation uses — multer parses `image` server-side and returns the
      // resulting hosted URL.
      const body = new FormData();
      body.append('image', file);

      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.course.update}/${courseId}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${user.accessToken}`
        },
        credentials: 'include',
        body
      });

      const responseData = await response.json();

      if (!response.ok) {
        throw new Error(responseData.message || "Error uploading image");
      }

      const uploadedUrl: string | undefined = responseData.data?.course?.image_url;
      if (!uploadedUrl) {
        throw new Error("Upload succeeded but no image URL was returned");
      }

      setFormData(prev => ({ ...prev, image_url: uploadedUrl }));
      setPreviewUrl(uploadedUrl);
      toast.success("Image uploaded successfully");
    } catch (error) {
      console.error("Error uploading image:", error);
      toast.error(error instanceof Error ? error.message : "Error uploading image");
      // Revert the local preview — the upload didn't actually persist anything.
      setPreviewUrl(formData.image_url);
    } finally {
      setIsUploading(false);
    }
  };

  // Clears the thumbnail locally; only takes effect once "Save" sends the updated
  // form. (The backend leaves image_url untouched when it receives an empty value,
  // so this cannot be used to delete an already-saved image — only to skip setting
  // one before the first save.)
  const handleRemoveImage = () => {
    setPreviewUrl(null);
    setFormData(prev => ({ ...prev, image_url: null }));
    toast.success("Image removed");
  };

  return (
    <div className="space-y-6">
      {/* Course Information Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            Course Information
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Thumbnail Image Upload */}
          <div>
            <Label className="text-base font-medium mb-2">Thumbnail Image</Label>
            <label htmlFor="thumbnail-upload" className="cursor-pointer block">
              <div className="border border-dashed border-gray-300 rounded-md p-4 md:p-8 text-center hover:bg-gray-50 transition-colors">
                {previewUrl ? (
                  <div className="relative">
                    <img 
                      src={previewUrl} 
                      alt="Course thumbnail" 
                      className="mx-auto max-h-[200px] object-contain mb-2"
                    />
                    {isUploading && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50">
                        <div className="flex flex-col items-center">
                          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white mb-2"></div>
                          <p className="text-white text-sm">Uploading...</p>
                        </div>
                      </div>
                    )}
                    {!isUploading && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50 opacity-0 hover:opacity-100 transition-opacity">
                        <div className="flex flex-col items-center gap-2">
                          <p className="text-white text-sm">Click to change image</p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveImage();
                            }}
                            className="px-3 py-1 bg-red-500 text-white text-xs rounded hover:bg-red-600 transition-colors"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    )}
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
            <Label htmlFor="title" className="block text-sm font-medium mb-1">
              Course Name <span className="text-red-500">*</span>
            </Label>
            <Input 
              id="title" 
              name="title"
              value={formData.title}
              onChange={handleInputChange}
              maxLength={200}
            />
            <div className="text-xs text-right mt-1 text-gray-500">
              {formData.title.length} / 200
            </div>
          </div>

          {/* Description */}
          <div>
            <Label htmlFor="description" className="block text-sm font-medium mb-1">
              Description
            </Label>
            <div className="border rounded-md">
              <MDEditor
                value={formData.description}
                onChange={(value) => setFormData({...formData, description: value || ""})}
                data-color-mode="light"
                height={300}
                textareaProps={{
                  placeholder: "Describe what your course covers... Use the toolbar above to format your text with bold, italics, bullet points, etc."
                }}
              />
            </div>
            <div className="text-xs text-right mt-1 text-gray-500">
              {formData.description.length} / 2000
            </div>
          </div>

          {/* Duration Hours */}
          <div>
            <Label htmlFor="duration_hours" className="block text-sm font-medium mb-1">
              Duration (Hours) <span className="text-red-500">*</span>
            </Label>
            <Input 
              id="duration_hours" 
              name="duration_hours"
              type="number"
              min="1"
              max="1000"
              value={formData.duration_hours}
              onChange={handleInputChange}
              className="w-full md:w-1/3"
            />
          </div>

          {/* Price */}
          <div>
            <Label className="block text-sm font-medium mb-2">
              Pricing Packages
            </Label>
            <div className="space-y-3">
              {(formData.price || []).map((pricing, index) => (
                <div key={index} className="flex gap-2 items-end">
                  <div className="flex-1">
                    <Label htmlFor={`duration-type-${index}`} className="text-xs">Duration Type</Label>
                    <Select
                      value={pricing.durationType || 'monthly'}
                      onValueChange={(value) => {
                        const currentPrice = formData.price || [];
                        const newPrice = [...currentPrice];
                        newPrice[index] = { ...newPrice[index], durationType: value as 'daily' | 'weekly' | 'monthly' };
                        setFormData({...formData, price: newPrice});
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="daily">Daily</SelectItem>
                        <SelectItem value="weekly">Weekly</SelectItem>
                        <SelectItem value="monthly">Monthly</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex-1">
                    <Label htmlFor={`duration-${index}`} className="text-xs">Duration Value</Label>
                    <Input
                      id={`duration-${index}`}
                      type="number"
                      min="1"
                      max={pricing.durationType === 'daily' ? 30 : pricing.durationType === 'weekly' ? 12 : 12}
                      value={pricing.duration}
                      onChange={(e) => {
                        const currentPrice = formData.price || [];
                        const newPrice = [...currentPrice];
                        newPrice[index] = { ...newPrice[index], duration: parseInt(e.target.value) || 1 };
                        setFormData({...formData, price: newPrice});
                      }}
                      placeholder="1-12"
                      className="w-full"
                    />
                  </div>
                  <div className="flex-1">
                    <Label htmlFor={`amount-${index}`} className="text-xs">Price (₹)</Label>
                    <Input
                      id={`amount-${index}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={pricing.amount}
                      onChange={(e) => {
                        const currentPrice = formData.price || [];
                        const newPrice = [...currentPrice];
                        newPrice[index] = { ...newPrice[index], amount: parseFloat(e.target.value) || 0 };
                        setFormData({...formData, price: newPrice});
                      }}
                      placeholder="Enter price"
                      className="w-full"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const currentPrice = formData.price || [];
                      const newPrice = currentPrice.filter((_, i) => i !== index);
                      setFormData({...formData, price: newPrice});
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  const currentPrice = formData.price || [];
                  setFormData({
                    ...formData,
                    price: [...currentPrice, { duration: 1, durationType: 'monthly', amount: 0 }]
                  });
                }}
              >
                Add Pricing Package
              </Button>
            </div>
          </div>

          {/* Course Type */}
          <div>
            <Label className="block text-sm font-medium mb-2">
              Course Type <span className="text-red-500">*</span>
            </Label>
            <Select 
              value={formData.types}
              onValueChange={(value: 'live' | 'video' | 'webinar') => setFormData(prev => ({ ...prev, types: value }))}
            >
              <SelectTrigger className="w-full md:w-1/2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="live">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    Live Course
                  </div>
                </SelectItem>
                <SelectItem value="video">
                  <div className="flex items-center gap-2">
                    <Video className="h-4 w-4" />
                    Video Course
                  </div>
                </SelectItem>
                <SelectItem value="webinar">
                  <div className="flex items-center gap-2">
                    <ExternalLink className="h-4 w-4" />
                    Webinar Course
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Published Status */}
          <div>
            <Label className="block text-sm font-medium mb-2">
              Publication Status
            </Label>
            <Select 
              value={formData.is_published ? 'published' : 'draft'}
              onValueChange={(value) => setFormData(prev => ({ ...prev, is_published: value === 'published' }))}
            >
              <SelectTrigger className="w-full md:w-1/2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="published">Published</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="pt-4 flex flex-wrap gap-2">
            <Button onClick={handleSaveDetails} disabled={isSaving} className="w-full sm:w-auto">
              {isSaving ? 'Saving...' : 'Save Changes'}
            </Button>
            <Button variant="outline" className="w-full sm:w-auto">Cancel</Button>
          </div>
        </CardContent>
      </Card>

      {/* Trainers Information Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Assigned Trainers
          </CardTitle>
        </CardHeader>
        <CardContent>
          {courseData.trainers && courseData.trainers.length > 0 ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {courseData.trainers.map((trainer, index) => (
                  <Badge key={index} variant="secondary" className="text-sm px-3 py-1">
                    <Users className="h-3 w-3 mr-1" />
                    {trainer.first_name} {trainer.last_name}
                  </Badge>
                ))}
              </div>
              <p className="text-sm text-gray-600">
                Total trainers assigned: {courseData.trainers.length}
              </p>
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <Users className="h-12 w-12 mx-auto mb-4 text-gray-300" />
              <p className="text-lg font-medium">No trainers assigned</p>
              <p className="text-sm">This course doesn't have any trainers assigned yet.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
