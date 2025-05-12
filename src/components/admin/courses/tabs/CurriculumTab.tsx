
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface Curriculum {
  id: string;
  name: string;
  sections: number;
}

interface CurriculumTabProps {
  curriculum: Curriculum[];
}

export const CurriculumTab = ({ curriculum }: CurriculumTabProps) => {
  return (
    <>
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
    </>
  );
};
