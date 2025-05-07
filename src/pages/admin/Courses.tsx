
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import AdminLayout from "@/components/admin/AdminLayout";
import ContentEditor from "@/components/admin/ContentEditor";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { 
  BookOpen, 
  Search, 
  Plus, 
  Eye, 
  Pencil, 
  Trash2, 
  Video,
  Users,
  Calendar,
  X,
  ChevronDown
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from "@/components/ui/popover";

interface Course {
  id: string;
  title: string;
  description: string;
  type: string;
  status: string;
  topics: CourseTopic[];
  trainers: string[];
  enrollments: number;
  batches: number;
  last_updated: string;
  image_url?: string;
  created_at: string;
}

interface CourseTopic {
  title: string;
  subtopics: CourseSubtopic[];
}

interface CourseSubtopic {
  title: string;
  content: string;
}

interface Trainer {
  id: string;
  first_name: string;
  last_name: string;
  specialization?: string;
  image?: string;
  email: string;
}

const Courses = () => {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const [tabView, setTabView] = useState("all");
  const [openModal, setOpenModal] = useState<"create" | "delete" | "view" | "edit" | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [selectedTrainers, setSelectedTrainers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState<Course[]>([]);
  const [trainers, setTrainers] = useState<Trainer[]>([]);

  const [newCourse, setNewCourse] = useState({
    title: "",
    description: "",
    type: "live",
    status: "draft",
    topics: [{
      title: "",
      subtopics: [{ title: "", content: "" }]
    }],
    trainers: [] as string[]
  });

  const [editCourse, setEditCourse] = useState({
    title: "",
    description: "",
    type: "live",
    status: "draft",
    topics: [{
      title: "",
      subtopics: [{ title: "", content: "" }]
    }],
    trainers: [] as string[],
    price: 0
  });

  // Fetch courses and trainers on component mount
  useEffect(() => {
    fetchCourses();
    fetchTrainers();
  }, []);

  // Helper functions
  const getSelectedCourse = () => {
    return courses.find(course => course.id === selectedCourseId);
  };

  const handleTrainerToggle = (trainerId: string, isEdit = false) => {
    if (isEdit) {
      setEditCourse(prev => ({
        ...prev,
        trainers: prev.trainers.includes(trainerId) 
          ? prev.trainers.filter(id => id !== trainerId) 
          : [...prev.trainers, trainerId]
      }));
    } else {
      setSelectedTrainers(prev => {
        if (prev.includes(trainerId)) {
          return prev.filter(id => id !== trainerId);
        } else {
          return [...prev, trainerId];
        }
      });
      
      setNewCourse(prev => ({
        ...prev,
        trainers: selectedTrainers.includes(trainerId) 
          ? prev.trainers.filter(id => id !== trainerId) 
          : [...prev.trainers, trainerId]
      }));
    }
  };

  // Fetch courses from the database
  const fetchCourses = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('courses')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        toast.error("Error loading courses");
        console.error(error);
        return;
      }

      const formattedCourses = data.map(course => {
        // Create custom properties that don't exist in the database
        const courseType = course.duration_hours > 0 ? "video" : "live"; // Determine type based on duration
        const courseStatus = course.is_published ? "active" : "draft";
        
        // Default curriculum if none exists
        const defaultCurriculum = [{
          title: "Sample Topic",
          subtopics: [{ title: "Sample Subtopic", content: "Sample content" }]
        }];
        
        return {
          id: course.id,
          title: course.title,
          description: course.description,
          type: courseType, // Derived property
          status: courseStatus, // Derived property
          topics: defaultCurriculum, // Using default curriculum
          trainers: [], // Will be populated later if needed
          enrollments: 0, // Will be updated with actual data
          batches: 0, // Will be updated with actual data
          last_updated: course.updated_at,
          image_url: course.image_url,
          created_at: course.created_at
        };
      });

      setCourses(formattedCourses);
      
      // Now get enrollment and batch counts
      for (const course of formattedCourses) {
        // Get batch count
        const { data: batchData, error: batchError } = await supabase
          .from('batches')
          .select('id')
          .eq('course_id', course.id);
          
        if (!batchError && batchData) {
          const batchCount = batchData.length;
          
          // Get enrollment count for all batches of this course
          if (batchCount > 0) {
            const batchIds = batchData.map(batch => batch.id);
            const { data: enrollmentData, error: enrollmentError } = await supabase
              .from('enrollments')
              .select('id')
              .in('batch_id', batchIds);
              
            if (!enrollmentError && enrollmentData) {
              course.enrollments = enrollmentData.length;
            }
          }
          
          course.batches = batchCount;
        }
      }
      
      // Update the state again with the enriched data
      setCourses([...formattedCourses]);
      
    } catch (error) {
      toast.error("Error loading courses");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  // Fetch trainers from the database
  const fetchTrainers = async () => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('role', 'trainer');

      if (error) {
        toast.error("Error loading trainers");
        console.error(error);
        return;
      }

      const formattedTrainers = data.map(trainer => ({
        id: trainer.id,
        first_name: trainer.first_name,
        last_name: trainer.last_name,
        specialization: "Trainer", // Default value since it doesn't exist in the database
        email: trainer.email,
        image: `https://i.pravatar.cc/150?u=${trainer.id}` // Using a placeholder avatar
      }));

      setTrainers(formattedTrainers);
    } catch (error) {
      toast.error("Error loading trainers");
      console.error(error);
    }
  };

  // Course operations
  const handleCreateCourse = async () => {
    // Perform validation
    if (!newCourse.title.trim()) {
      toast.error("Course title is required");
      return;
    }

    try {
      setLoading(true);
      
      // Save course to database with only the fields that exist in the schema
      const { data, error } = await supabase
        .from('courses')
        .insert([{
          title: newCourse.title,
          description: newCourse.description,
          is_published: newCourse.status === 'active',
          duration_hours: newCourse.type === 'video' ? 1 : 0, // Set a default duration based on type
        }])
        .select();

      if (error) {
        toast.error("Error creating course");
        console.error(error);
        return;
      }

      toast.success("Course created successfully!");
      setOpenModal(null);
      
      // Reset form
      setNewCourse({
        title: "",
        description: "",
        type: "live",
        status: "draft",
        topics: [{
          title: "",
          subtopics: [{ title: "", content: "" }]
        }],
        trainers: []
      });
      
      setSelectedTrainers([]);
      
      // Refresh course list
      fetchCourses();
      
    } catch (error) {
      toast.error("Error creating course");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCourse = async () => {
    if (!selectedCourseId) return;
    
    try {
      setLoading(true);
      
      // Delete course from database
      const { error } = await supabase
        .from('courses')
        .delete()
        .eq('id', selectedCourseId);

      if (error) {
        toast.error("Error deleting course");
        console.error(error);
        return;
      }

      toast.success("Course deleted successfully!");
      setOpenModal(null);
      setSelectedCourseId(null);
      
      // Refresh course list
      fetchCourses();
      
    } catch (error) {
      toast.error("Error deleting course");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleViewCourse = (courseId: string) => {
    setSelectedCourseId(courseId);
    setOpenModal("view");
  };

  const handleEditCourse = (courseId: string) => {
    const course = courses.find(course => course.id === courseId);
    if (course) {
      setSelectedCourseId(courseId);
      setEditCourse({
        title: course.title,
        description: course.description,
        type: course.type,
        status: course.status,
        topics: course.topics || [{
          title: "",
          subtopics: [{ title: "", content: "" }]
        }],
        trainers: course.trainers || [],
        price: 0 // Default price, will be updated if available
      });
      setOpenModal("edit");
    }
  };

  const handleUpdateCourse = async () => {
    if (!selectedCourseId || !editCourse.title.trim()) {
      toast.error("Course title is required");
      return;
    }

    try {
      setLoading(true);
      
      // Update course in database
      const { error } = await supabase
        .from('courses')
        .update({
          title: editCourse.title,
          description: editCourse.description,
          is_published: editCourse.status === 'active',
          duration_hours: editCourse.type === 'video' ? 1 : 0,
        })
        .eq('id', selectedCourseId);

      if (error) {
        toast.error("Error updating course");
        console.error(error);
        return;
      }

      // Check if we need to update or create a pricing plan
      const { data: existingPricingPlans, error: pricingError } = await supabase
        .from('pricing_plans')
        .select('*')
        .eq('course_id', selectedCourseId);
        
      if (pricingError) {
        console.error("Error checking pricing plans:", pricingError);
      } else {
        // If price is set, update or create pricing plan
        if (editCourse.price > 0) {
          if (existingPricingPlans && existingPricingPlans.length > 0) {
            // Update existing pricing plan
            const { error: updatePriceError } = await supabase
              .from('pricing_plans')
              .update({
                price: editCourse.price,
                updated_at: new Date().toISOString()
              })
              .eq('id', existingPricingPlans[0].id);
              
            if (updatePriceError) {
              console.error("Error updating pricing:", updatePriceError);
            }
          } else {
            // Create new pricing plan
            const { error: newPriceError } = await supabase
              .from('pricing_plans')
              .insert([{
                course_id: selectedCourseId,
                price: editCourse.price,
                name: 'Standard',
                currency: 'INR',
                is_active: true
              }]);
              
            if (newPriceError) {
              console.error("Error creating pricing:", newPriceError);
            }
          }
        }
      }

      toast.success("Course updated successfully!");
      setOpenModal(null);
      
      // Reset form
      setEditCourse({
        title: "",
        description: "",
        type: "live",
        status: "draft",
        topics: [{
          title: "",
          subtopics: [{ title: "", content: "" }]
        }],
        trainers: [],
        price: 0
      });
      
      // Refresh course list
      fetchCourses();
      
    } catch (error) {
      toast.error("Error updating course");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  // Get course price for editing
  const fetchCoursePrice = async (courseId: string) => {
    try {
      const { data, error } = await supabase
        .from('pricing_plans')
        .select('price')
        .eq('course_id', courseId)
        .eq('is_active', true)
        .maybeSingle();

      if (error) {
        console.error("Error fetching course price:", error);
        return 0;
      }

      return data?.price || 0;
    } catch (error) {
      console.error("Error fetching course price:", error);
      return 0;
    }
  };

  const initializeEditCourse = async (courseId: string) => {
    try {
      const course = courses.find(c => c.id === courseId);
      if (!course) return;

      const price = await fetchCoursePrice(courseId);
      
      setEditCourse({
        title: course.title,
        description: course.description,
        type: course.type,
        status: course.status,
        topics: course.topics || [{
          title: "",
          subtopics: [{ title: "", content: "" }]
        }],
        trainers: course.trainers || [],
        price
      });
    } catch (error) {
      console.error("Error initializing edit course:", error);
    }
  };

  // Filter courses based on search term and tab selection
  const filteredCourses = courses.filter(course => 
    (course.title.toLowerCase().includes(searchTerm.toLowerCase()) || searchTerm === "") &&
    (tabView === "all" || 
      (tabView === "live" && course.type === "live") ||
      (tabView === "video" && course.type === "video") ||
      (tabView === "draft" && course.status === "draft"))
  );

  // Format date
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    }).format(date);
  };

  // Add new topic to course curriculum
  const addTopic = (isEdit = false) => {
    if (isEdit) {
      setEditCourse({
        ...editCourse,
        topics: [
          ...editCourse.topics,
          { title: "", subtopics: [{ title: "", content: "" }] }
        ]
      });
    } else {
      setNewCourse({
        ...newCourse,
        topics: [
          ...newCourse.topics,
          { title: "", subtopics: [{ title: "", content: "" }] }
        ]
      });
    }
  };

  // Add new subtopic to a topic
  const addSubtopic = (topicIndex: number, isEdit = false) => {
    if (isEdit) {
      const updatedTopics = [...editCourse.topics];
      updatedTopics[topicIndex].subtopics.push({ title: "", content: "" });
      setEditCourse({
        ...editCourse,
        topics: updatedTopics
      });
    } else {
      const updatedTopics = [...newCourse.topics];
      updatedTopics[topicIndex].subtopics.push({ title: "", content: "" });
      setNewCourse({
        ...newCourse,
        topics: updatedTopics
      });
    }
  };

  // Update topic title
  const updateTopicTitle = (topicIndex: number, title: string, isEdit = false) => {
    if (isEdit) {
      const updatedTopics = [...editCourse.topics];
      updatedTopics[topicIndex].title = title;
      setEditCourse({
        ...editCourse,
        topics: updatedTopics
      });
    } else {
      const updatedTopics = [...newCourse.topics];
      updatedTopics[topicIndex].title = title;
      setNewCourse({
        ...newCourse,
        topics: updatedTopics
      });
    }
  };

  // Update subtopic
  const updateSubtopic = (topicIndex: number, subtopicIndex: number, field: 'title' | 'content', value: string, isEdit = false) => {
    if (isEdit) {
      const updatedTopics = [...editCourse.topics];
      updatedTopics[topicIndex].subtopics[subtopicIndex][field] = value;
      setEditCourse({
        ...editCourse,
        topics: updatedTopics
      });
    } else {
      const updatedTopics = [...newCourse.topics];
      updatedTopics[topicIndex].subtopics[subtopicIndex][field] = value;
      setNewCourse({
        ...newCourse,
        topics: updatedTopics
      });
    }
  };

  // Remove topic
  const removeTopic = (topicIndex: number, isEdit = false) => {
    if (isEdit) {
      const updatedTopics = editCourse.topics.filter((_, index) => index !== topicIndex);
      setEditCourse({
        ...editCourse,
        topics: updatedTopics
      });
    } else {
      const updatedTopics = newCourse.topics.filter((_, index) => index !== topicIndex);
      setNewCourse({
        ...newCourse,
        topics: updatedTopics
      });
    }
  };

  // Remove subtopic
  const removeSubtopic = (topicIndex: number, subtopicIndex: number, isEdit = false) => {
    if (isEdit) {
      const updatedTopics = [...editCourse.topics];
      updatedTopics[topicIndex].subtopics = updatedTopics[topicIndex].subtopics.filter((_, index) => index !== subtopicIndex);
      setEditCourse({
        ...editCourse,
        topics: updatedTopics
      });
    } else {
      const updatedTopics = [...newCourse.topics];
      updatedTopics[topicIndex].subtopics = updatedTopics[topicIndex].subtopics.filter((_, index) => index !== subtopicIndex);
      setNewCourse({
        ...newCourse,
        topics: updatedTopics
      });
    }
  };

  return (
    <AdminLayout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Courses</h1>
          <p className="text-sm text-gray-500">
            Create and manage your online courses
          </p>
        </div>
        <Button className="flex items-center gap-2" onClick={() => setOpenModal("create")}>
          <Plus className="h-4 w-4" />
          <span>Create Course</span>
        </Button>
      </div>

      <Card className="mb-8">
        <CardHeader>
          <CardTitle className="text-xl">Course Management</CardTitle>
          <CardDescription>
            View, edit, and organize all your courses
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col md:flex-row justify-between mb-6 gap-4">
            <div className="relative w-full md:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <Input 
                placeholder="Search courses..." 
                className="pl-9" 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <Tabs defaultValue="all" className="w-full md:w-auto" onValueChange={setTabView}>
              <TabsList>
                <TabsTrigger value="all">All Courses</TabsTrigger>
                <TabsTrigger value="live">Live Courses</TabsTrigger>
                <TabsTrigger value="video">Video Courses</TabsTrigger>
                <TabsTrigger value="draft">Drafts</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Course Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Enrollments</TableHead>
                <TableHead>Batches</TableHead>
                <TableHead>Last Updated</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8">
                    Loading courses...
                  </TableCell>
                </TableRow>
              ) : filteredCourses.length > 0 ? (
                filteredCourses.map((course) => (
                  <TableRow key={course.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-gray-500" />
                        {course.title}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={course.type === "live" ? "default" : "secondary"} className="flex w-fit items-center gap-1">
                        {course.type === "live" ? (
                          <>
                            <Calendar className="h-3 w-3" />
                            Live
                          </>
                        ) : (
                          <>
                            <Video className="h-3 w-3" />
                            Video
                          </>
                        )}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={course.status === "active" ? "outline" : "secondary"}>
                        {course.status === "active" ? "Published" : "Draft"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Users className="h-3 w-3 text-gray-500" />
                        {course.enrollments}
                      </div>
                    </TableCell>
                    <TableCell>{course.batches}</TableCell>
                    <TableCell>{formatDate(course.last_updated)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end space-x-2">
                        <Button 
                          variant="ghost" 
                          size="sm"
                          onClick={() => handleViewCourse(course.id)}
                        >
                          <Eye className="h-4 w-4" />
                          <span className="sr-only">View</span>
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="sm"
                          onClick={() => {
                            setSelectedCourseId(course.id);
                            initializeEditCourse(course.id);
                            setOpenModal("edit");
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                          <span className="sr-only">Edit</span>
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="sm"
                          className="text-red-500 hover:text-red-600 hover:bg-red-50"
                          onClick={() => {
                            setSelectedCourseId(course.id);
                            setOpenModal("delete");
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                          <span className="sr-only">Delete</span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-gray-500">
                    No courses found. 
                    {searchTerm && (
                      <span> Try adjusting your search.</span>
                    )}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create Course Dialog */}
      <Dialog open={openModal === "create"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create New Course</DialogTitle>
            <DialogDescription>
              Fill out the form below to create a new course.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            <div className="space-y-2">
              <Label htmlFor="title">Course Title</Label>
              <Input 
                id="title" 
                value={newCourse.title}
                onChange={(e) => setNewCourse({...newCourse, title: e.target.value})}
                placeholder="e.g., Prenatal Yoga for Beginners"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="description">Course Description</Label>
              <Textarea 
                id="description"
                value={newCourse.description}
                onChange={(e) => setNewCourse({...newCourse, description: e.target.value})}
                placeholder="Describe what your course covers..."
              />
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="type">Course Type</Label>
                <Select 
                  onValueChange={(value) => setNewCourse({...newCourse, type: value})}
                  defaultValue={newCourse.type}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select course type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="live">Live Course</SelectItem>
                    <SelectItem value="video">Video Course</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="status">Initial Status</Label>
                <Select 
                  onValueChange={(value) => setNewCourse({...newCourse, status: value})}
                  defaultValue={newCourse.status}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="active">Published</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            
            <div className="space-y-2">
              <Label>Assign Trainers</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-between">
                    {selectedTrainers.length > 0 ? `${selectedTrainers.length} trainer(s) selected` : "Select trainers"}
                    <ChevronDown className="h-4 w-4 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[300px] p-0" align="start">
                  <div className="p-2 space-y-2 max-h-[300px] overflow-y-auto">
                    {trainers.length > 0 ? (
                      trainers.map(trainer => (
                        <div key={trainer.id} className="flex items-center space-x-2">
                          <Checkbox 
                            id={`trainer-${trainer.id}`}
                            checked={selectedTrainers.includes(trainer.id)}
                            onCheckedChange={() => handleTrainerToggle(trainer.id)}
                          />
                          <Label htmlFor={`trainer-${trainer.id}`} className="flex items-center space-x-2 cursor-pointer">
                            <div className="w-8 h-8 rounded-full overflow-hidden">
                              <img src={trainer.image} alt={`${trainer.first_name} ${trainer.last_name}`} className="w-full h-full object-cover" />
                            </div>
                            <div>
                              <p className="text-sm font-medium">{trainer.first_name} {trainer.last_name}</p>
                              <p className="text-xs text-gray-500">{trainer.specialization}</p>
                            </div>
                          </Label>
                        </div>
                      ))
                    ) : (
                      <div className="p-4 text-center text-gray-500">
                        No trainers available. Please add trainers first.
                      </div>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Curriculum</Label>
                <Button size="sm" variant="outline" onClick={() => addTopic()}>
                  <Plus className="h-4 w-4 mr-1" />
                  Add Topic
                </Button>
              </div>
              
              <div className="space-y-4 border rounded-lg p-4">
                {newCourse.topics.map((topic, topicIndex) => (
                  <div key={topicIndex} className="space-y-3 bg-gray-50 p-3 rounded-md">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <Input 
                          placeholder="Topic Title"
                          value={topic.title}
                          onChange={(e) => updateTopicTitle(topicIndex, e.target.value)}
                        />
                      </div>
                      <Button 
                        size="sm" 
                        variant="ghost"
                        onClick={() => removeTopic(topicIndex)}
                        className="text-red-500 hover:text-red-700"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                    
                    {/* Subtopics */}
                    <div className="pl-4 space-y-2">
                      {topic.subtopics.map((subtopic, subtopicIndex) => (
                        <div key={subtopicIndex} className="flex items-start space-x-2">
                          <div className="flex-1 space-y-1">
                            <Input 
                              placeholder="Subtopic Title"
                              value={subtopic.title}
                              onChange={(e) => updateSubtopic(topicIndex, subtopicIndex, 'title', e.target.value)}
                            />
                            <ContentEditor
                              initialValue={subtopic.content}
                              onChange={(content) => updateSubtopic(topicIndex, subtopicIndex, 'content', content)}
                              className="mt-2"
                            />
                          </div>
                          <Button 
                            size="sm" 
                            variant="ghost"
                            onClick={() => removeSubtopic(topicIndex, subtopicIndex)}
                            className="text-red-500 hover:text-red-700 mt-1"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                      
                      <Button 
                        size="sm" 
                        variant="outline" 
                        className="w-full"
                        onClick={() => addSubtopic(topicIndex)}
                      >
                        <Plus className="h-3 w-3 mr-1" />
                        Add Subtopic
                      </Button>
                    </div>
                  </div>
                ))}
                
                {newCourse.topics.length === 0 && (
                  <div className="text-center p-4 text-gray-500">
                    Add topics to your course curriculum
                  </div>
                )}
              </div>
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenModal(null)}>Cancel</Button>
            <Button onClick={handleCreateCourse} disabled={loading}>
              {loading ? "Creating..." : "Create Course"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Course Dialog */}
      <Dialog open={openModal === "edit"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Course</DialogTitle>
            <DialogDescription>
              Update course details.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            <div className="space-y-2">
              <Label htmlFor="edit-title">Course Title</Label>
              <Input 
                id="edit-title" 
                value={editCourse.title}
                onChange={(e) => setEditCourse({...editCourse, title: e.target.value})}
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="edit-description">Course Description</Label>
              <Textarea 
                id="edit-description"
                value={editCourse.description}
                onChange={(e) => setEditCourse({...editCourse, description: e.target.value})}
              />
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-type">Course Type</Label>
                <Select 
                  onValueChange={(value) => setEditCourse({...editCourse, type: value})}
                  value={editCourse.type}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select course type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="live">Live Course</SelectItem>
                    <SelectItem value="video">Video Course</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="edit-status">Status</Label>
                <Select 
                  onValueChange={(value) => setEditCourse({...editCourse, status: value})}
                  value={editCourse.status}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="active">Published</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-price">Price (₹)</Label>
                <Input 
                  id="edit-price" 
                  type="number"
                  value={editCourse.price}
                  onChange={(e) => setEditCourse({...editCourse, price: parseFloat(e.target.value) || 0})}
                  placeholder="0.00"
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label>Assign Trainers</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-between">
                    {editCourse.trainers.length > 0 ? `${editCourse.trainers.length} trainer(s) selected` : "Select trainers"}
                    <ChevronDown className="h-4 w-4 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[300px] p-0" align="start">
                  <div className="p-2 space-y-2 max-h-[300px] overflow-y-auto">
                    {trainers.length > 0 ? (
                      trainers.map(trainer => (
                        <div key={trainer.id} className="flex items-center space-x-2">
                          <Checkbox 
                            id={`edit-trainer-${trainer.id}`}
                            checked={editCourse.trainers.includes(trainer.id)}
                            onCheckedChange={() => handleTrainerToggle(trainer.id, true)}
                          />
                          <Label htmlFor={`edit-trainer-${trainer.id}`} className="flex items-center space-x-2 cursor-pointer">
                            <div className="w-8 h-8 rounded-full overflow-hidden">
                              <img src={trainer.image} alt={`${trainer.first_name} ${trainer.last_name}`} className="w-full h-full object-cover" />
                            </div>
                            <div>
                              <p className="text-sm font-medium">{trainer.first_name} {trainer.last_name}</p>
                              <p className="text-xs text-gray-500">{trainer.specialization}</p>
                            </div>
                          </Label>
                        </div>
                      ))
                    ) : (
                      <div className="p-4 text-center text-gray-500">
                        No trainers available.
                      </div>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Curriculum</Label>
                <Button size="sm" variant="outline" onClick={() => addTopic(true)}>
                  <Plus className="h-4 w-4 mr-1" />
                  Add Topic
                </Button>
              </div>
              
              <div className="space-y-4 border rounded-lg p-4">
                {editCourse.topics.map((topic, topicIndex) => (
                  <div key={topicIndex} className="space-y-3 bg-gray-50 p-3 rounded-md">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <Input 
                          placeholder="Topic Title"
                          value={topic.title}
                          onChange={(e) => updateTopicTitle(topicIndex, e.target.value, true)}
                        />
                      </div>
                      <Button 
                        size="sm" 
                        variant="ghost"
                        onClick={() => removeTopic(topicIndex, true)}
                        className="text-red-500 hover:text-red-700"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                    
                    {/* Subtopics */}
                    <div className="pl-4 space-y-2">
                      {topic.subtopics.map((subtopic, subtopicIndex) => (
                        <div key={subtopicIndex} className="flex items-start space-x-2">
                          <div className="flex-1 space-y-1">
                            <Input 
                              placeholder="Subtopic Title"
                              value={subtopic.title}
                              onChange={(e) => updateSubtopic(topicIndex, subtopicIndex, 'title', e.target.value, true)}
                            />
                            <ContentEditor
                              initialValue={subtopic.content}
                              onChange={(content) => updateSubtopic(topicIndex, subtopicIndex, 'content', content, true)}
                              className="mt-2"
                            />
                          </div>
                          <Button 
                            size="sm" 
                            variant="ghost"
                            onClick={() => removeSubtopic(topicIndex, subtopicIndex, true)}
                            className="text-red-500 hover:text-red-700 mt-1"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                      
                      <Button 
                        size="sm" 
                        variant="outline" 
                        className="w-full"
                        onClick={() => addSubtopic(topicIndex, true)}
                      >
                        <Plus className="h-3 w-3 mr-1" />
                        Add Subtopic
                      </Button>
                    </div>
                  </div>
                ))}
                
                {editCourse.topics.length === 0 && (
                  <div className="text-center p-4 text-gray-500">
                    Add topics to your course curriculum
                  </div>
                )}
              </div>
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenModal(null)}>Cancel</Button>
            <Button onClick={handleUpdateCourse} disabled={loading}>
              {loading ? "Updating..." : "Update Course"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Course Confirmation Dialog */}
      <Dialog open={openModal === "delete"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Course</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this course? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenModal(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDeleteCourse} disabled={loading}>
              {loading ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Course Dialog */}
      <Dialog open={openModal === "view"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{getSelectedCourse()?.title}</DialogTitle>
            <DialogDescription>
              Course Details
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <h3 className="text-sm font-medium text-gray-500">Course Type</h3>
                <p className="mt-1">
                  <Badge variant={getSelectedCourse()?.type === "live" ? "default" : "secondary"} className="flex w-fit items-center gap-1">
                    {getSelectedCourse()?.type === "live" ? (
                      <>
                        <Calendar className="h-3 w-3" />
                        Live
                      </>
                    ) : (
                      <>
                        <Video className="h-3 w-3" />
                        Video
                      </>
                    )}
                  </Badge>
                </p>
              </div>
              <div>
                <h3 className="text-sm font-medium text-gray-500">Status</h3>
                <p className="mt-1">
                  <Badge variant={getSelectedCourse()?.status === "active" ? "outline" : "secondary"}>
                    {getSelectedCourse()?.status === "active" ? "Published" : "Draft"}
                  </Badge>
                </p>
              </div>
              <div>
                <h3 className="text-sm font-medium text-gray-500">Enrollments</h3>
                <p className="mt-1">{getSelectedCourse()?.enrollments || 0}</p>
              </div>
              <div>
                <h3 className="text-sm font-medium text-gray-500">Batches</h3>
                <p className="mt-1">{getSelectedCourse()?.batches || 0}</p>
              </div>
              <div>
                <h3 className="text-sm font-medium text-gray-500">Last Updated</h3>
                <p className="mt-1">{getSelectedCourse()?.last_updated ? formatDate(getSelectedCourse()?.last_updated || "") : "-"}</p>
              </div>
              <div>
                <h3 className="text-sm font-medium text-gray-500">Price</h3>
                <p className="mt-1">₹9,999</p>
              </div>
            </div>

            <div className="mt-6">
              <h3 className="text-sm font-medium text-gray-500">Assigned Trainers</h3>
              <div className="mt-3 flex flex-wrap gap-3">
                {getSelectedCourse()?.trainers && getSelectedCourse()?.trainers.length > 0 ? (
                  trainers
                    .filter(trainer => getSelectedCourse()?.trainers.includes(trainer.id))
                    .map(trainer => (
                      <div key={trainer.id} className="flex items-center space-x-2 bg-gray-50 p-2 rounded-lg">
                        <div className="w-8 h-8 rounded-full overflow-hidden">
                          <img src={trainer.image} alt={`${trainer.first_name} ${trainer.last_name}`} className="w-full h-full object-cover" />
                        </div>
                        <div>
                          <p className="text-sm font-medium">{trainer.first_name} {trainer.last_name}</p>
                          <p className="text-xs text-gray-500">{trainer.specialization}</p>
                        </div>
                      </div>
                    ))
                ) : (
                  <p className="text-sm text-gray-500">No trainers assigned</p>
                )}
              </div>
            </div>

            <div className="mt-6">
              <h3 className="font-medium">Curriculum</h3>
              <div className="mt-3 space-y-4">
                {getSelectedCourse()?.topics && getSelectedCourse().topics.length > 0 ? (
                  getSelectedCourse().topics.map((topic, index) => (
                    <div key={index} className="border rounded p-3">
                      <h4 className="font-medium">{topic.title || "Untitled Topic"}</h4>
                      <ul className="mt-2 space-y-1">
                        {topic.subtopics.map((subtopic, i) => (
                          <li key={i} className="text-sm text-gray-600 pl-4">• {subtopic.title || "Untitled Subtopic"}</li>
                        ))}
                      </ul>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-gray-500">No curriculum defined</p>
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenModal(null)}>Close</Button>
            <Button onClick={() => {
              setOpenModal(null);
              handleEditCourse(selectedCourseId!);
            }}>Edit Course</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </AdminLayout>
  );
};

export default Courses;
