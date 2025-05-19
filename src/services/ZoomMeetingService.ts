
import { supabase } from '@/integrations/supabase/client';

interface ZoomMeetingDetails {
  id: string;
  topic: string;
  start_time: string;
  duration: number;
  join_url: string;
  password?: string;
}

export interface ZoomMeeting {
  id: string;
  uuid: string;
  host_id: string;
  host_email: string;
  topic: string;
  type: number;
  status: string;
  start_time: string;
  duration: number;
  timezone: string;
  agenda: string;
  created_at: string;
  start_url: string;
  join_url: string;
  password: string;
  h323_password: string;
  pstn_password: string;
  encrypted_password: string;
  settings: {
    host_video: boolean;
    participant_video: boolean;
    cn_meeting: boolean;
    in_meeting: boolean;
    join_before_host: boolean;
    mute_upon_entry: boolean;
    watermark: boolean;
    use_pmi: boolean;
    approval_type: number;
    audio: string;
    auto_recording: string;
    enforce_login: boolean;
    enforce_login_domains: string;
    alternative_hosts: string;
    close_registration: boolean;
    show_share_button: boolean;
    allow_multiple_devices: boolean;
    registrants_confirmation_email: boolean;
    waiting_room: boolean;
    request_permission_to_unmute_participants: boolean;
    registrants_email_notification: boolean;
    meeting_authentication: boolean;
    encryption_type: string;
    approved_or_denied_countries_or_regions: {
      enable: boolean;
    };
    breakout_room: {
      enable: boolean;
    };
    alternative_hosts_email_notification: boolean;
    device_testing: boolean;
  };
}

interface CreateZoomMeetingParams {
  topic: string;
  batchId: string;
  startTime: string;
  duration: number;
  agenda?: string;
  recurrence?: {
    type: number;
    repeat_interval: number;
    weekly_days?: string;
    monthly_day?: number;
    monthly_week?: number;
    monthly_week_day?: number;
    end_times?: number;
    end_date_time?: string;
  };
  settings?: {
    host_video?: boolean;
    participant_video?: boolean;
    join_before_host?: boolean;
    mute_upon_entry?: boolean;
    waiting_room?: boolean;
    auto_recording?: string;
  };
}

interface BatchSchedule {
  days: number[];
  endDate: string;
}

export class ZoomMeetingService {
  static async createMeeting(params: CreateZoomMeetingParams): Promise<ZoomMeetingDetails | null> {
    try {
      const { data, error } = await supabase.functions.invoke('zoom-api', {
        body: {
          action: 'create',
          meetingData: {
            topic: params.topic,
            type: 2, // Scheduled meeting
            start_time: params.startTime,
            duration: params.duration,
            agenda: params.agenda || '',
            settings: {
              host_video: params.settings?.host_video || false,
              participant_video: params.settings?.participant_video || false,
              join_before_host: params.settings?.join_before_host || false,
              mute_upon_entry: params.settings?.mute_upon_entry || true,
              waiting_room: params.settings?.waiting_room || true,
              auto_recording: params.settings?.auto_recording || 'none',
            },
            recurrence: params.recurrence,
          },
        },
      });

      if (error) {
        console.error('Error creating Zoom meeting:', error);
        return null;
      }

      if (data.success) {
        // Store the meeting in our database
        const { error: dbError } = await supabase.from('zoom_meetings').insert({
          meeting_id: data.meeting.id,
          batch_id: params.batchId,
          topic: data.meeting.topic,
          start_time: data.meeting.start_time,
          duration: data.meeting.duration,
          join_url: data.meeting.join_url,
          start_url: data.meeting.start_url,
          password: data.meeting.password,
          created_at: new Date().toISOString(),
        });

        if (dbError) {
          console.error('Error storing Zoom meeting in database:', dbError);
        }

        return {
          id: data.meeting.id,
          topic: data.meeting.topic,
          start_time: data.meeting.start_time,
          duration: data.meeting.duration,
          join_url: data.meeting.join_url,
          password: data.meeting.password,
        };
      }

      return null;
    } catch (error) {
      console.error('Error in createMeeting:', error);
      return null;
    }
  }

  static async createRecurringMeetings(
    batchId: string,
    topic: string,
    schedule: BatchSchedule,
    startTime: string,
    duration: number
  ): Promise<boolean> {
    try {
      // Get the day of the week integers (1-7, where 1 is Monday)
      const weeklyDays = schedule.days.join(',');
      
      // Fix the type error - now endDate is a string property
      const endDateTime = schedule.endDate;

      const params: CreateZoomMeetingParams = {
        topic,
        batchId,
        startTime,
        duration,
        recurrence: {
          type: 2, // Weekly recurrence
          repeat_interval: 1, // Every week
          weekly_days: weeklyDays,
          end_date_time: endDateTime,
        },
        settings: {
          host_video: true,
          participant_video: true,
          join_before_host: true,
          mute_upon_entry: true,
        },
      };

      const result = await this.createMeeting(params);
      return result !== null;
    } catch (error) {
      console.error('Error in createRecurringMeetings:', error);
      return false;
    }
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
