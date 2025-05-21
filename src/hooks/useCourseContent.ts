
import { useState, useEffect } from 'react';
import { Material, Section } from '@/types/curriculum';

export const useCourseContent = (sections: Section[]) => {
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [activeMaterialId, setActiveMaterialId] = useState<string | null>(null);
  const [activeMaterial, setActiveMaterial] = useState<Material | null>(null);
  const [activeTab, setActiveTab] = useState('curriculum');

  useEffect(() => {
    // Set the first material as active if available when sections load
    if (sections && sections.length > 0) {
      console.log('Initializing course content with sections:', sections);
      
      // Initialize expanded sections state
      const initialExpandedState: Record<string, boolean> = {};
      sections.forEach((section) => {
        initialExpandedState[section.id] = false;
      });
      
      // Expand the first section if it has materials
      if (sections[0].materials && sections[0].materials.length > 0) {
        initialExpandedState[sections[0].id] = true;
        setActiveMaterialId(sections[0].materials[0].id);
        setActiveMaterial(sections[0].materials[0]);
        console.log('Setting first material as active:', sections[0].materials[0]);
      }
      
      setExpandedSections(initialExpandedState);
    }
  }, [sections]);

  const handleSectionToggle = (sectionId: string) => {
    console.log('Toggling section:', sectionId);
    setExpandedSections({
      ...expandedSections,
      [sectionId]: !expandedSections[sectionId]
    });
  };

  const handleMaterialSelect = (material: Material) => {
    console.log('Selecting material:', material);
    setActiveMaterialId(material.id);
    setActiveMaterial(material);
  };

  return {
    expandedSections,
    activeMaterialId,
    activeMaterial,
    activeTab,
    setActiveTab,
    handleSectionToggle,
    handleMaterialSelect
  };
};
