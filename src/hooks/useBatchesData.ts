
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface Batch {
  id: string;
  title: string;
  name: string;
  courseName: string;
  courseId: string;
  startDate: string;
  endDate: string;
  schedule: string | null;
  enrolledStudents: number;
  maxStudents: number;
  hasZoom: boolean;
  zoomId: string | null;
  zoomPassword: string | null;
  zoomJoinUrl: string | null;
  zoomStartUrl: string | null;
  trainerId: string | null;
  trainerName: string | null;
}

export const useBatchesData = (courseId: string | undefined) => {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchBatchesData = async () => {
    if (!courseId) {
      setLoading(false);
      return;
    }
    
    setLoading(true);
    try {
      const { data: batchesData, error: batchesError } = await supabase
        .from('batches')
        .select(`
          id, 
          title, 
          start_date, 
          end_date, 
          max_students, 
          zoom_meeting_id, 
          zoom_meeting_password, 
          zoom_join_url, 
          zoom_start_url, 
          zoom_recurring_meeting_id, 
          schedule,
          trainer_id,
          courses(id, title),
          trainer:trainer_id(id, first_name, last_name)
        `)
        .eq('course_id', courseId);
        
      if (batchesError) {
        console.error("Error fetching batches:", batchesError);
        toast.error("Error loading batch data");
        setBatches([]);
        setLoading(false);
        return;
      }
      
      // Get enrollment counts for each batch
      const batchesWithEnrollments = await Promise.all(batchesData.map(async (batch) => {
        const { count } = await supabase
          .from('enrollments')
          .select('id', { count: 'exact' })
          .eq('batch_id', batch.id);
            
        // Create a properly structured batch object
        return {
          id: batch.id,
          title: batch.title || "Unnamed Batch",
          name: batch.title || "Unnamed Batch",
          courseName: batch.courses?.title || "Unknown Course",
          courseId: batch.courses?.id || "",
          startDate: batch.start_date,
          endDate: batch.end_date,
          schedule: batch.schedule || "No schedule defined",
          enrolledStudents: count || 0,
          maxStudents: batch.max_students,
          hasZoom: Boolean(batch.zoom_recurring_meeting_id || batch.zoom_meeting_id),
          zoomId: batch.zoom_meeting_id,
          zoomPassword: batch.zoom_meeting_password,
          zoomJoinUrl: batch.zoom_join_url,
          zoomStartUrl: batch.zoom_start_url,
          trainerId: batch.trainer_id,
          trainerName: batch.trainer ? `${batch.trainer.first_name} ${batch.trainer.last_name}` : null
        };
      }));
      
      setBatches(batchesWithEnrollments);
    } catch (error) {
      console.error("Error fetching batches:", error);
      toast.error("Error loading batch data");
      setBatches([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBatchesData();
  }, [courseId]);

  return {
    batches,
    loading,
    refetchBatches: fetchBatchesData
  };
};
