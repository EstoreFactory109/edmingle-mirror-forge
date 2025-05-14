
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronUp, Plus } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionMaterials } from "./SectionMaterials";

interface Section {
  id: string;
  name: string;
  description: string | null;
  is_prerequisite: boolean | null;
  section_order: number;
}

interface SectionsListProps {
  sections: Section[];
  isLoading: boolean;
  onAddMaterial: (sectionId: string) => void;
}

export const SectionsList = ({ sections, isLoading, onAddMaterial }: SectionsListProps) => {
  const [expandedSection, setExpandedSection] = useState<string | null>(null);

  const toggleSectionExpansion = (sectionId: string) => {
    setExpandedSection(expandedSection === sectionId ? null : sectionId);
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="border rounded-lg overflow-hidden">
            <div className="p-4">
              <Skeleton className="h-8 w-1/3 mb-2" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (sections.length === 0) {
    return (
      <div className="py-20 text-center">
        <div className="mx-auto w-64 h-64 mb-6">
          <img 
            src="/placeholder.svg" 
            alt="Start creating your curriculum" 
            className="w-full h-full object-contain opacity-50"
          />
        </div>
        <h2 className="text-xl font-semibold mb-2">Start by adding your first section</h2>
        <p className="text-gray-500 mb-6 max-w-lg mx-auto">
          Ready to create? Start shaping your curriculum.
          Add your first section to begin
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {sections.map((section, index) => (
        <div key={section.id} className="border rounded-lg overflow-hidden">
          <div 
            className="flex justify-between items-center bg-gray-50 p-4 cursor-pointer"
            onClick={() => toggleSectionExpansion(section.id)}
          >
            <div className="flex items-center">
              <span className="text-gray-500 mr-2">
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3 className="font-medium">{section.name}</h3>
            </div>
            <div className="flex items-center">
              <Button variant="ghost" size="sm">
                {expandedSection === section.id ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
          
          {expandedSection === section.id && (
            <div className="p-4 border-t">
              <div className="mb-4 pb-4 border-b">
                <h4 className="text-sm font-medium mb-1">Description</h4>
                <p className="text-sm text-gray-600">{section.description || "No description provided"}</p>
              </div>
              
              <div>
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-sm font-medium">Materials</h4>
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddMaterial(section.id);
                    }}
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    Add Material
                  </Button>
                </div>
                
                <SectionMaterials 
                  sectionId={section.id} 
                  onAddMaterial={() => onAddMaterial(section.id)} 
                />
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
