
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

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

// Updated interface to match what's being used in other components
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
  setupZoom?: boolean; // This is now optional
}

export class ZoomMeetingService {
  static async createMeeting(params: CreateZoomMeetingParams): Promise<ZoomMeetingDetails | null> {
    try {
      console.log("Creating meeting with params:", JSON.stringify(params, null, 2));
      
      // Call the Edge Function with the structure it expects
      const { data, error } = await supabase.functions.invoke('zoom-api', {
        body: {
          action: 'create_recurring_meeting', // Changed from 'create' to match what the Edge Function expects
          batchId: params.batchId,
          title: params.topic,
          startDate: params.startTime,
          duration: params.duration,
          schedule: {
            // Convert weekly_days string to the array format expected by the function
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

  // Parse schedule strings (like "Mon, Wed, Fri - 7:00 PM to 9:00 PM")
  static parseScheduleString(scheduleStr: string): { days: number[]; times?: { start: string; end: string } } {
    try {
      const days: number[] = [];
      const dayMap: Record<string, number> = {
        'mon': 1, 'monday': 1,
        'tue': 2, 'tuesday': 2, 
        'wed': 3, 'wednesday': 3,
        'thu': 4, 'thursday': 4,
        'fri': 5, 'friday': 5,
        'sat': 6, 'saturday': 6,
        'sun': 7, 'sunday': 7
      };
      
      // Try to parse the day part (usually before the dash)
      const parts = scheduleStr.toLowerCase().split('-');
      const dayPart = parts[0].trim();
      
      // Split by commas and common separators
      const dayTokens = dayPart.split(/[,;&\s]+/).filter(token => token.length > 0);
      
      // Extract days from tokens
      dayTokens.forEach(token => {
        const day = token.trim().toLowerCase();
        if (dayMap[day]) {
          days.push(dayMap[day]);
        }
      });
      
      // Try to extract time information if available
      let times;
      if (parts.length > 1) {
        const timePart = parts[1].trim();
        const timeMatches = timePart.match(/(\d+:\d+\s*(?:AM|PM))\s+to\s+(\d+:\d+\s*(?:AM|PM))/i);
        
        if (timeMatches && timeMatches.length >= 3) {
          times = {
            start: timeMatches[1].trim(),
            end: timeMatches[2].trim()
          };
        }
      }
      
      return { days, times };
    } catch (error) {
      console.error('Error parsing schedule string:', error);
      return { days: [] };
    }
  }

  // Format dates for Zoom API
  static formatZoomDate(date: Date | string): string {
    try {
      const d = typeof date === 'string' ? new Date(date) : date;
      // Format as ISO string without milliseconds and with Z timezone
      return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
    } catch (error) {
      console.error('Error formatting Zoom date:', error);
      return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    }
  }

  // Method to create recurring meetings with proper data structure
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
      const testResult = await this.testZoomConnection();
      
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
          start_time: '09:00', // Default start time if not provided
          end_time: '10:00'    // Default end time if not provided
        }));
        
        // Only insert if we have valid schedule entries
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
        // Continue even if schedule insertion fails
      }
      
      // Directly call the edge function with the required structure and auto-recording enabled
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
            auto_recording: 'cloud', // Enable cloud recording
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
        // Handle specific error messages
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

  // Get meetings for a specific batch
  static async getBatchMeetings(batchId: string): Promise<ZoomMeetingDetails[]> {
    return ZoomMeetingService.getMeetingsByBatchId(batchId);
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

  static async testZoomConnection(): Promise<{ success: boolean, message: string }> {
    try {
      console.log("Testing Zoom API connection...");
      const { data, error } = await supabase.functions.invoke('zoom-api', {
        body: {
          action: 'test_auth',
        },
      });
      
      console.log("Zoom connection test response:", data, error);
      
      if (error) {
        console.error('Error testing Zoom connection:', error);
        return { 
          success: false, 
          message: `Connection error: ${error.message || 'Unknown error'}` 
        };
      }
      
      if (data && data.success) {
        return { success: true, message: 'Zoom connection successful' };
      } else {
        return { 
          success: false, 
          message: data?.error || 'Unknown error. Check edge function logs for details.' 
        };
      }
    } catch (error) {
      console.error('Exception testing Zoom connection:', error);
      return { 
        success: false, 
        message: `Exception: ${error instanceof Error ? error.message : 'Unknown error'}` 
      };
    }
  }

  // New methods for recording functionality
  static async getRecordings(params?: { 
    meetingId?: string; 
    from?: string; 
    to?: string; 
  }): Promise<{ success: boolean; recordings?: any; error?: string }> {
    try {
      const { data, error } = await supabase.functions.invoke('zoom-api', {
        body: {
          action: 'get_recordings',
          ...params
        },
      });

      if (error) {
        console.error('Error fetching recordings:', error);
        return { success: false, error: error.message };
      }

      return { success: data.success, recordings: data.recordings, error: data.error };
    } catch (error) {
      console.error('Exception in getRecordings:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  static async getMeetingRecordings(meetingId: string): Promise<{ success: boolean; recordings?: any; error?: string }> {
    try {
      const { data, error } = await supabase.functions.invoke('zoom-api', {
        body: {
          action: 'get_meeting_recordings',
          meetingId
        },
      });

      if (error) {
        console.error('Error fetching meeting recordings:', error);
        return { success: false, error: error.message };
      }

      return { success: data.success, recordings: data.recordings, error: data.error };
    } catch (error) {
      console.error('Exception in getMeetingRecordings:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  static async syncAllRecordings(): Promise<{ success: boolean; syncedCount?: number; error?: string }> {
    try {
      const { data, error } = await supabase.functions.invoke('zoom-api', {
        body: {
          action: 'sync_recordings'
        },
      });

      if (error) {
        console.error('Error syncing recordings:', error);
        return { success: false, error: error.message };
      }

      return { 
        success: data.success, 
        syncedCount: data.syncedCount, 
        error: data.error 
      };
    } catch (error) {
      console.error('Exception in syncAllRecordings:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  // Get recordings from database - using direct query instead of typed table reference
  static async getStoredRecordings(filters?: {
    courseId?: string;
    batchId?: string;
    limit?: number;
    offset?: number;
  }): Promise<any[]> {
    try {
      // Use direct SQL query to avoid TypeScript type issues until types are regenerated
      const { data, error } = await supabase.rpc('get_stored_recordings', {
        p_course_id: filters?.courseId || null,
        p_batch_id: filters?.batchId || null,
        p_limit: filters?.limit || 50,
        p_offset: filters?.offset || 0
      });

      if (error) {
        console.error('Error fetching stored recordings:', error);
        // Fallback to direct query if RPC doesn't exist
        return this.getStoredRecordingsFallback(filters);
      }

      return data || [];
    } catch (error) {
      console.error('Error in getStoredRecordings:', error);
      // Fallback to direct query
      return this.getStoredRecordingsFallback(filters);
    }
  }

  // Fallback method using direct table query
  private static async getStoredRecordingsFallback(filters?: {
    courseId?: string;
    batchId?: string;
    limit?: number;
    offset?: number;
  }): Promise<any[]> {
    try {
      // Direct query using string literal to avoid type checking issues
      const tableName = 'zoom_recordings';
      let queryBuilder = supabase
        .from(tableName as any)
        .select(`
          *,
          batches:batch_id (
            title,
            courses:course_id (
              title
            )
          )
        `)
        .eq('status', 'completed')
        .order('recording_start', { ascending: false });

      if (filters?.courseId) {
        queryBuilder = queryBuilder.eq('course_id', filters.courseId);
      }

      if (filters?.batchId) {
        queryBuilder = queryBuilder.eq('batch_id', filters.batchId);
      }

      if (filters?.limit) {
        queryBuilder = queryBuilder.limit(filters.limit);
      }

      if (filters?.offset) {
        queryBuilder = queryBuilder.range(
          filters.offset, 
          (filters.offset + (filters.limit || 10)) - 1
        );
      }

      const { data, error } = await queryBuilder;

      if (error) {
        console.error('Error in fallback recordings query:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('Error in getStoredRecordingsFallback:', error);
      return [];
    }
  }
}
