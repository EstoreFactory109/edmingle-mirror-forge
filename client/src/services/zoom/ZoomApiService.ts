
import { supabase } from '@/integrations/supabase/client';

export interface ZoomMeetingDetails {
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

export class ZoomApiService {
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

  static async deleteMeeting(meetingId: string): Promise<boolean> {
    try {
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
}
