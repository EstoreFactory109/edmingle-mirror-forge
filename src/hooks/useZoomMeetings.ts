
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { addDays, isBefore } from "date-fns";

interface ZoomMeeting {
  id: string;
  topic: string;
  start_time: string;
  join_url: string;
  password: string;
  batch_title?: string;
  batch_id?: string;
  course_title?: string;
}

export const useZoomMeetings = (batchId?: string, showPastMeetings: boolean = false) => {
  const [meetings, setMeetings] = useState<ZoomMeeting[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const { user } = useAuth();

  useEffect(() => {
    const fetchMeetings = async () => {
      if (!user) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        
        let query = supabase
          .from('zoom_meetings')
          .select(`
            id, 
            topic, 
            start_time, 
            join_url, 
            password,
            batches(
              id,
              title,
              courses(
                id,
                title
              )
            )
          `)
          .order('start_time', { ascending: true });
        
        // Filter by batch if provided
        if (batchId) {
          query = query.eq('batch_id', batchId);
        }
        
        // Filter by student enrollments if not batch specific
        if (!batchId) {
          // Get all batches the student is enrolled in
          const { data: enrollments, error: enrollmentError } = await supabase
            .from('enrollments')
            .select('batch_id')
            .eq('student_id', user.id)
            .eq('status', 'active');
          
          if (enrollmentError) {
            console.error("Error fetching enrollments:", enrollmentError);
            toast.error("Failed to fetch your enrolled batches");
            setLoading(false);
            return;
          }
          
          if (enrollments && enrollments.length > 0) {
            const batchIds = enrollments.map(e => e.batch_id);
            query = query.in('batch_id', batchIds);
          } else {
            // No enrollments found
            setMeetings([]);
            setLoading(false);
            return;
          }
        }

        // Skip past meetings if showPastMeetings is false
        if (!showPastMeetings) {
          // Show meetings from the last day to handle timezone differences
          const oneDayAgo = addDays(new Date(), -1).toISOString();
          query = query.gte('start_time', oneDayAgo);
        }
        
        const { data: meetingsData, error: meetingsError } = await query;
        
        if (meetingsError) {
          console.error("Error fetching Zoom meetings:", meetingsError);
          toast.error("Failed to load meeting details");
          setLoading(false);
          return;
        }
        
        if (meetingsData) {
          const formattedMeetings = meetingsData.map(meeting => ({
            id: meeting.id,
            topic: meeting.topic,
            start_time: meeting.start_time,
            join_url: meeting.join_url || "",
            password: meeting.password || "",
            batch_id: meeting.batches?.id,
            batch_title: meeting.batches?.title,
            course_title: meeting.batches?.courses?.title
          }));
          
          setMeetings(formattedMeetings);
        }
      } catch (error) {
        console.error("Error:", error);
        toast.error("An error occurred while loading meeting details");
      } finally {
        setLoading(false);
      }
    };

    fetchMeetings();
  }, [user, batchId, showPastMeetings]);

  return { meetings, loading };
};
