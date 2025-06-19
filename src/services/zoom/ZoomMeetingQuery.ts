
import { supabase } from '@/integrations/supabase/client';
import { ZoomMeetingDetails } from './ZoomApiService';

export class ZoomMeetingQuery {
  static async getBatchMeetings(batchId: string): Promise<ZoomMeetingDetails[]> {
    return this.getMeetingsByBatchId(batchId);
  }

  static async getMeetingsByBatchId(batchId: string): Promise<ZoomMeetingDetails[]> {
    try {
      const { data, error } = await supabase
        .from('zoom_meetings')
        .select('*')
        .eq('batch_id', batchId)
        .order('start_time', { ascending: true });

      if (error) {
        console.error('Error fetching Zoom meetings:', error);
        return [];
      }

      return data.map(meeting => ({
        id: meeting.meeting_id,
        topic: meeting.topic,
        start_time: meeting.start_time,
        duration: meeting.duration,
        join_url: meeting.join_url,
        password: meeting.password,
      }));
    } catch (error) {
      console.error('Error in getMeetingsByBatchId:', error);
      return [];
    }
  }

  static async getMeetingsByCourseId(courseId: string): Promise<ZoomMeetingDetails[]> {
    try {
      // First get all batches for this course
      const { data: batches, error: batchError } = await supabase
        .from('batches')
        .select('id')
        .eq('course_id', courseId);

      if (batchError) {
        console.error('Error fetching batches:', batchError);
        return [];
      }

      if (!batches || batches.length === 0) {
        return [];
      }

      // Get all meetings for these batches
      const batchIds = batches.map(batch => batch.id);
      const { data, error } = await supabase
        .from('zoom_meetings')
        .select('*')
        .in('batch_id', batchIds)
        .order('start_time', { ascending: true });

      if (error) {
        console.error('Error fetching Zoom meetings:', error);
        return [];
      }

      return data.map(meeting => ({
        id: meeting.meeting_id,
        topic: meeting.topic,
        start_time: meeting.start_time,
        duration: meeting.duration,
        join_url: meeting.join_url,
        password: meeting.password,
      }));
    } catch (error) {
      console.error('Error in getMeetingsByCourseId:', error);
      return [];
    }
  }

  static async deleteMeeting(meetingId: string): Promise<boolean> {
    try {
      const { error: dbError } = await supabase
        .from('zoom_meetings')
        .delete()
        .eq('meeting_id', meetingId);

      if (dbError) {
        console.error('Error deleting meeting from database:', dbError);
        return false;
      }

      const { data, error } = await supabase.functions.invoke('zoom-api', {
        body: {
          action: 'delete',
          meetingId,
        },
      });

      if (error) {
        console.error('Error deleting Zoom meeting:', error);
        return false;
      }

      return data.success;
    } catch (error) {
      console.error('Error in deleteMeeting:', error);
      return false;
    }
  }
}
