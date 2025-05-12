
import { Button } from "@/components/ui/button";
import { ChevronLeft, Copy } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface CourseDetailHeaderProps {
  courseTitle: string;
}

export const CourseDetailHeader = ({ courseTitle }: CourseDetailHeaderProps) => {
  const navigate = useNavigate();

  return (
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
        {courseTitle} 
        <Copy className="h-4 w-4 ml-2 cursor-pointer" onClick={() => {
          navigator.clipboard.writeText(courseTitle);
        }} />
      </div>
    </div>
  );
};
