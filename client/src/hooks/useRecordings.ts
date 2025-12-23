
import { useState, useEffect } from 'react';
import RecordingsService from '@/services/RecordingsService';
import { toast } from 'sonner';

export interface Recording {
  _id: string;
  courseName: string;
  batchName: string;
  batchTiming: string;
  recordingLink: string;
  meetingPassword?: string;
  trainerName: string;
  startDate: string;
  endDate: string;
  createdAt: string;
  recordedAt?: string;
  expiresAt?: string;
  isExpired?: boolean;
}

interface UseRecordingsOptions {
  courseId?: string;
  batchId?: string;
  batchIds?: string[]; // For multiple batches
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
      
      const response = await RecordingsService.getStudentRecordings(1, 50);
      
      if (response.success) {
        setRecordings(response.data.recordings);
      } else {
        throw new Error(response.message);
      }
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
      
      // For now, just refresh the recordings list
      // In the future, this could trigger a sync process on the server
      await fetchRecordings();
      toast.success('Recordings refreshed');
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
  }, [options.courseId, options.batchId, options.batchIds]);

  return {
    recordings,
    loading,
    syncing,
    error,
    refetch: fetchRecordings,
    syncRecordings
  };
};
