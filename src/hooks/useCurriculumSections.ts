
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Section, Material, CurriculumSection } from "@/types/curriculum";
import { toast } from "sonner";

export const useCurriculumSections = (curriculumId: string | undefined) => {
  const [sections, setSections] = useState<Section[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchSections = async () => {
    if (!curriculumId) {
      console.log("No curriculum ID provided, returning empty sections");
      setSections([]);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      console.log("Fetching curriculum sections for curriculum ID:", curriculumId);

      // First get all sections
      const { data: sectionsData, error: sectionsError } = await supabase
        .from('curriculum_sections')
        .select('*')
        .eq('curriculum_id', curriculumId)
        .order('section_order', { ascending: true });

      if (sectionsError) {
        console.error(`Error fetching curriculum sections:`, sectionsError);
        throw new Error(`Error fetching curriculum sections: ${sectionsError.message}`);
      }

      console.log("Curriculum sections data:", sectionsData);

      if (!sectionsData || sectionsData.length === 0) {
        console.log("No sections found for curriculum:", curriculumId);
        setSections([]);
        setIsLoading(false);
        return;
      }

      // Then get all materials for these sections
      const sectionIds = sectionsData.map(section => section.id);
      
      const { data: materialsData, error: materialsError } = await supabase
        .from('curriculum_materials')
        .select('*')
        .in('section_id', sectionIds)
        .order('material_order', { ascending: true });

      if (materialsError) {
        console.error(`Error fetching curriculum materials:`, materialsError);
        throw new Error(`Error fetching curriculum materials: ${materialsError.message}`);
      }

      console.log("Curriculum materials data:", materialsData);

      // Map materials to their sections
      const formattedSections: Section[] = sectionsData.map(section => {
        const sectionMaterials = materialsData
          ? materialsData
              .filter(material => material.section_id === section.id)
              .map(material => ({
                id: material.id,
                title: material.title,
                description: material.description || '',
                type: material.type,
                url: material.url || '',
                content: material.content || '',
                order: material.material_order,
                isRequired: material.is_required || false,
                // Add the missing properties to match the Material type
                is_required: material.is_required || false,
                material_order: material.material_order,
                created_at: material.created_at,
                section_id: material.section_id
              } as Material))
          : [];

        return {
          id: section.id,
          name: section.name,
          description: section.description || '',
          order: section.section_order,
          isPrerequisite: section.is_prerequisite || false,
          materials: sectionMaterials,
          // Add the required properties to match the Section type
          section_order: section.section_order,
          is_prerequisite: section.is_prerequisite,
          curriculum_id: section.curriculum_id,
          created_at: section.created_at
        };
      });

      console.log("Formatted sections:", formattedSections);
      setSections(formattedSections);
      setError(null);
    } catch (err) {
      console.error("Error in useCurriculumSections:", err);
      setError(err instanceof Error ? err : new Error(String(err)));
      setSections([]);
      toast.error("Failed to load course content. Please try refreshing the page.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    console.log("useCurriculumSections hook called with curriculum ID:", curriculumId);
    fetchSections();
  }, [curriculumId]);

  // Add a new section to the sections list
  const updateSections = (newSection: CurriculumSection | any) => {
    if (!newSection) return;
    
    // Create a Section object from the new section data
    const formattedSection: Section = {
      id: newSection.id,
      name: newSection.name,
      description: newSection.description || '',
      order: newSection.section_order,
      isPrerequisite: newSection.is_prerequisite || false,
      materials: [],
      // Add required properties for compatibility
      section_order: newSection.section_order,
      is_prerequisite: newSection.is_prerequisite,
      curriculum_id: newSection.curriculum_id,
      created_at: newSection.created_at
    };
    
    setSections(prevSections => [...prevSections, formattedSection]);
  };

  return { sections, isLoading, error, fetchSections, updateSections };
};
