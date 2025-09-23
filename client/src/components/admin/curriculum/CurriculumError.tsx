
import { Button } from "@/components/ui/button";

interface CurriculumErrorProps {
  errorMessage: string;
  onNavigateBack: () => void;
}

export const CurriculumError = ({ errorMessage, onNavigateBack }: CurriculumErrorProps) => {
  return (
    <div className="container mx-auto p-4 md:p-6">
      <div className="flex flex-col items-center justify-center h-64">
        <p className="text-lg text-red-500 mb-4">{errorMessage}</p>
        <Button onClick={onNavigateBack}>Go Back</Button>
      </div>
    </div>
  );
};
