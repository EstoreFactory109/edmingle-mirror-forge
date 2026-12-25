
import { useState, useEffect } from "react";
import { Section, Material, CurriculumSection } from "@/types/curriculum";
import { toast } from "sonner";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api-config";
import { getAccessToken } from "@/lib/utils";

export const useCurriculumSections = (curriculumId: string | undefined) => {
  const [sections, setSections] = useState<Section[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchSections = async () => {
    if (!curriculumId) {
      setSections([]);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      console.log("Fetching curriculum sections for curriculum ID:", curriculumId);

      // Fetch sections from MongoDB API
      const sectionsResponse = await fetch(`${API_BASE_URL}/curriculum/section-by-curriculum/${curriculumId}`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
      });

      if (!sectionsResponse.ok) {
        throw new Error(`Error fetching curriculum sections: ${sectionsResponse.statusText}`);
      }

      // Cleanup materialSelected for sections outside automation range
      try {
        const cleanupResponse = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.cleanupMaterialSelected}${curriculumId ? `?curriculum_id=${curriculumId}` : ''}`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
          },
        });
        if (cleanupResponse.ok) {
          const cleanupResult = await cleanupResponse.json();
          if (cleanupResult.data?.cleaned > 0) {
            console.log(`Cleaned up ${cleanupResult.data.cleaned} sections with expired materialSelected`);
          }
        }
      } catch (cleanupError) {
        // Non-blocking - continue even if cleanup fails
        console.warn("Failed to cleanup materialSelected:", cleanupError);
      }

      const sectionsResult = await sectionsResponse.json();
      console.log("Curriculum sections API response:", sectionsResult);

      if (sectionsResult.status !== 200 || !sectionsResult.data) {
        setSections([]);
        setIsLoading(false);
        return;
      }

      const sectionsData = sectionsResult.data;
      console.log("Curriculum sections data:", sectionsData);

      if (!sectionsData || sectionsData.length === 0) {
        setSections([]);
        setIsLoading(false);
        return;
      }

      // Fetch materials for each section
      const sectionsWithMaterials = await Promise.all(
        sectionsData.map(async (section: any) => {
          try {
            const materialsResponse = await fetch(`${API_BASE_URL}/curriculum/materials-by-section/${section._id}`, {
              method: 'GET',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/json',
                ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
              },
            });

            let sectionMaterials: Material[] = [];
            
            if (materialsResponse.ok) {
              const materialsResult = await materialsResponse.json();
              if (materialsResult.status === 200 && materialsResult.data) {
                sectionMaterials = materialsResult.data.map((material: any) => ({
                  id: material._id,
                  title: material.title,
                  description: material.description || '',
                  type: material.type,
                  url: material.url || '',
                  content: material.content || '',
                  order: material.material_order,
                  isRequired: material.is_required || false,
                  display: material.display || 'all',
                  // Add the missing properties to match the Material type
                  is_required: material.is_required || false,
                  material_order: material.material_order,
                  created_at: material.createdAt,
                  section_id: material.section_id,
                  automate: material.automate || false,
                  schedule_type: material.schedule_type || 'date',
                  schedule_date: material.schedule_date || undefined,
                  schedule_days: material.schedule_days || [],
                  schedule_week_interval: material.schedule_week_interval || 1,
                  schedule_anchor_date: material.schedule_anchor_date || undefined,
                  user_display_dates: material.user_display_dates || []
                } as Material));
              }
            }

            return {
              id: section._id,
              name: section.name,
              description: section.description || '',
              order: section.section_order,
              isPrerequisite: section.is_prerequisite || false,
              materials: sectionMaterials,
              // Add the required properties to match the Section type
              section_order: section.section_order,
              is_prerequisite: section.is_prerequisite,
              curriculum_id: section.curriculum_id,
              created_at: section.createdAt,
              display: section.display || 'all',
              // Automation properties
              automation: section.automation,
              automation_period: section.automation_period,
              automation_days: section.automation_days,
              automation_months: section.automation_months,
              automation_start_day: section.automation_start_day,
              automation_end_day: section.automation_end_day,
              automation_start_date: section.automation_start_date,
              automation_end_date: section.automation_end_date,
              automation_type: section.automation_type,
              materialSelected: section.materialSelected || []
            };
          } catch (materialError) {
            console.error(`Error fetching materials for section ${section._id}:`, materialError);
            return {
              id: section._id,
              name: section.name,
              description: section.description || '',
              order: section.section_order,
              isPrerequisite: section.is_prerequisite || false,
              materials: [],
              section_order: section.section_order,
              is_prerequisite: section.is_prerequisite,
              curriculum_id: section.curriculum_id,
              created_at: section.createdAt,
              display: section.display || 'all',
              // Automation properties
              automation: section.automation,
              automation_period: section.automation_period,
              automation_days: section.automation_days,
              automation_months: section.automation_months,
              automation_start_day: section.automation_start_day,
              automation_end_day: section.automation_end_day,
              automation_start_date: section.automation_start_date,
              automation_end_date: section.automation_end_date,
              automation_type: section.automation_type,
              materialSelected: section.materialSelected || []
            };
          }
        })
      );

      setSections(sectionsWithMaterials);
      setError(null);
    } catch (err) {
      console.error("Error in useCurriculumSections:", err);
      setError(err instanceof Error ? err : new Error(String(err)));
      setSections([]);
      toast.error("Failed to load course content");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSections();
  }, [curriculumId]);

  // Add a new section to the sections list
  const updateSections = (newSection: CurriculumSection | any) => {
    if (!newSection) return;
    
    // Create a Section object from the new section data
    const formattedSection: Section = {
      id: newSection._id || newSection.id,
      name: newSection.name,
      description: newSection.description || '',
      order: newSection.section_order,
      isPrerequisite: newSection.is_prerequisite || false,
      materials: [],
      display: newSection.display || 'all',
      // Add required properties for compatibility
      section_order: newSection.section_order,
      is_prerequisite: newSection.is_prerequisite,
      curriculum_id: newSection.curriculum_id,
      created_at: newSection.createdAt || newSection.created_at
    };
    
    setSections(prevSections => [...prevSections, formattedSection]);
  };

  return { sections, isLoading, error, fetchSections, updateSections };
};
