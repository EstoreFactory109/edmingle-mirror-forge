
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface Batch {
  id: string;
  name: string;
}

interface Learner {
  id: string;
  name: string;
  contact: string;
  enrolled_on: string;
  attendance: number;
  progress: number;
}

interface LearnersTabProps {
  batches: Batch[];
  learners: Learner[];
}

export const LearnersTab = ({ batches, learners }: LearnersTabProps) => {
  return (
    <>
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
    </>
  );
};
