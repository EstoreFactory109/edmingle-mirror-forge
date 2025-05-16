
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Course {
  id: string;
  title: string;
  description: string;
  image_url: string | null;
  is_published: boolean;
  duration_hours: number | null;
  created_at: string;
  updated_at: string;
}

export const useCourseDetails = (courseId: string | undefined) => {
  const [course, setCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchCourseData = async () => {
    if (!courseId) {
      setLoading(false);
      return;
    }
    
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('courses')
        .select('*')
        .eq('id', courseId)
        .single();

      if (error) {
        toast.error("Error loading course");
        console.error(error);
        return;
      }

      setCourse(data);
    } catch (error) {
      console.error("Error fetching course:", error);
      toast.error("Error loading course data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCourseData();
  }, [courseId]);

  return {
    course,
    loading,
    refetchCourse: fetchCourseData
  };
};
