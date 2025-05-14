
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Section {
  id: string;
  name: string;
  description: string | null;
  is_prerequisite: boolean | null;
  section_order: number;
}

export const useCurriculumSections = (curriculumId: string | undefined) => {
  const [sections, setSections] = useState<Section[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const fetchSections = async () => {
    if (!curriculumId) {
      console.error("No curriculum ID provided");
      toast.error("Invalid curriculum ID");
      setError("Missing curriculum ID");
      setIsLoading(false);
      return;
    }
    
    setIsLoading(true);
    
    try {
      console.log("Fetching sections for curriculum ID:", curriculumId);
      const { data, error } = await supabase
        .from('curriculum_sections')
        .select('*')
        .eq('curriculum_id', curriculumId)
        .order('section_order', { ascending: true });
        
      if (error) {
        console.error("Error fetching sections:", error);
        throw error;
      }
      
      console.log("Sections fetched:", data);
      setSections(data || []);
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

  const updateSections = (newSection: Section) => {
    setSections([...sections, newSection]);
  };

  return { sections, isLoading, error, fetchSections, updateSections };
};
