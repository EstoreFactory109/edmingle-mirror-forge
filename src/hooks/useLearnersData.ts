
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface Learner {
  id: string;
  name: string;
  contact: string;
  enrolled_on: string;
  attendance: number;
  progress: number;
}

export const useLearnersData = (courseId: string | undefined) => {
  const [learners, setLearners] = useState<Learner[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLearners = async () => {
    if (!courseId) {
      setLoading(false);
      return;
    }
    
    setLoading(true);
    try {
      const { data: enrollmentsData, error: enrollmentsError } = await supabase
        .from('enrollments')
        .select(`
          id,
          student_id,
          created_at,
          profiles!inner(first_name, last_name, contact_number)
        `);
          
      if (!enrollmentsError && enrollmentsData && enrollmentsData.length > 0) {
        const formattedLearners = enrollmentsData.map(enrollment => {
          const profile = enrollment.profiles;
          return {
            id: enrollment.id,
            name: `${profile.first_name} ${profile.last_name}`,
            contact: profile.contact_number || "N/A",
            enrolled_on: new Date(enrollment.created_at).toLocaleDateString(),
            attendance: 0, // Default values
            progress: 0 // Default values
          };
        });
        
        setLearners(formattedLearners);
      } else {
        setLearners([]);
      }
    } catch (error) {
      console.error("Error fetching learners:", error);
      setLearners([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLearners();
  }, [courseId]);

  return {
    learners,
    loading,
    refetchLearners: fetchLearners
  };
};
