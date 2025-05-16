
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { CurriculumSection, Material } from "@/types/curriculum";

export interface SectionWithMaterials extends CurriculumSection {
  materials: Material[];
}

export const useCurriculumSections = (curriculumId: string | undefined) => {
  const [sections, setSections] = useState<SectionWithMaterials[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const fetchSections = async () => {
    if (!curriculumId) {
      console.error("No curriculum ID provided");
      setError("Missing curriculum ID");
      setIsLoading(false);
      return;
    }
    
    setIsLoading(true);
    
    try {
      console.log("Fetching sections for curriculum ID:", curriculumId);
      const { data: sectionsData, error: sectionsError } = await supabase
        .from('curriculum_sections')
        .select('*')
        .eq('curriculum_id', curriculumId)
        .order('section_order', { ascending: true });
        
      if (sectionsError) {
        console.error("Error fetching sections:", sectionsError);
        throw sectionsError;
      }
      
      console.log("Sections fetched:", sectionsData);
      
      // Fetch materials for each section
      const sectionsWithMaterials = await Promise.all(
        sectionsData.map(async (section) => {
          const { data: materialsData, error: materialsError } = await supabase
            .from('curriculum_materials')
            .select('*')
            .eq('section_id', section.id)
            .order('material_order', { ascending: true });
            
          if (materialsError) {
            console.error(`Error fetching materials for section ${section.id}:`, materialsError);
            return {
              ...section,
              materials: []
            };
          }
          
          console.log(`Materials for section ${section.id}:`, materialsData);
          
          return {
            ...section,
            materials: materialsData || []
          };
        })
      );
      
      setSections(sectionsWithMaterials);
      setError(null);
    } catch (error) {
      console.error("Error fetching sections:", error);
      toast.error("Failed to load sections");
      setError("Failed to load curriculum sections");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    console.log("useCurriculumSections hook initialized with ID:", curriculumId);
    fetchSections();
  }, [curriculumId]);

  const updateSections = (newSection: CurriculumSection) => {
    setSections(prevSections => {
      // Check if the section already exists
      const existingIndex = prevSections.findIndex(s => s.id === newSection.id);
      if (existingIndex >= 0) {
        // Update existing section
        const updatedSections = [...prevSections];
        updatedSections[existingIndex] = {
          ...updatedSections[existingIndex],
          ...newSection,
        };
        return updatedSections;
      } else {
        // Add new section
        return [...prevSections, { ...newSection, materials: [] }];
      }
    });
  };

  const updateMaterial = (sectionId: string, material: Material) => {
    setSections(prevSections => {
      return prevSections.map(section => {
        if (section.id !== sectionId) return section;
        
        const existingMaterialIndex = section.materials.findIndex(m => m.id === material.id);
        
        if (existingMaterialIndex >= 0) {
          // Update existing material
          const updatedMaterials = [...section.materials];
          updatedMaterials[existingMaterialIndex] = {
            ...updatedMaterials[existingMaterialIndex],
            ...material
          };
          
          return {
            ...section,
            materials: updatedMaterials
          };
        } else {
          // Add new material
          return {
            ...section,
            materials: [...section.materials, material]
          };
        }
      });
    });
  };

  const deleteMaterial = (sectionId: string, materialId: string) => {
    setSections(prevSections => {
      return prevSections.map(section => {
        if (section.id !== sectionId) return section;
        
        return {
          ...section,
          materials: section.materials.filter(m => m.id !== materialId)
        };
      });
    });
  };

  const deleteSection = (sectionId: string) => {
    setSections(prevSections => prevSections.filter(s => s.id !== sectionId));
  };

  return { 
    sections, 
    isLoading, 
    error, 
    fetchSections, 
    updateSections, 
    updateMaterial, 
    deleteMaterial,
    deleteSection 
  };
};
