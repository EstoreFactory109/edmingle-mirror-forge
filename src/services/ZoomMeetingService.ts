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
      
      // Extract time from schedule string to set correct start time
      const { days, times } = this.parseScheduleString(params.schedule.stringValue || "");
      console.log("Parsed schedule - Days:", days, "Times:", times);
      
      let startTime = params.startDate;
      if (times && times.length > 0 && times[0]) {
        // Try to extract the correct time from the schedule
        try {
          const date = new Date(params.startDate);
          const timeParts = times[0].match(/(\d+):(\d+)\s*(AM|PM)/i);
          
          if (timeParts) {
            let hours = parseInt(timeParts[1]);
            const minutes = parseInt(timeParts[2]);
            const ampm = timeParts[3].toUpperCase();
            
            if (ampm === 'PM' && hours < 12) hours += 12;
            if (ampm === 'AM' && hours === 12) hours = 0;
            
            date.setHours(hours, minutes, 0, 0);
            startTime = date.toISOString();
            console.log("Adjusted start time based on schedule:", startTime);
          }
        } catch (timeError) {
          console.error("Error parsing time from schedule:", timeError);
          // Continue with original startDate if there's an error
        }
      }
      
      // Ensure we have valid day numbers
      const dayNumbers = days && days.length > 0 ? days : (params.schedule.days || []);
      
      console.log("Final day numbers to be used:", dayNumbers);
      
      const apiParams = {
        batchId: params.batchId,
        title: params.title,
        startDate: startTime,
        schedule: {
          days: dayNumbers,
          endDate: params.schedule.endDate
        },
        duration: params.duration || 60,
        setupZoom: true
      };
      
      console.log('Sending Zoom meeting API params:', JSON.stringify(apiParams));
      
      const response = await supabase.functions.invoke('zoom-api', {
        body: {
          action: 'create_recurring_meeting',
          data: apiParams
        }
      });
      
      // Enhanced error handling
      if (response.error) {
        console.error('Error from Zoom API:', response.error);
        let errorMessage = response.error.message || 'Unknown Zoom API error';
        
        if (response.error.details) {
          console.error('Error details:', response.error.details);
          errorMessage += ` - Details: ${JSON.stringify(response.error.details)}`;
        }
        
        throw new Error(errorMessage);
      }
      
      console.log('Successful Zoom API response:', JSON.stringify(response.data));
      return response.data;
    } catch (error) {
      console.error('Error creating recurring meeting:', error);
      throw error;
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
      if (!scheduleString) {
        return { days: [], times: [] };
      }
      
      const parts = scheduleString.split('-').map(s => s.trim());
      if (parts.length < 2) {
        return { days: [], times: [] };
      }
      
      const daysString = parts[0];
      const timeString = parts[1];
      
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
        .map(day => {
          // Handle different format variations
          for (const [key, value] of Object.entries(dayAbbreviations)) {
            if (day.includes(key)) return value;
          }
          return null;
        })
        .filter(day => day !== null) as number[];
      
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