
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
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

// Sample course data
const courses = [
  {
    id: 1,
    title: "Complete Web Development Bootcamp",
    type: "live",
    enrollments: 245,
    batches: 3,
    status: "active",
    lastUpdated: "2025-04-30T10:30:00Z"
  },
  {
    id: 2,
    title: "Advanced React & Redux",
    type: "video",
    enrollments: 189,
    batches: 0,
    status: "active",
    lastUpdated: "2025-04-28T14:45:00Z"
  },
  {
    id: 3,
    title: "UI/UX Design Masterclass",
    type: "live",
    enrollments: 120,
    batches: 2,
    status: "draft",
    lastUpdated: "2025-04-25T09:15:00Z"
  },
  {
    id: 4,
    title: "Data Science Fundamentals",
    type: "video",
    enrollments: 78,
    batches: 0,
    status: "active",
    lastUpdated: "2025-04-20T16:30:00Z"
  }
];

// Sample trainers data
const trainers = [
  { id: 1, name: "Dr. Sarah Johnson", specialization: "Prenatal Care", image: "https://i.pravatar.cc/150?img=1" },
  { id: 2, name: "Dr. Michael Chen", specialization: "Obstetrics", image: "https://i.pravatar.cc/150?img=2" },
  { id: 3, name: "Nurse Emily Wilson", specialization: "Midwifery", image: "https://i.pravatar.cc/150?img=3" },
  { id: 4, name: "Dr. Priya Patel", specialization: "Nutrition", image: "https://i.pravatar.cc/150?img=4" },
  { id: 5, name: "Thomas Williams", specialization: "Infant Care", image: "https://i.pravatar.cc/150?img=5" }
];

const Courses = () => {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const [tabView, setTabView] = useState("all");
  const [openModal, setOpenModal] = useState<"create" | "delete" | "view" | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [selectedTrainers, setSelectedTrainers] = useState<number[]>([]);

  const [newCourse, setNewCourse] = useState({
    title: "",
    description: "",
    type: "live",
    status: "draft",
    topics: [{
      title: "",
      subtopics: [{ title: "", content: "" }]
    }],
    trainers: [] as number[]
  });

  // Helper functions
  const getSelectedCourse = () => {
    return courses.find(course => course.id === selectedCourseId);
  };

  const handleTrainerToggle = (trainerId: number) => {
    setSelectedTrainers(prev => {
      if (prev.includes(trainerId)) {
        return prev.filter(id => id !== trainerId);
      } else {
        return [...prev, trainerId];
      }
    });
  };

  // Course operations
  const handleCreateCourse = () => {
    // Perform validation
    if (!newCourse.title.trim()) {
      toast.error("Course title is required");
      return;
    }

    // Save course logic would go here
    toast.success("Course created successfully!");
    setOpenModal(null);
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
  };

  const handleDeleteCourse = () => {
    // Delete course logic would go here
    toast.success("Course deleted successfully!");
    setOpenModal(null);
    setSelectedCourseId(null);
  };

  const handleViewCourse = (courseId: number) => {
    setSelectedCourseId(courseId);
    setOpenModal("view");
  };

  const handleEditCourse = (courseId: number) => {
    setSelectedCourseId(courseId);
    // Navigate to edit course page
    // navigate(`/admin/courses/edit/${courseId}`);
    toast.info("Edit course functionality coming soon!");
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
  const addTopic = () => {
    setNewCourse({
      ...newCourse,
      topics: [
        ...newCourse.topics,
        { title: "", subtopics: [{ title: "", content: "" }] }
      ]
    });
  };

  // Add new subtopic to a topic
  const addSubtopic = (topicIndex: number) => {
    const updatedTopics = [...newCourse.topics];
    updatedTopics[topicIndex].subtopics.push({ title: "", content: "" });
    setNewCourse({
      ...newCourse,
      topics: updatedTopics
    });
  };

  // Update topic title
  const updateTopicTitle = (topicIndex: number, title: string) => {
    const updatedTopics = [...newCourse.topics];
    updatedTopics[topicIndex].title = title;
    setNewCourse({
      ...newCourse,
      topics: updatedTopics
    });
  };

  // Update subtopic
  const updateSubtopic = (topicIndex: number, subtopicIndex: number, field: 'title' | 'content', value: string) => {
    const updatedTopics = [...newCourse.topics];
    updatedTopics[topicIndex].subtopics[subtopicIndex][field] = value;
    setNewCourse({
      ...newCourse,
      topics: updatedTopics
    });
  };

  // Remove topic
  const removeTopic = (topicIndex: number) => {
    const updatedTopics = newCourse.topics.filter((_, index) => index !== topicIndex);
    setNewCourse({
      ...newCourse,
      topics: updatedTopics
    });
  };

  // Remove subtopic
  const removeSubtopic = (topicIndex: number, subtopicIndex: number) => {
    const updatedTopics = [...newCourse.topics];
    updatedTopics[topicIndex].subtopics = updatedTopics[topicIndex].subtopics.filter((_, index) => index !== subtopicIndex);
    setNewCourse({
      ...newCourse,
      topics: updatedTopics
    });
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
              {filteredCourses.length > 0 ? (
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
                    <TableCell>{formatDate(course.lastUpdated)}</TableCell>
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
                          onClick={() => handleEditCourse(course.id)}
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
                    {trainers.map(trainer => (
                      <div key={trainer.id} className="flex items-center space-x-2">
                        <Checkbox 
                          id={`trainer-${trainer.id}`}
                          checked={selectedTrainers.includes(trainer.id)}
                          onCheckedChange={() => handleTrainerToggle(trainer.id)}
                        />
                        <Label htmlFor={`trainer-${trainer.id}`} className="flex items-center space-x-2 cursor-pointer">
                          <div className="w-8 h-8 rounded-full overflow-hidden">
                            <img src={trainer.image} alt={trainer.name} className="w-full h-full object-cover" />
                          </div>
                          <div>
                            <p className="text-sm font-medium">{trainer.name}</p>
                            <p className="text-xs text-gray-500">{trainer.specialization}</p>
                          </div>
                        </Label>
                      </div>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Curriculum</Label>
                <Button size="sm" variant="outline" onClick={addTopic}>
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
                            <Textarea 
                              placeholder="Content (visible to trainers only)"
                              value={subtopic.content}
                              onChange={(e) => updateSubtopic(topicIndex, subtopicIndex, 'content', e.target.value)}
                              rows={2}
                              className="text-sm"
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
            <Button onClick={handleCreateCourse}>Create Course</Button>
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
            <Button variant="destructive" onClick={handleDeleteCourse}>Delete</Button>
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
                <p className="mt-1">{getSelectedCourse()?.lastUpdated ? formatDate(getSelectedCourse()?.lastUpdated || "") : "-"}</p>
              </div>
            </div>

            <div className="mt-6">
              <h3 className="text-sm font-medium text-gray-500">Assigned Trainers</h3>
              <div className="mt-3 flex flex-wrap gap-3">
                {trainers.slice(0, 3).map(trainer => (
                  <div key={trainer.id} className="flex items-center space-x-2 bg-gray-50 p-2 rounded-lg">
                    <div className="w-8 h-8 rounded-full overflow-hidden">
                      <img src={trainer.image} alt={trainer.name} className="w-full h-full object-cover" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">{trainer.name}</p>
                      <p className="text-xs text-gray-500">{trainer.specialization}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6">
              <h3 className="font-medium">Curriculum</h3>
              <div className="mt-3 space-y-4">
                {[
                  { title: "Introduction to Pregnancy", subtopics: ["First Trimester Overview", "Common Symptoms"] },
                  { title: "Nutrition During Pregnancy", subtopics: ["Essential Nutrients", "Meal Planning", "Foods to Avoid"] },
                  { title: "Physical Health", subtopics: ["Safe Exercises", "Body Changes"] }
                ].map((topic, index) => (
                  <div key={index} className="border rounded p-3">
                    <h4 className="font-medium">{topic.title}</h4>
                    <ul className="mt-2 space-y-1">
                      {topic.subtopics.map((subtopic, i) => (
                        <li key={i} className="text-sm text-gray-600 pl-4">• {subtopic}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenModal(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </AdminLayout>
  );
};

export default Courses;
