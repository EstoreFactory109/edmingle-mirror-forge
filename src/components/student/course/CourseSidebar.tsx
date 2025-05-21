
import React from 'react';
import { Progress } from '@/components/ui/progress';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown, BookOpen, AudioLines, Image, FileText } from 'lucide-react';
import { Section, Material } from '@/types/curriculum';

interface CourseSidebarProps {
  sections: Section[];
  expandedSections: Record<string, boolean>;
  activeMaterialId: string | null;
  onSectionToggle: (sectionId: string) => void;
  onMaterialSelect: (material: Material) => void;
  courseProgress: number;
}

const CourseSidebar = ({
  sections,
  expandedSections,
  activeMaterialId,
  onSectionToggle,
  onMaterialSelect,
  courseProgress
}: CourseSidebarProps) => {
  
  // Helper function to get material type icon
  const getMaterialIcon = (type: string) => {
    switch (type.toLowerCase()) {
      case 'youtube':
      case 'video':
        return <BookOpen className="h-4 w-4 mr-2 flex-shrink-0" />;
      case 'audio':
        return <AudioLines className="h-4 w-4 mr-2 flex-shrink-0" />;
      case 'image':
        return <Image className="h-4 w-4 mr-2 flex-shrink-0" />;
      case 'text':
        return <FileText className="h-4 w-4 mr-2 flex-shrink-0" />;
      default:
        return <BookOpen className="h-4 w-4 mr-2 flex-shrink-0" />;
    }
  };

  return (
    <div className="md:w-1/4">
      <div className="bg-white rounded-lg border shadow-sm">
        <div className="p-4 border-b">
          <h3 className="font-bold">Course Content</h3>
          <div className="flex justify-between text-sm mt-1">
            <span>{sections.length} sections</span>
            <span>
              {sections.reduce((acc, section) => acc + section.materials.length, 0)} lessons
            </span>
          </div>
        </div>
        
        <div className="p-2">
          <Progress value={courseProgress} className="h-2 my-2" />
          <div className="text-right text-xs text-gray-500">
            {courseProgress}% complete
          </div>
        </div>

        <div className="divide-y">
          {sections.length > 0 ? (
            sections.map((section) => (
              <Collapsible 
                key={section.id} 
                open={expandedSections[section.id]} 
                onOpenChange={() => onSectionToggle(section.id)}
              >
                <CollapsibleTrigger className="w-full p-4 flex items-center justify-between hover:bg-gray-50 cursor-pointer">
                  <div className="flex flex-col items-start text-left">
                    <span className="font-medium">{section.name}</span>
                    <span className="text-xs text-gray-500">
                      {section.materials.length} lessons
                    </span>
                  </div>
                  <ChevronDown 
                    className={`h-5 w-5 transition-transform ${
                      expandedSections[section.id] ? "transform rotate-180" : ""
                    }`} 
                  />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="py-1 px-2 bg-gray-50">
                    {section.materials.map((material) => (
                      <button
                        key={material.id}
                        className={`flex items-center w-full px-4 py-3 text-left text-sm rounded-md ${
                          activeMaterialId === material.id 
                            ? "bg-edmingle-light text-edmingle-primary" 
                            : "hover:bg-gray-100"
                        }`}
                        onClick={() => onMaterialSelect(material)}
                      >
                        {getMaterialIcon(material.type)}
                        <span className="line-clamp-1">{material.title}</span>
                      </button>
                    ))}
                  </div>
                </CollapsibleContent>
              </Collapsible>
            ))
          ) : (
            <div className="p-6 text-center text-gray-500">
              No course content available.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CourseSidebar;
