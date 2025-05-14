
import { ChevronLeft, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

interface CurriculumHeaderProps {
  curriculumName: string;
  onNavigateBack: () => void;
  onAddSection: () => void;
}

export const CurriculumHeader = ({
  curriculumName,
  onNavigateBack,
  onAddSection,
}: CurriculumHeaderProps) => {
  return (
    <div className="border-b pb-4">
      <div className="flex items-center mb-6">
        <Button variant="ghost" size="sm" onClick={onNavigateBack} className="mr-2">
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-xl font-semibold">Create and Edit Your Curriculum</h1>
          <p className="text-sm text-gray-500">{curriculumName}</p>
        </div>
      </div>
      
      <div className="flex justify-end">
        <Button onClick={onAddSection} className="flex items-center">
          <Plus className="h-4 w-4 mr-2" />
          Add Section
        </Button>
      </div>
    </div>
  );
};
