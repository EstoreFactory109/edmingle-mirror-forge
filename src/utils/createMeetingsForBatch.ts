
import { ZoomMeetingService } from '@/services/ZoomMeetingService';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export const createMeetingsForBatch = async (batchId: string) => {
  try {
    // Get batch details including course information
    const { data: batch, error: batchError } = await supabase
      .from('batches')
      .select(`
        id,
        title,
        start_date,
        end_date,
        schedule,
        course_id,
        courses(
          id,
          title
        )
      `)
      .eq('id', batchId)
      .single();

    if (batchError) {
      console.error('Error fetching batch:', batchError);
      return false;
    }

    if (!batch) {
      console.error('Batch not found');
      return false;
    }

    // Parse schedule - assuming it's in format like "Fri - 6:00 PM to 7:00 PM"
    const schedule = ZoomMeetingService.parseScheduleString(batch.schedule || 'Fri');
    
    if (schedule.days.length === 0) {
      console.error('No valid days found in schedule');
      return false;
    }

    // Create meeting title
    const meetingTitle = batch.title || 'Live Class';

    // Calculate start date (use batch start date or next occurrence of the scheduled day)
    let startDate = new Date(batch.start_date);
    
    // If start date is in the past, use today or next occurrence
    const today = new Date();
    if (startDate < today) {
      startDate = today;
    }

    // Set time to 6:00 PM IST (18:30 UTC)
    startDate.setUTCHours(13, 0, 0, 0); // 6:30 PM IST = 13:00 UTC

    // End date - use batch end date or 2 months from start
    let endDate = new Date(batch.end_date);
    if (!batch.end_date || endDate <= startDate) {
      endDate = new Date(startDate);
      endDate.setMonth(endDate.getMonth() + 2);
    }

    console.log('Creating meetings for batch:', {
      batchId,
      courseId: batch.course_id,
      title: meetingTitle,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      days: schedule.days
    });

    // Create recurring meetings with both batch and course information
    const result = await ZoomMeetingService.createRecurringMeeting({
      batchId,
      courseId: batch.course_id, // Include course ID
      title: meetingTitle,
      startDate: startDate.toISOString(),
      duration: 60,
      schedule: {
        days: schedule.days,
        endDate: endDate.toISOString()
      }
    });

    if (result.success) {
      toast.success(`Successfully created meetings for ${batch.title}`);
      return true;
    } else {
      console.error('Failed to create meetings:', result.error);
      toast.error(`Failed to create meetings: ${result.error}`);
      return false;
    }
  } catch (error) {
    console.error('Error in createMeetingsForBatch:', error);
    toast.error('An error occurred while creating meetings');
    return false;
  }
};
