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
  setupZoom?: boolean; // Add explicit flag for Zoom setup
}

export const ZoomMeetingService = {
  async createRecurringMeeting(params: CreateRecurringMeetingParams): Promise<any> {
    try {
      // Check if setupZoom is explicitly set to true, otherwise skip Zoom meeting creation
      if (params.setupZoom !== true) {
        console.log('Zoom setup not requested, skipping Zoom meeting creation');
        return { success: false, message: "Zoom setup not requested" };
      }

      console.log('Creating recurring Zoom meeting with params:', JSON.stringify(params));
      
      // First check if Zoom integration is active
      const { data: zoomConfig, error: configError } = await supabase
        .from('zoom_integration')
        .select('*')
        .eq('active', true)
        .maybeSingle();
        
      if (configError) {
        console.error('Error checking Zoom integration:', configError);
        throw new Error('Error checking Zoom integration settings');
      }
      
      if (!zoomConfig) {
        console.error('Zoom integration is not active or not configured');
        throw new Error('Zoom integration is not active or not configured');
      }
      
      // Make sure dates are in proper format
      const formattedStartDate = new Date(params.startDate).toISOString();
      const formattedEndDate = new Date(params.schedule.endDate).toISOString();
      
      const updatedParams = {
        ...params,
        startDate: formattedStartDate,
        schedule: {
          ...params.schedule,
          endDate: formattedEndDate
        }
      };
      
      console.log('Sending formatted Zoom meeting params:', JSON.stringify(updatedParams));
      
      const response = await supabase.functions.invoke('zoom-api', {
        body: {
          action: 'create_recurring_meeting',
          data: updatedParams
        }
      });
      
      console.log('Zoom API response:', JSON.stringify(response));
      
      if (response.error) {
        console.error('Error from Zoom API:', response.error);
        throw new Error(response.error.message || 'Unknown error from Zoom API');
      }
      
      return response.data;
    } catch (error) {
      console.error('Error creating recurring meeting:', error);
      // Include more details in the error message
      throw new Error(`Failed to create Zoom meeting: ${error.message || 'Unknown error'}`);
    }
  },
  
  async getBatchMeetings(batchId: string): Promise<ZoomMeeting[]> {
    try {
      console.log('Getting meetings for batch:', batchId);
      
      const response = await supabase.functions.invoke('zoom-api', {
        body: {
          action: 'get_meetings',
          data: { batchId }
        }
      });
      
      if (response.error) {
        console.error('Error getting batch meetings:', response.error);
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
      console.log("Parsing schedule string:", scheduleString);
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
      
      console.log("Parsed days:", days);
      
      // Parse times (e.g., "7:00 PM to 9:00 PM")
      const times = timeString ? 
        timeString.split('to').map(t => t.trim()) : 
        [];
      
      console.log("Parsed times:", times);
      
      return { days, times };
    } catch (error) {
      console.error('Error parsing schedule string:', error);
      return { days: [], times: [] };
    }
  }
};