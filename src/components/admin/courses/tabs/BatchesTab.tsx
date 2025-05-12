
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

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
}

export const BatchesTab = ({ batches, courseTitle }: BatchesTabProps) => {
  return (
    <>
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
                <TableCell>{courseTitle}</TableCell>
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
    </>
  );
};
