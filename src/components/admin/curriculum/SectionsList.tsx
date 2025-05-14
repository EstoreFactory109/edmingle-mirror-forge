
import { useState } from "react";
import { 
  ChevronDown, 
  ChevronUp, 
  Plus, 
  MoreVertical
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { 
  Collapsible, 
  CollapsibleContent, 
  CollapsibleTrigger 
} from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import { CurriculumSection } from "@/types/curriculum";
import { SectionMaterials } from "./SectionMaterials";

interface SectionsListProps {
  sections: CurriculumSection[];
  isLoading: boolean;
  onAddMaterial: (sectionId: string) => void;
}

export const SectionsList = ({ sections, isLoading, onAddMaterial }: SectionsListProps) => {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  
  const toggleSection = (sectionId: string) => {
    setOpenSections(prev => ({
      ...prev,
      [sectionId]: !prev[sectionId]
    }));
  };
  
  if (isLoading) {
    return (
      <div className="space-y-4 mt-4">
        {[1, 2].map((i) => (
          <div key={i} className="border rounded-md p-4">
            <Skeleton className="h-8 w-3/4 mb-4" />
            <Skeleton className="h-4 w-1/2 mb-2" />
            <Skeleton className="h-24 w-full" />
          </div>
        ))}
      </div>
    );
  }
  
  if (sections.length === 0) {
    return (
      <div className="text-center py-12 border rounded-md mt-4 bg-gray-50">
        <p className="text-gray-500 mb-4">No sections added yet</p>
        <p className="text-sm text-gray-400 mb-4">Add a section to start building your curriculum</p>
      </div>
    );
  }
  
  return (
    <div className="mt-4 space-y-4">
      <div className="flex items-center py-2 px-1">
        <div className="text-sm font-medium">Sections</div>
        <div className="ml-2 bg-gray-100 text-xs px-2 py-1 rounded-full">
          {sections.length} {sections.length === 1 ? 'Section' : 'Sections'}
        </div>
        <div className="ml-2 bg-gray-100 text-xs px-2 py-1 rounded-full">
          0 materials
        </div>
      </div>
      
      {sections.map((section, index) => (
        <Collapsible 
          key={section.id} 
          open={openSections[section.id] !== false} 
          onOpenChange={() => toggleSection(section.id)}
          className="border rounded-md overflow-hidden bg-white"
        >
          <CollapsibleTrigger className="w-full">
            <div className="flex items-center justify-between p-4">
              <div className="flex items-center">
                {openSections[section.id] !== false ? (
                  <ChevronUp className="h-4 w-4 mr-2 text-gray-500" />
                ) : (
                  <ChevronDown className="h-4 w-4 mr-2 text-gray-500" />
                )}
                <div className="flex items-center">
                  <span className="text-gray-500 text-sm mr-2">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="font-medium">{section.name}</span>
                </div>
              </div>
              <div className="flex items-center">
                <span className="text-xs text-gray-500 mr-4">
                  0 material(s)
                </span>
                <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="px-4 pb-4">
              {section.description && (
                <p className="text-sm text-gray-600 mb-4">{section.description}</p>
              )}
              
              <SectionMaterials 
                sectionId={section.id}
                onAddMaterial={() => onAddMaterial(section.id)} 
              />
              
              <div className="mt-4 flex justify-end">
                <Button 
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddMaterial(section.id);
                  }}
                  variant="outline" 
                  className="flex items-center"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Material
                </Button>
              </div>
            </div>
          </CollapsibleContent>
        </Collapsible>
      ))}
    </div>
  );
};
