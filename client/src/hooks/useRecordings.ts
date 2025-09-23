
import { useState, useEffect } from 'react';
import { ZoomMeetingService } from '@/services/ZoomMeetingService';
import { toast } from 'sonner';

export interface Recording {
  id: string;
  meeting_id: string;
  batch_id?: string;
  course_id?: string;
  recording_id: string;
  file_type: string;
  file_size?: number;
  download_url: string;
  play_url?: string;
  recording_start: string;
  recording_end: string;
  duration?: number;
  topic: string;
  status: string;
  created_at: string;
  batches?: {
    title: string;
    courses?: {
      title: string;
    };
  };
}

interface UseRecordingsOptions {
  courseId?: string;
  batchId?: string;
  autoSync?: boolean;
}

export const useRecordings = (options: UseRecordingsOptions = {}) => {
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchRecordings = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const data = await ZoomMeetingService.getStoredRecordings({
        courseId: options.courseId,
        batchId: options.batchId,
        limit: 50
      });
      
      setRecordings(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch recordings';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const syncRecordings = async () => {
    try {
      setSyncing(true);
      setError(null);
      
      const result = await ZoomMeetingService.syncAllRecordings();
      
      if (result.success) {
        toast.success(`Synced ${result.syncedCount || 0} new recordings`);
        // Refresh the recordings list
        await fetchRecordings();
      } else {
        throw new Error(result.error || 'Failed to sync recordings');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to sync recordings';
      setError(message);
      toast.error(message);
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    fetchRecordings();
    
    // Auto-sync if enabled
    if (options.autoSync) {
      syncRecordings();
    }
  }, [options.courseId, options.batchId]);

  return {
    recordings,
    loading,
    syncing,
    error,
    refetch: fetchRecordings,
    syncRecordings
  };
};
