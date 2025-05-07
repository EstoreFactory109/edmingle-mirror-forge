
import { useState } from "react";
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  BookOpen, 
  Search, 
  Plus, 
  Eye, 
  Pencil, 
  Trash2, 
  Video,
  Users,
  Calendar 
} from "lucide-react";
import { Badge } from "@/components/ui/badge";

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

const Courses = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [tabView, setTabView] = useState("all");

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

  return (
    <AdminLayout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Courses</h1>
          <p className="text-sm text-gray-500">
            Create and manage your online courses
          </p>
        </div>
        <Button className="flex items-center gap-2">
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
                        <Button variant="ghost" size="sm">
                          <Eye className="h-4 w-4" />
                          <span className="sr-only">View</span>
                        </Button>
                        <Button variant="ghost" size="sm">
                          <Pencil className="h-4 w-4" />
                          <span className="sr-only">Edit</span>
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="sm"
                          className="text-red-500 hover:text-red-600 hover:bg-red-50"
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
    </AdminLayout>
  );
};

export default Courses;
