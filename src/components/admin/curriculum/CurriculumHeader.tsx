
import { Button } from "@/components/ui/button";
import { ArrowLeft, Plus } from "lucide-react";

interface CurriculumHeaderProps {
  curriculumName: string;
  onNavigateBack: () => void;
  onAddSection: () => void;
}

export const CurriculumHeader = ({ 
  curriculumName, 
  onNavigateBack, 
  onAddSection 
}: CurriculumHeaderProps) => {
  return (
    <div className="mb-6">
      <button 
        onClick={onNavigateBack}
        className="flex items-center text-blue-600 mb-3 hover:underline"
      >
        <ArrowLeft className="h-4 w-4 mr-1" />
        Back to course
      </button>
      
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{curriculumName}</h1>
          <p className="text-sm text-gray-500">Manage sections and materials</p>
        </div>
        
        <div className="flex space-x-2">
          <Button variant="outline" disabled>
            Rearrange sections
          </Button>
          <Button onClick={onAddSection}>
            <Plus className="h-4 w-4 mr-2" />
            Add Section
          </Button>
        </div>
      </div>
    </div>
  );
};
