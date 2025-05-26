
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";

export interface ZoomMeeting {
  id: string;
  meeting_id: string;
  topic: string;
  start_time: string;
  duration: number;
  join_url: string;
  password: string;
  batch_id?: string;
  course_id?: string;
  batch_title?: string;
  course_title?: string;
  status?: string;
}

export const useZoomMeetings = (filterBy?: { batchId?: string; courseId?: string }, includePast?: boolean) => {
  const { user, loading: authLoading, userRole } = useAuth();
  const [meetings, setMeetings] = useState<ZoomMeeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Don't fetch if auth is still loading or user is not authenticated
    if (authLoading) {
      return;
    }

    if (!user) {
      console.log("No authenticated user, skipping meetings fetch");
      setMeetings([]);
      setLoading(false);
      return;
    }

    const fetchMeetings = async () => {
      try {
        setLoading(true);
        setError(null);
        console.log("Fetching meetings for user:", user.id, "role:", userRole, "filter:", filterBy, "includePast:", includePast);
        
        let query;
        
        // If user is admin, fetch all meetings
        if (userRole === 'admin') {
          query = supabase
            .from('zoom_meetings')
            .select(`
              id,
              meeting_id,
              topic,
              start_time,
              duration,
              join_url,
              password,
              batch_id,
              course_id,
              status,
              batches:batch_id (
                title,
                courses:course_id (
                  title
                )
              ),
              courses:course_id (
                title
              )
            `)
            .order('start_time', { ascending: true });
        } else {
          // For students, fetch meetings for batches they are enrolled in with Approved status
          query = supabase
            .from('zoom_meetings')
            .select(`
              id,
              meeting_id,
              topic,
              start_time,
              duration,
              join_url,
              password,
              batch_id,
              course_id,
              status,
              batches!inner (
                id,
                title,
                courses:course_id (
                  title
                ),
                enrollments!inner (
                  student_id,
                  status
                )
              )
            `)
            .eq('batches.enrollments.student_id', user.id)
            .in('batches.enrollments.status', ['Approved', 'active'])
            .order('start_time', { ascending: true });
        }
        
        // Apply additional filters
        if (filterBy?.courseId) {
          query = query.eq('course_id', filterBy.courseId);
        } else if (filterBy?.batchId) {
          query = query.eq('batch_id', filterBy.batchId);
        }
        
        // Filter out past meetings unless includePast is true
        if (!includePast) {
          // Get meetings that start within the last 24 hours or in the future
          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          query = query.gte('start_time', yesterday.toISOString());
        }
        
        const { data, error } = await query;
        
        if (error) {
          console.error("Error fetching zoom meetings:", error);
          setError(`Error fetching meetings: ${error.message}`);
          setMeetings([]);
          toast.error("Failed to load Zoom meetings");
          return;
        } 
        
        console.log("Raw meetings data:", data);
        
        if (!data || data.length === 0) {
          console.log("No Zoom meetings found for criteria");
          setMeetings([]);
          return;
        }
        
        // Format the meetings data
        const formattedMeetings = data.map(item => ({
          id: item.id,
          meeting_id: item.meeting_id,
          topic: item.topic,
          start_time: item.start_time,
          duration: item.duration || 60, // Provide default duration
          join_url: item.join_url,
          password: item.password,
          batch_id: item.batch_id,
          course_id: item.course_id,
          batch_title: item.batches?.title,
          course_title: item.courses?.title || item.batches?.courses?.title,
          status: item.status
        }));
        
        console.log("Formatted meetings:", formattedMeetings);
        setMeetings(formattedMeetings);
      } catch (error) {
        console.error("Error in useZoomMeetings hook:", error);
        setError(`Unexpected error: ${error instanceof Error ? error.message : 'Unknown error'}`);
        setMeetings([]);
        toast.error("An unexpected error occurred while loading meetings");
      } finally {
        setLoading(false);
      }
    };

    fetchMeetings();
  }, [user, authLoading, userRole, filterBy?.batchId, filterBy?.courseId, includePast]);

  return { meetings, loading: loading || authLoading, error };
};
