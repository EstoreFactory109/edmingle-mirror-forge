
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

interface Curriculum {
  id: string;
  name: string;
  sections_count: number;
}

export const useCurriculumData = (courseId: string | undefined) => {
  const [curriculum, setCurriculum] = useState<Curriculum[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchCurriculumData = async () => {
    if (!courseId) {
      setLoading(false);
      return;
    }
    
    setLoading(true);
    try {
      const { data: curriculumData, error: curriculumError } = await supabase
        .from('curriculum')
        .select('id, name, sections_count')
        .eq('course_id', courseId);
          
      if (!curriculumError && curriculumData) {
        const formattedCurriculum = curriculumData.map(item => ({
          id: item.id,
          name: item.name,
          sections_count: item.sections_count || 0
        }));
          
        setCurriculum(formattedCurriculum);
      } else {
        console.error("Error fetching curriculum:", curriculumError);
        setCurriculum([]);
      }
    } catch (error) {
      console.error("Error fetching curriculum:", error);
      setCurriculum([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCurriculumData();
  }, [courseId]);

  return {
    curriculum,
    loading,
    refetchCurriculum: fetchCurriculumData
  };
};
