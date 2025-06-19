
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { ZoomApiService, ZoomMeetingDetails } from './ZoomApiService';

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

interface CreateRecurringMeetingParams {
  batchId: string;
  courseId?: string;
  title: string;
  startDate: string;
  schedule: {
    days: number[];
    endDate: string;
  };
  duration: number;
  setupZoom?: boolean;
}

export class ZoomMeetingManager {
  static async createMeeting(params: CreateZoomMeetingParams): Promise<ZoomMeetingDetails | null> {
    try {
      console.log("Creating meeting with params:", JSON.stringify(params, null, 2));
      
      // Call the Edge Function with the structure it expects
      const { data, error } = await supabase.functions.invoke('zoom-api', {
        body: {
          action: 'create_recurring_meeting',
          batchId: params.batchId,
          title: params.topic,
          startDate: params.startTime,
          duration: params.duration,
          schedule: {
            days: params.recurrence?.weekly_days ? 
              params.recurrence.weekly_days.split(',').map(Number) : [],
            endDate: params.recurrence?.end_date_time || new Date().toISOString()
          }
        },
      });
  
      console.log("Zoom API response:", data, error);
  
      if (error) {
        console.error('Error creating Zoom meeting:', error);
        return null;
      }
  
      if (data && data.success) {
        try {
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
        } catch (dbError) {
          console.error('Error in database operation:', dbError);
          return null;
        }
      } else {
        console.error('Zoom meeting creation failed:', data);
        return null;
      }
    } catch (error) {
      console.error('Exception in createMeeting:', error);
      return null;
    }
  }

  static async createRecurringMeeting(params: CreateRecurringMeetingParams): Promise<{ success: boolean; meeting?: any; error?: string }> {
    try {
      console.log("Creating recurring meeting with params:", JSON.stringify(params, null, 2));
      
      // Validate required fields
      if (!params.batchId) {
        return { success: false, error: 'Batch ID is required' };
      }
      
      if (!params.title) {
        return { success: false, error: 'Meeting title is required' };
      }
      
      if (!params.schedule || !params.schedule.days || params.schedule.days.length === 0) {
        return { success: false, error: 'Schedule days are required' };
      }
      
      // Test the Zoom API connection first
      const testResult = await ZoomApiService.testZoomConnection();
      
      if (!testResult.success) {
        console.error('Zoom API connection test failed:', testResult.message);
        
        if (testResult.message.includes("This API does not support client credentials for authorization")) {
          return { 
            success: false, 
            error: `Your Zoom app is not properly configured. Please ensure you have a Server-to-Server OAuth app with proper scopes (meeting:write and user:read at minimum).`
          };
        }
        
        return { 
          success: false, 
          error: `Zoom API connection failed: ${testResult.message}` 
        };
      }
      
      // Create batch schedules in the database if they don't exist
      try {
        const scheduleEntries = params.schedule.days.map(day => ({
          batch_id: params.batchId,
          day_of_week: day,
          start_time: '09:00',
          end_time: '10:00'
        }));
        
        if (scheduleEntries.length > 0) {
          const { error: scheduleError } = await supabase
            .from('batch_schedules')
            .upsert(scheduleEntries, { onConflict: 'batch_id,day_of_week' });
          
          if (scheduleError) {
            console.error('Error creating batch schedules:', scheduleError);
          }
        }
      } catch (scheduleError) {
        console.error('Error handling batch schedules:', scheduleError);
      }
      
      // Call the edge function with auto-recording enabled
      const { data, error } = await supabase.functions.invoke('zoom-api', {
        body: {
          action: 'create_recurring_meeting',
          batchId: params.batchId,
          courseId: params.courseId,
          title: params.title,
          startDate: params.startDate,
          duration: params.duration || 60,
          schedule: {
            days: params.schedule.days,
            endDate: params.schedule.endDate
          },
          settings: {
            auto_recording: 'cloud',
            host_video: true,
            participant_video: true,
            join_before_host: true,
            mute_upon_entry: true,
            waiting_room: false
          }
        },
      });
      
      console.log("Zoom API response:", data, error);
      
      if (error) {
        console.error('Error from edge function:', error);
        return { 
          success: false, 
          error: `Edge function error: ${error.message || JSON.stringify(error)}` 
        };
      }
      
      if (data && data.success) {
        return { success: true, meeting: data.meeting };
      } else if (data && data.error) {
        const errorMsg = data.error || 'Unknown error creating meeting';
        
        if (errorMsg.includes('This API does not support client credentials')) {
          toast.error('Zoom OAuth configuration error. Please check application setup.');
          return { 
            success: false, 
            error: 'Your Zoom app is not properly configured. Please ensure you have a Server-to-Server OAuth app with proper scopes (meeting:write and user:read at minimum).' 
          };
        }
        
        console.error('Zoom meeting creation failed:', data);
        return { 
          success: false, 
          error: errorMsg
        };
      } else {
        console.error('Zoom meeting creation failed:', data);
        return { 
          success: false, 
          error: data?.error || 'Unknown error creating meeting' 
        };
      }
    } catch (error) {
      console.error('Exception in createRecurringMeeting:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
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
      const weeklyDays = schedule.days.join(',');
      const endDateTime = schedule.endDate;

      const params: CreateZoomMeetingParams = {
        topic,
        batchId,
        startTime,
        duration,
        recurrence: {
          type: 2,
          repeat_interval: 1,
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
}
