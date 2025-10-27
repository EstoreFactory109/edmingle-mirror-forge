
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useBatchOperations } from "./useBatchOperations";

export interface Batch {
  id: string;
  _id?: string; // MongoDB ObjectId
  title: string;
  name: string;
  courseName: string;
  courseId: string;
  startDate: string;
  endDate: string;
  schedule: string | null; // Formatted schedule string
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

export const useBatchesData = (courseId: string | undefined, useApi: boolean = false) => {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Get batch operations for API usage
  const { getBatchesByCourseId } = useBatchOperations();

  // Helper functions for schedule formatting
  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes}${ampm}`;
  };

  const getDayName = (dayOfWeek: number) => {
    const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    return days[dayOfWeek] || "Unknown";
  };

  const fetchBatchesData = async () => {
    if (!courseId) {
      setLoading(false);
      return;
    }
    
    setLoading(true);
    try {
      let batchesData;
      
      if (useApi) {
        // Use new API service
        const apiBatches = await getBatchesByCourseId(courseId);
        batchesData = apiBatches.map(batch => {
          // The API returns _id as the MongoDB ObjectId - this is the correct batch ID
          const batchId = batch._id;
          
          // Create trainer object from trainer_id
          const trainer = batch.trainer_id && typeof batch.trainer_id === 'object'
            ? { 
                id: batch.trainer_id._id || batch.trainer_id.id,
                first_name: batch.trainer_id.first_name,
                last_name: batch.trainer_id.last_name
              }
            : null;
          
          return {
            id: batchId, // Use the MongoDB _id as the primary ID
            _id: batchId, // Also set _id for backward compatibility
            title: batch.title,
            start_date: batch.start_date,
            end_date: batch.end_date,
            max_students: batch.max_students,
            students: batch.students || [], // Include students array
            zoom_meeting_id: batch.zoom_meeting_id || null,
            zoom_meeting_password: batch.zoom_meeting_password || null,
            zoom_join_url: batch.zoom_join_url || null,
            zoom_start_url: batch.zoom_start_url || null,
            zoom_recurring_meeting_id: batch.zoom_recurring_meeting_id || null,
            schedule: batch.schedule || null, // Keep populated schedule data
            trainer_id: typeof batch.trainer_id === 'object' ? (batch.trainer_id._id || batch.trainer_id.id) : batch.trainer_id,
            courses: batch.course_id && typeof batch.course_id === 'object' 
              ? { id: batch.course_id._id || batch.course_id.id, title: batch.course_id.title }
              : { id: batch.course_id, title: "Unknown Course" },
            trainer: trainer // Use the trainer object we created above
          };
        });
      } else {
        // Fallback: Use API even when useApi is false (deprecated Supabase path)
        console.warn("useBatchesData: Supabase path is deprecated, using API instead");
        const apiBatches = await getBatchesByCourseId(courseId);
        batchesData = apiBatches.map(batch => ({
          id: batch._id || batch.id!,
          title: batch.title,
          start_date: batch.start_date,
          end_date: batch.end_date,
          max_students: batch.max_students,
          zoom_meeting_id: null,
          zoom_meeting_password: null,
          zoom_join_url: null,
          zoom_start_url: null,
          zoom_recurring_meeting_id: null,
          schedule: Array.isArray(batch.schedule) 
            ? batch.schedule.map(s => `${getDayName(s.day_of_week)} ${formatTime(s.start_time)}-${formatTime(s.end_time)}`).join(', ')
            : (batch.schedule || "No schedule defined"),
          trainer_id: typeof batch.trainer_id === 'object' ? (batch.trainer_id._id || batch.trainer_id.id) : batch.trainer_id,
          courses: batch.course_id && typeof batch.course_id === 'object' 
            ? { id: batch.course_id._id || batch.course_id.id, title: batch.course_id.title }
            : { id: batch.course_id, title: "Unknown Course" },
          trainer: batch.trainer_id && typeof batch.trainer_id === 'object'
            ? { 
                id: batch.trainer_id._id || batch.trainer_id.id,
                first_name: batch.trainer_id.first_name,
                last_name: batch.trainer_id.last_name
              }
            : null
        }));
      }
      
      // Create batch objects without Supabase enrollment counts
      // TODO: Add enrollment count API endpoint to our server
      const batchesWithEnrollments = batchesData.map((batch) => {
        console.log("DEBUG: Processing batch without Supabase:", batch.id);
        
        // For now, set enrollment count to 0 or use data from API if available
        const count = batch.students?.length || 0;
            
        // Create a properly structured batch object
        return {
          id: batch.id,
          _id: batch.id, // Ensure _id is also available
          title: batch.title || "Unnamed Batch",
          name: batch.title || "Unnamed Batch",
          courseName: batch.courses?.title || "Unknown Course",
          courseId: batch.courses?.id || "",
          startDate: batch.start_date,
          endDate: batch.end_date,
          schedule: Array.isArray(batch.schedule) 
            ? batch.schedule.map(s => `${getDayName(s.day_of_week)} ${formatTime(s.start_time)}-${formatTime(s.end_time)}`).join(', ')
            : (batch.schedule || "No schedule defined"), // Convert schedule array to string for display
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
      });
      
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
