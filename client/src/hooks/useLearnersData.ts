
import { useState, useEffect } from "react";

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
      // TODO: Implement MongoDB API learners/enrollments endpoint
      // For now, return empty array to prevent Supabase errors
      console.log("Learners data not yet implemented with MongoDB API");
      setLearners([]);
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
