import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import AdminLayout from "@/components/admin/AdminLayout";
import { ChevronLeft, Copy } from "lucide-react";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent
} from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Course {
  id: string;
  title: string;
  description: string;
  image_url: string | null;
  is_published: boolean;
  duration_hours: number | null;
  created_at: string;
  updated_at: string;
}

interface Batch {
  id: string;
  name: string;
  manager: string | null;
  status: string;
  start_date: string | null;
  enrollments: number;
}

interface Curriculum {
  id: string;
  name: string;
  sections: number;
}

interface PricingPlan {
  id: string;
  name: string;
  type: string;
  price: number;
  expiry: string | null;
}

interface Learner {
  id: string;
  name: string;
  contact: string;
  enrolled_on: string;
  attendance: number;
  progress: number;
}

const CourseDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("details");
  const [course, setCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [curriculum, setCurriculum] = useState<Curriculum[]>([]);
  const [pricingPlans, setPricingPlans] = useState<PricingPlan[]>([]);
  const [learners, setLearners] = useState<Learner[]>([]);

  // Form state for details tab
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    prettyName: "",
    courseType: "online",
    promoVideoUrl: "",
    allowAccessAfterCompletion: false,
    allowCourseCompletion: false,
    category: "uncategorized"
  });

  // Publishing settings
  const [publishSettings, setPublishSettings] = useState({
    web: true,
    android: false,
    ios: false,
    enableFreePreview: false,
    onDemandCourse: false,
    featured: false
  });
  
  // Drip settings
  const [dripSettings, setDripSettings] = useState({
    releaseType: "enrollment", // "enrollment", "batch_start", "specific_date"
  });

  const fetchCourseData = async () => {
    if (!id) return;
    
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('courses')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        toast.error("Error loading course");
        console.error(error);
        return;
      }

      setCourse(data);
      setFormData({
        title: data.title || "",
        description: data.description || "",
        prettyName: data.title || "",
        courseType: data.duration_hours > 0 ? "online" : "classroom",
        promoVideoUrl: "",
        allowAccessAfterCompletion: false,
        allowCourseCompletion: false,
        category: "uncategorized"
      });

      // Fetch batches - Note we removed 'status' since it doesn't exist in the schema
      const { data: batchesData, error: batchesError } = await supabase
        .from('batches')
        .select('id, title, start_date')
        .eq('course_id', id);
        
      if (!batchesError && batchesData) {
        // Get enrollment counts for each batch
        const batchesWithEnrollments = await Promise.all(batchesData.map(async (batch) => {
          const { count } = await supabase
            .from('enrollments')
            .select('id', { count: 'exact' })
            .eq('batch_id', batch.id);
            
          // Create a properly structured batch object
          return {
            id: batch.id,
            name: batch.title || "Unnamed Batch", // Map title to name to match the interface
            manager: "Admin", // Default value
            status: "Active", // Set a default status since it's not in the DB
            start_date: batch.start_date,
            enrollments: count || 0
          };
        }));
        
        setBatches(batchesWithEnrollments);
      }
      
      // Mock curriculum data
      setCurriculum([
        { id: "1", name: "Introduction", sections: 0 }
      ]);
      
      // Fetch pricing plans
      const { data: pricingData, error: pricingError } = await supabase
        .from('pricing_plans')
        .select('*')
        .eq('course_id', id);
        
      if (!pricingError && pricingData) {
        const formattedPricingPlans = pricingData.map(plan => ({
          id: plan.id,
          name: plan.name || "Standard Plan",
          type: plan.is_active ? "Active" : "Inactive",
          price: plan.price || 0,
          expiry: null // We don't have this field in the database, so default to null
        }));
        
        setPricingPlans(formattedPricingPlans);
      }
      
      // Mock learners data
      setLearners([]);
    } catch (error) {
      console.error("Error fetching course:", error);
      toast.error("Error loading course data");
    } finally {
      setLoading(false);
    }
  };
  
  useEffect(() => {
    fetchCourseData();
  }, [id]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleCheckboxChange = (name: string, checked: boolean) => {
    setFormData(prev => ({ ...prev, [name]: checked }));
  };

  const handlePublishSettingChange = (name: string, checked: boolean) => {
    setPublishSettings(prev => ({ ...prev, [name]: checked }));
  };

  const handleSaveDetails = async () => {
    if (!id) return;
    
    try {
      const { error } = await supabase
        .from('courses')
        .update({
          title: formData.title,
          description: formData.description,
          duration_hours: formData.courseType === "online" ? 1 : 0,
          updated_at: new Date().toISOString()
        })
        .eq('id', id);

      if (error) {
        toast.error("Error updating course");
        console.error(error);
        return;
      }

      toast.success("Course details updated successfully");
      fetchCourseData(); // Refresh data
    } catch (error) {
      console.error("Error saving course details:", error);
      toast.error("Error saving course details");
    }
  };

  const handlePublishCourse = async () => {
    if (!id) return;
    
    try {
      const { error } = await supabase
        .from('courses')
        .update({
          is_published: true,
          updated_at: new Date().toISOString()
        })
        .eq('id', id);

      if (error) {
        toast.error("Error publishing course");
        console.error(error);
        return;
      }

      toast.success("Course published successfully");
      fetchCourseData(); // Refresh data
    } catch (error) {
      console.error("Error publishing course:", error);
      toast.error("Error publishing course");
    }
  };

  const handleUnpublishCourse = async () => {
    if (!id) return;
    
    try {
      const { error } = await supabase
        .from('courses')
        .update({
          is_published: false,
          updated_at: new Date().toISOString()
        })
        .eq('id', id);

      if (error) {
        toast.error("Error unpublishing course");
        console.error(error);
        return;
      }

      toast.success("Course unpublished successfully");
      fetchCourseData(); // Refresh data
    } catch (error) {
      console.error("Error unpublishing course:", error);
      toast.error("Error unpublishing course");
    }
  };

  if (loading) {
    return (
      <AdminLayout>
        <div className="p-6 w-full max-w-6xl mx-auto">
          <div className="flex items-center justify-start mb-6">
            <Button variant="ghost" onClick={() => navigate('/admin/courses')}>
              <ChevronLeft className="h-4 w-4 mr-2" />
              Back to Courses
            </Button>
          </div>
          <div className="text-center py-12">
            <p className="text-lg text-gray-500">Loading course details...</p>
          </div>
        </div>
      </AdminLayout>
    );
  }

  if (!course) {
    return (
      <AdminLayout>
        <div className="p-6 w-full max-w-6xl mx-auto">
          <div className="flex items-center justify-start mb-6">
            <Button variant="ghost" onClick={() => navigate('/admin/courses')}>
              <ChevronLeft className="h-4 w-4 mr-2" />
              Back to Courses
            </Button>
          </div>
          <div className="text-center py-12">
            <p className="text-lg text-gray-500">Course not found</p>
          </div>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="p-6 w-full max-w-6xl mx-auto">
        {/* Header with back button and course title */}
        <div className="bg-gray-50 p-4 rounded-md mb-6">
          <div className="flex items-center justify-start">
            <Button variant="ghost" onClick={() => navigate('/admin/courses')} className="mb-2">
              <ChevronLeft className="h-4 w-4 mr-2" />
              Back to Courses
            </Button>
          </div>
          <div className="flex items-center">
            <h1 className="text-xl font-semibold">Create and Edit your Course</h1>
          </div>
          <div className="flex items-center text-sm text-gray-500">
            {course.title} <Copy className="h-4 w-4 ml-2 cursor-pointer" />
          </div>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid grid-cols-6 mb-8">
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="curriculum">Curriculum</TabsTrigger>
            <TabsTrigger value="batches">Batches</TabsTrigger>
            <TabsTrigger value="pricing">Pricing and Publishing</TabsTrigger>
            <TabsTrigger value="learners">Learners</TabsTrigger>
            <TabsTrigger value="drip">Drip</TabsTrigger>
          </TabsList>

          {/* Details Tab */}
          <TabsContent value="details" className="space-y-6">
            <Card>
              <CardContent className="pt-6">
                <div className="space-y-6">
                  {/* Thumbnail Image Upload */}
                  <div>
                    <h3 className="text-base font-medium mb-2">Thumbnail Image</h3>
                    <div className="border border-dashed border-gray-300 rounded-md p-8 text-center">
                      <div className="flex flex-col items-center">
                        <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-gray-300 mb-2">
                          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7"></path>
                          <path d="m18 2 4 4"></path>
                          <path d="m17 9-8 8"></path>
                          <path d="m9 17-2 2"></path>
                        </svg>
                        <p className="text-sm font-medium mb-1">Click or drag file to this area to upload</p>
                        <p className="text-xs text-gray-500">Max. file size supported is 1MB. Preferred dimensions for upload is 1080px x 720px</p>
                      </div>
                    </div>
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
                    <div className="border border-input rounded-md p-2 min-h-[100px]">
                      <div className="flex gap-2 border-b border-gray-200 pb-2 mb-2">
                        <select className="text-sm border border-gray-200 rounded px-2">
                          <option>Paragraph</option>
                        </select>
                        <button className="px-2">B</button>
                        <button className="px-2">I</button>
                        <button className="px-2">U</button>
                      </div>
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
                    <Select defaultValue="uncategorized">
                      <SelectTrigger>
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

                  <div className="pt-4">
                    <Button onClick={handleSaveDetails}>Save</Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Curriculum Tab */}
          <TabsContent value="curriculum" className="space-y-6">
            <div className="flex justify-between items-center mb-4">
              <div className="text-sm">All Curriculums <span className="ml-2 bg-gray-200 px-2 py-1 rounded">{curriculum.length}</span></div>
              <Button>+ Add Curriculum</Button>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">Sr.</TableHead>
                  <TableHead>Curriculum Name</TableHead>
                  <TableHead>Content</TableHead>
                  <TableHead className="w-24">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {curriculum.length > 0 ? (
                  curriculum.map((item, index) => (
                    <TableRow key={item.id}>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell>{item.name}</TableCell>
                      <TableCell>
                        <div className="flex items-center">
                          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1">
                            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
                            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
                          </svg>
                          {item.sections} Section(s)
                        </div>
                      </TableCell>
                      <TableCell>
                        <button className="text-gray-500">
                          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="1"></circle>
                            <circle cx="19" cy="12" r="1"></circle>
                            <circle cx="5" cy="12" r="1"></circle>
                          </svg>
                        </button>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8">
                      No curriculums found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TabsContent>

          {/* Batches Tab */}
          <TabsContent value="batches" className="space-y-6">
            <div className="flex justify-between items-center mb-4">
              <div className="text-sm">Active Batches <span className="ml-2 bg-gray-200 px-2 py-1 rounded">{batches.length}</span></div>
              <div className="flex gap-4">
                <Input className="w-64" placeholder="Search by batch name..." />
                <Button>+ Create Batch</Button>
              </div>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Batch name</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Subject & Instructor</TableHead>
                  <TableHead>Batch manager</TableHead>
                  <TableHead className="w-24">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batches.length > 0 ? (
                  batches.map((batch) => (
                    <TableRow key={batch.id}>
                      <TableCell>
                        <div>
                          {batch.name}
                          <div className="flex items-center text-xs mt-1">
                            <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded mr-2">DEFAULT</span>
                            <span className="flex items-center text-gray-500">
                              <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1">
                                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                                <circle cx="9" cy="7" r="4"></circle>
                                <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                                <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                              </svg>
                              {batch.enrollments} Learners
                            </span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>{course.title}</TableCell>
                      <TableCell>Not set</TableCell>
                      <TableCell>Instructor Name</TableCell>
                      <TableCell>{batch.manager || "Admin"}</TableCell>
                      <TableCell>
                        <button className="text-gray-500">
                          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="1"></circle>
                            <circle cx="19" cy="12" r="1"></circle>
                            <circle cx="5" cy="12" r="1"></circle>
                          </svg>
                        </button>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8">
                      No batches found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TabsContent>

          {/* Pricing and Publishing Tab */}
          <TabsContent value="pricing" className="space-y-6">
            <Card>
              <CardContent className="pt-6">
                <div className="space-y-6">
                  <div>
                    <h3 className="text-base font-medium mb-2">Publish to platforms</h3>
                    <p className="text-sm text-gray-500 mb-4">The course will only be visible on the platforms selected</p>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className={`border ${publishSettings.web ? 'border-blue-500' : 'border-gray-200'} rounded-md p-4`}>
                        <div className="flex justify-between items-start">
                          <div>
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-blue-500">
                              <circle cx="12" cy="12" r="10"></circle>
                              <line x1="2" y1="12" x2="22" y2="12"></line>
                              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
                            </svg>
                            <h4 className="font-medium mt-2">Web</h4>
                            <p className="text-sm text-gray-500 mt-1">Publish this course on your web domain for browser access.</p>
                          </div>
                          <Checkbox 
                            checked={publishSettings.web}
                            onCheckedChange={(checked) => handlePublishSettingChange('web', checked as boolean)}
                          />
                        </div>
                      </div>

                      <div className={`border ${publishSettings.android ? 'border-blue-500' : 'border-gray-200'} rounded-md p-4`}>
                        <div className="flex justify-between items-start">
                          <div>
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-green-500">
                              <path d="M5 17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-1"></path>
                              <polygon points="12 15 17 21 7 21 12 15"></polygon>
                            </svg>
                            <h4 className="font-medium mt-2">Android app</h4>
                            <p className="text-sm text-gray-500 mt-1">Make this course available on your Android app for wider reach.</p>
                          </div>
                          <Checkbox 
                            checked={publishSettings.android}
                            onCheckedChange={(checked) => handlePublishSettingChange('android', checked as boolean)}
                          />
                        </div>
                      </div>

                      <div className={`border ${publishSettings.ios ? 'border-blue-500' : 'border-gray-200'} rounded-md p-4`}>
                        <div className="flex justify-between items-start">
                          <div>
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gray-500">
                              <path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 18 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-4 4.78C4 12 7 20 10 20c1.25 0 2.5-1.06 4-1.06Z"></path>
                              <path d="M10 2c1 .5 2 2 2 5"></path>
                            </svg>
                            <h4 className="font-medium mt-2">iOS app</h4>
                            <p className="text-sm text-gray-500 mt-1">Feature this course on your iOS app for Apple iPhone and iPad users.</p>
                          </div>
                          <Checkbox 
                            checked={publishSettings.ios}
                            onCheckedChange={(checked) => handlePublishSettingChange('ios', checked as boolean)}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Additional settings */}
                  <div className="space-y-3 pt-4">
                    <div className="flex items-start space-x-3">
                      <Checkbox 
                        id="enableFreePreview" 
                        checked={publishSettings.enableFreePreview}
                        onCheckedChange={(checked) => handlePublishSettingChange('enableFreePreview', checked as boolean)}
                      />
                      <div>
                        <Label htmlFor="enableFreePreview" className="font-medium">Enable free preview</Label>
                        <p className="text-sm text-gray-500">Users can enrol in free preview of this course and can access course content marked as "Free Preview"</p>
                      </div>
                    </div>

                    <div className="flex items-start space-x-3">
                      <Checkbox 
                        id="onDemandCourse" 
                        checked={publishSettings.onDemandCourse}
                        onCheckedChange={(checked) => handlePublishSettingChange('onDemandCourse', checked as boolean)}
                      />
                      <div>
                        <Label htmlFor="onDemandCourse" className="font-medium">On-Demand Course</Label>
                        <p className="text-sm text-gray-500">New enrollments for this course will be disabled from website and mobile apps. Enrollments can be only done from admin panel.</p>
                      </div>
                    </div>

                    <div className="flex items-start space-x-3">
                      <Checkbox 
                        id="featured" 
                        checked={publishSettings.featured}
                        onCheckedChange={(checked) => handlePublishSettingChange('featured', checked as boolean)}
                      />
                      <div>
                        <Label htmlFor="featured" className="font-medium">Mark as Featured</Label>
                        <p className="text-sm text-gray-500">This course will be shown as a featured course on the learner's portal.</p>
                      </div>
                    </div>
                  </div>

                  {/* Pricing Plans */}
                  <div className="pt-6">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-base font-medium">Pricing Plans for this branch <span className="ml-2 bg-gray-200 px-2 py-1 rounded text-xs font-normal">{pricingPlans.length}</span></h3>
                      <Button variant="outline">+ Create / Edit Plan</Button>
                    </div>

                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-16">Sr.</TableHead>
                          <TableHead>Pricing plan Name</TableHead>
                          <TableHead>Plan type</TableHead>
                          <TableHead>Price</TableHead>
                          <TableHead>Expiry</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pricingPlans.length > 0 ? (
                          pricingPlans.map((plan, index) => (
                            <TableRow key={plan.id}>
                              <TableCell>{index + 1}</TableCell>
                              <TableCell>{plan.name}</TableCell>
                              <TableCell>{plan.type}</TableCell>
                              <TableCell>₹{plan.price}</TableCell>
                              <TableCell>{plan.expiry || "Never"}</TableCell>
                            </TableRow>
                          ))
                        ) : (
                          <TableRow>
                            <TableCell colSpan={5} className="text-center py-8">
                              No pricing plans found
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="pt-6 flex justify-end gap-4">
                    <Button variant="outline" onClick={handleUnpublishCourse}>Unpublish</Button>
                    <Button onClick={handlePublishCourse}>Update</Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Learners Tab */}
          <TabsContent value="learners" className="space-y-6">
            <div className="flex items-center gap-4 mb-4">
              <Select defaultValue="all">
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="Select batch" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Batches</SelectItem>
                  {batches.map(batch => (
                    <SelectItem key={batch.id} value={batch.id}>{batch.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">Sr.</TableHead>
                  <TableHead>Learner name</TableHead>
                  <TableHead>Contact Details</TableHead>
                  <TableHead>Enrolled On</TableHead>
                  <TableHead>Attendance</TableHead>
                  <TableHead>Curriculum Progress</TableHead>
                  <TableHead className="w-24">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {learners.length > 0 ? (
                  learners.map((learner, index) => (
                    <TableRow key={learner.id}>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell>{learner.name}</TableCell>
                      <TableCell>{learner.contact}</TableCell>
                      <TableCell>{new Date(learner.enrolled_on).toLocaleDateString()}</TableCell>
                      <TableCell>{learner.attendance}%</TableCell>
                      <TableCell>{learner.progress}%</TableCell>
                      <TableCell>
                        <button className="text-gray-500">
                          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="1"></circle>
                            <circle cx="19" cy="12" r="1"></circle>
                            <circle cx="5" cy="12" r="1"></circle>
                          </svg>
                        </button>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-16">
                      <div className="flex flex-col items-center justify-center">
                        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" className="text-gray-300 mb-4">
                          <path d="M15.5 2H8.6c-.4 0-.8.2-1.1.5-.3.3-.5.7-.5 1.1v12.8c0 .4.2.8.5 1.1.3.3.7.5 1.1.5h9.8c.4 0 .8-.2 1.1-.5.3-.3.5-.7.5-1.1V6.5L15.5 2z"></path>
                          <path d="M3 7.6v12.8c0 .4.2.8.5 1.1.3.3.7.5 1.1.5h9.8"></path>
                          <path d="M15 2v5h5"></path>
                        </svg>
                        <p className="text-gray-500">No data</p>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TabsContent>

          {/* Drip Tab */}
          <TabsContent value="drip" className="space-y-6">
            <Card>
              <CardContent className="pt-6">
                <div className="space-y-6">
                  <div>
                    <h3 className="text-lg font-medium mb-4">Drip Type</h3>
                    
                    <div className="flex flex-col p-4 border border-gray-100 bg-gray-50 rounded-md">
                      <h3 className="text-lg font-medium mb-4">When will the course content be released?</h3>
                      
                      <div className="space-y-4">
                        <div className="flex items-center space-x-2">
                          <input 
                            type="radio" 
                            id="enrollment-date" 
                            name="release-type" 
                            className="h-4 w-4" 
                            checked={dripSettings.releaseType === 'enrollment'}
                            onChange={() => setDripSettings({...dripSettings, releaseType: 'enrollment'})}
                          />
                          <label htmlFor="enrollment-date">Learner Enrollment Date</label>
                        </div>
                        
                        <div className="flex items-center space-x-2">
                          <input 
                            type="radio" 
                            id="batch-start" 
                            name="release-type" 
                            className="h-4 w-4"
                            checked={dripSettings.releaseType === 'batch_start'}
                            onChange={() => setDripSettings({...dripSettings, releaseType: 'batch_start'})}
                          />
                          <label htmlFor="batch-start">Batch start date</label>
                        </div>
                        
                        <div className="flex items-center space-x-2">
                          <input 
                            type="radio" 
                            id="specific-date" 
                            name="release-type" 
                            className="h-4 w-4"
                            checked={dripSettings.releaseType === 'specific_date'}
                            onChange={() => setDripSettings({...dripSettings, releaseType: 'specific_date'})}
                          />
                          <label htmlFor="specific-date">Specific Date</label>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 flex justify-end">
                    <Button>Save Changes</Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </AdminLayout>
  );
};

export default CourseDetail;
