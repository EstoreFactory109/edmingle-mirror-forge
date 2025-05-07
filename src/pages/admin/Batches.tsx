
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Calendar, 
  Search, 
  Plus, 
  Users, 
  Video, 
  ExternalLink, 
  Clock,
  Pencil, 
  Trash2
} from "lucide-react";
import { Badge } from "@/components/ui/badge";

// Sample batches data
const batches = [
  {
    id: 1,
    title: "Web Development Batch 1",
    courseName: "Complete Web Development Bootcamp",
    startDate: "2025-05-15T00:00:00Z",
    endDate: "2025-07-15T00:00:00Z",
    schedule: "Mon, Wed, Fri - 7:00 PM to 9:00 PM",
    enrolledStudents: 24,
    maxStudents: 30,
    hasZoom: true,
    zoomId: "meeting-id-123"
  },
  {
    id: 2,
    title: "UI/UX Design Batch 2",
    courseName: "UI/UX Design Masterclass",
    startDate: "2025-05-20T00:00:00Z",
    endDate: "2025-06-30T00:00:00Z",
    schedule: "Tue, Thu - 6:30 PM to 8:30 PM",
    enrolledStudents: 18,
    maxStudents: 25,
    hasZoom: true,
    zoomId: "meeting-id-456"
  },
  {
    id: 3,
    title: "Web Development Weekend Batch",
    courseName: "Complete Web Development Bootcamp",
    startDate: "2025-06-01T00:00:00Z",
    endDate: "2025-08-15T00:00:00Z",
    schedule: "Sat, Sun - 10:00 AM to 1:00 PM",
    enrolledStudents: 15,
    maxStudents: 30,
    hasZoom: true,
    zoomId: "meeting-id-789"
  },
  {
    id: 4,
    title: "Data Science Batch 1",
    courseName: "Data Science Fundamentals",
    startDate: "2025-06-10T00:00:00Z",
    endDate: "2025-08-10T00:00:00Z",
    schedule: "Mon, Wed, Fri - 8:00 PM to 10:00 PM",
    enrolledStudents: 12,
    maxStudents: 20,
    hasZoom: false,
    zoomId: null
  }
];

const Batches = () => {
  const [searchTerm, setSearchTerm] = useState("");

  // Filter batches based on search term
  const filteredBatches = batches.filter(batch => 
    batch.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    batch.courseName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    searchTerm === ""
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

  // Calculate status based on dates
  const getBatchStatus = (startDate: string, endDate: string) => {
    const now = new Date();
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    if (now < start) return "upcoming";
    if (now > end) return "completed";
    return "ongoing";
  };

  return (
    <AdminLayout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Batches</h1>
          <p className="text-sm text-gray-500">
            Create and manage course batches and schedules
          </p>
        </div>
        <Button className="flex items-center gap-2">
          <Plus className="h-4 w-4" />
          <span>Create Batch</span>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Batch Management</CardTitle>
          <CardDescription>
            View and manage your course batches and schedules
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative w-full md:w-72 mb-6">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <Input 
              placeholder="Search batches..." 
              className="pl-9" 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Batch</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Schedule</TableHead>
                <TableHead>Enrollments</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredBatches.length > 0 ? (
                filteredBatches.map((batch) => {
                  const status = getBatchStatus(batch.startDate, batch.endDate);
                  
                  return (
                    <TableRow key={batch.id}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-gray-500" />
                          {batch.title}
                        </div>
                      </TableCell>
                      <TableCell>{batch.courseName}</TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          <div className="text-xs text-gray-500">
                            Start: {formatDate(batch.startDate)}
                          </div>
                          <div className="text-xs text-gray-500">
                            End: {formatDate(batch.endDate)}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1 whitespace-nowrap">
                          <Clock className="h-3 w-3 text-gray-500" />
                          {batch.schedule}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Users className="h-3 w-3 text-gray-500" />
                          <span>
                            {batch.enrolledStudents}/{batch.maxStudents}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            status === "ongoing"
                              ? "default"
                              : status === "upcoming"
                              ? "secondary"
                              : "outline"
                          }
                        >
                          {status === "ongoing"
                            ? "Ongoing"
                            : status === "upcoming"
                            ? "Upcoming"
                            : "Completed"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end space-x-2">
                          {batch.hasZoom && (
                            <Button variant="ghost" size="sm" className="text-blue-500">
                              <ExternalLink className="h-4 w-4" />
                              <span className="sr-only">Join Zoom</span>
                            </Button>
                          )}
                          <Button variant="ghost" size="sm">
                            <Video className="h-4 w-4" />
                            <span className="sr-only">View Recordings</span>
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
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-gray-500">
                    No batches found. 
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

export default Batches;
