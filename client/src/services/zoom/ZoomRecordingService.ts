
import { supabase } from '@/integrations/supabase/client';

export class ZoomRecordingService {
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

  static async getStoredRecordings(filters?: {
    courseId?: string;
    batchId?: string;
    batchIds?: string[];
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

      if (filters?.batchIds && filters.batchIds.length > 0) {
        queryBuilder = queryBuilder.in('batch_id', filters.batchIds);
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
        console.error('Error fetching stored recordings:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('Error in getStoredRecordings:', error);
      return [];
    }
  }
}
