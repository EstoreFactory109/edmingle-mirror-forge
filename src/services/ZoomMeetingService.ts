
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";

export interface ZoomMeeting {
  id: string;
  batch_id: string;
  meeting_id: string;
  recurring_meeting_id?: string;
  topic: string;
  start_time: string;
  duration: number;
  join_url?: string;
  start_url?: string;
  password?: string;
  status: string;
}

interface CreateRecurringMeetingParams {
  batchId: string;
  title: string;
  startDate: string;
  schedule: {
    days: number[];  // 1-7 for Monday-Sunday
    endDate: string;
  };
  duration?: number;
}

export const ZoomMeetingService = {
  async createRecurringMeeting(params: CreateRecurringMeetingParams): Promise<any> {
    try {
      const response = await supabase.functions.invoke('zoom-api', {
        body: {
          action: 'create_recurring_meeting',
          data: params
        }
      });
      
      if (response.error) {
        throw new Error(response.error.message);
      }
      
      return response.data;
    } catch (error) {
      console.error('Error creating recurring meeting:', error);
      throw error;
    }
  },
  
  async getBatchMeetings(batchId: string): Promise<ZoomMeeting[]> {
    try {
      const response = await supabase.functions.invoke('zoom-api', {
        body: {
          action: 'get_meetings',
          data: { batchId }
        }
      });
      
      if (response.error) {
        throw new Error(response.error.message);
      }
      
      return response.data.meetings || [];
    } catch (error) {
      console.error('Error fetching batch meetings:', error);
      throw error;
    }
  },
  
  mapWeekdaysToNumbers(weekdays: string): number[] {
    const days: Record<string, number> = {
      'monday': 1,
      'tuesday': 2,
      'wednesday': 3,
      'thursday': 4,
      'friday': 5,
      'saturday': 6,
      'sunday': 7
    };
    
    return weekdays
      .toLowerCase()
      .split(',')
      .map(day => day.trim())
      .filter(day => days[day])
      .map(day => days[day]);
  },
  
  formatZoomDate(date: Date): string {
    return format(date, "yyyy-MM-dd'T'HH:mm:ss");
  },
  
  parseScheduleString(scheduleString: string): { days: number[], times: string[] } {
    // Example: "Mon, Wed, Fri - 7:00 PM to 9:00 PM"
    try {
      const [daysString, timeString] = scheduleString.split('-').map(s => s.trim());
      
      // Parse days
      const dayAbbreviations: Record<string, number> = {
        'mon': 1, 'monday': 1,
        'tue': 2, 'tuesday': 2, 
        'wed': 3, 'wednesday': 3,
        'thu': 4, 'thursday': 4,
        'fri': 5, 'friday': 5,
        'sat': 6, 'saturday': 6,
        'sun': 7, 'sunday': 7
      };
      
      const days = daysString
        .toLowerCase()
        .split(',')
        .map(day => day.trim())
        .map(day => dayAbbreviations[day])
        .filter(day => day);
      
      // Parse times (e.g., "7:00 PM to 9:00 PM")
      const times = timeString ? 
        timeString.split('to').map(t => t.trim()) : 
        [];
      
      return { days, times };
    } catch (error) {
      console.error('Error parsing schedule string:', error);
      return { days: [], times: [] };
    }
  }
};
