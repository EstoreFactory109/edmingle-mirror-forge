
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Search, ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface Batch {
  id: string;
  name: string;
  manager: string | null;
  status: string;
  start_date: string | null;
  enrollments: number;
}

interface BatchesTabProps {
  batches: Batch[];
  courseTitle: string;
  courseId: string;
}

export const BatchesTab = ({ batches, courseTitle, courseId }: BatchesTabProps) => {
  const [searchTerm, setSearchTerm] = useState("");
  
  const filteredBatches = batches.filter(batch => 
    batch.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "Not set";
    return new Date(dateString).toLocaleDateString();
  };

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center">
          <h2 className="text-sm">Active Batches <span className="ml-2 bg-gray-200 px-2 py-1 rounded">{batches.length}</span></h2>
          <ChevronDown className="h-4 w-4 ml-1" />
        </div>
        <div className="flex items-center gap-4">
          <div className="relative w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <Input 
              placeholder="Search by batch name..." 
              className="pl-9" 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <Button>+ Create Batch</Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Batch name</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Subject & Instructor</TableHead>
                <TableHead>Batch manager</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredBatches.length > 0 ? (
                filteredBatches.map((batch) => (
                  <TableRow key={batch.id}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span>{batch.name}</span>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="outline" className="text-xs">DEFAULT</Badge>
                          <Badge variant="secondary" className="text-xs">
                            {batch.enrollments} Learner{batch.enrollments !== 1 ? 's' : ''}
                          </Badge>
                          <Badge variant="secondary" className="text-xs bg-blue-50 text-blue-600">UPCOMING</Badge>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{courseTitle}</TableCell>
                    <TableCell>{formatDate(batch.start_date)} - Ongoing</TableCell>
                    <TableCell>{courseTitle} (Admin)</TableCell>
                    <TableCell>{batch.manager || "Not assigned"}</TableCell>
                    <TableCell className="text-right">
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
        </CardContent>
      </Card>
      
      <div className="flex items-center justify-between mt-4">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled>Previous</Button>
          <div className="flex">
            <Button variant="outline" size="sm" className="bg-blue-50 text-blue-600">1</Button>
          </div>
          <Button variant="outline" size="sm" disabled>Next</Button>
        </div>
        <div className="flex items-center">
          <select className="border rounded px-2 py-1 text-sm">
            <option>50 / page</option>
            <option>25 / page</option>
            <option>100 / page</option>
          </select>
        </div>
      </div>
    </>
  );
};
