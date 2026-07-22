import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import BatchService, { 
  Batch, 
  BatchSchedule, 
  CreateBatchRequest, 
  UpdateBatchRequest, 
  CreateBatchScheduleRequest, 
  UpdateBatchScheduleRequest 
} from '@/services/BatchService';

export const useBatchOperations = () => {
  const [loading, setLoading] = useState(false);

  // Batch operations
  const createBatch = useCallback(async (batchData: CreateBatchRequest): Promise<Batch | null> => {
    setLoading(true);
    try {
      const response = await BatchService.createBatch(batchData);
      if (response.success) {
        toast.success(response.message);
        return response.data || null;
      } else {
        toast.error(response.message);
        return null;
      }
    } catch (error) {
      console.error('Error creating batch:', error);
      toast.error('Failed to create batch');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const updateBatch = useCallback(async (id: string, batchData: UpdateBatchRequest): Promise<Batch | null> => {
    setLoading(true);
    try {
      const response = await BatchService.updateBatch(id, batchData);
      if (response.success) {
        toast.success(response.message);
        return response.data || null;
      } else {
        toast.error(response.message);
        return null;
      }
    } catch (error) {
      console.error('Error updating batch:', error);
      toast.error('Failed to update batch');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const deleteBatch = useCallback(async (id: string): Promise<boolean> => {
    setLoading(true);
    try {
      const response = await BatchService.deleteBatch(id);
      if (response.success) {
        toast.success(response.message);
        return true;
      } else {
        toast.error(response.message);
        return false;
      }
    } catch (error) {
      console.error('Error deleting batch:', error);
      toast.error('Failed to delete batch');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const getBatchById = useCallback(async (id: string): Promise<Batch | null> => {
    setLoading(true);
    try {
      const response = await BatchService.getBatchById(id);
      if (response.success) {
        return response.data || null;
      } else {
        toast.error(response.message);
        return null;
      }
    } catch (error) {
      console.error('Error fetching batch:', error);
      toast.error('Failed to fetch batch');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const getAllBatches = useCallback(async (): Promise<Batch[]> => {
    setLoading(true);
    try {
      const response = await BatchService.getAllBatches();
      console.log('getAllBatches response:', response);
      if (response.success) {
        return response.data || [];
      } else {
        toast.error(response.message);
        return [];
      }
    } catch (error) {
      console.error('Error fetching batches:', error);
      toast.error('Failed to fetch batches');
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  const getBatchesByCourseId = useCallback(async (courseId: string): Promise<Batch[]> => {
    setLoading(true);
    try {
      const response = await BatchService.getBatchesByCourseId(courseId);
      if (response.success) {
        return response.data || [];
      } else {
        toast.error(response.message);
        return [];
      }
    } catch (error) {
      console.error('Error fetching batches by course:', error);
      toast.error('Failed to fetch batches');
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  // Batch Schedule operations
  const createBatchSchedule = useCallback(async (scheduleData: CreateBatchScheduleRequest): Promise<BatchSchedule | null> => {
    setLoading(true);
    try {
      console.log("DEBUG: useBatchOperations - Creating schedule with data:", scheduleData);
      const response = await BatchService.createBatchSchedule(scheduleData);
      console.log("DEBUG: useBatchOperations - Service response:", response);
      
      if (response.success) {
        toast.success(response.message);
        return response.data || null;
      } else {
        console.log("DEBUG: useBatchOperations - Request failed:", response.message);
        toast.error(response.message);
        return null;
      }
    } catch (error) {
      console.error('Error creating batch schedule:', error);
      toast.error('Failed to create batch schedule');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const createBatchSchedules = useCallback(async (
    schedules: CreateBatchScheduleRequest[]
  ): Promise<{ successCount: number; failures: Array<{ day_of_week: number; message: string }> }> => {
    const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    setLoading(true);
    try {
      const results = await BatchService.createBatchSchedules(schedules);
      const successCount = results.filter(r => r.success).length;
      const failures = results
        .filter(r => !r.success)
        .map(r => ({ day_of_week: r.day_of_week, message: r.message }));

      if (failures.length === 0) {
        toast.success(`${successCount} schedule${successCount === 1 ? '' : 's'} created successfully`);
      } else if (successCount === 0) {
        toast.error(`Could not create schedules: ${failures.map(f => `${DAY_NAMES[f.day_of_week] ?? f.day_of_week} (${f.message})`).join('; ')}`);
      } else {
        toast.warning(`${successCount} created, ${failures.length} skipped: ${failures.map(f => `${DAY_NAMES[f.day_of_week] ?? f.day_of_week} (${f.message})`).join('; ')}`);
      }

      return { successCount, failures };
    } catch (error) {
      console.error('Error creating batch schedules:', error);
      toast.error('Failed to create batch schedules');
      return { successCount: 0, failures: schedules.map(s => ({ day_of_week: s.day_of_week, message: 'Network error' })) };
    } finally {
      setLoading(false);
    }
  }, []);

  const updateBatchSchedule = useCallback(async (id: string, scheduleData: UpdateBatchScheduleRequest): Promise<BatchSchedule | null> => {
    setLoading(true);
    try {
      const response = await BatchService.updateBatchSchedule(id, scheduleData);
      if (response.success) {
        toast.success(response.message);
        return response.data || null;
      } else {
        toast.error(response.message);
        return null;
      }
    } catch (error) {
      console.error('Error updating batch schedule:', error);
      toast.error('Failed to update batch schedule');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const deleteBatchSchedule = useCallback(async (id: string): Promise<boolean> => {
    setLoading(true);
    try {
      const response = await BatchService.deleteBatchSchedule(id);
      if (response.success) {
        toast.success(response.message);
        return true;
      } else {
        toast.error(response.message);
        return false;
      }
    } catch (error) {
      console.error('Error deleting batch schedule:', error);
      toast.error('Failed to delete batch schedule');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const getBatchScheduleById = useCallback(async (id: string): Promise<BatchSchedule | null> => {
    setLoading(true);
    try {
      const response = await BatchService.getBatchScheduleById(id);
      if (response.success) {
        return response.data || null;
      } else {
        toast.error(response.message);
        return null;
      }
    } catch (error) {
      console.error('Error fetching batch schedule:', error);
      toast.error('Failed to fetch batch schedule');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const getAllBatchSchedules = useCallback(async (): Promise<BatchSchedule[]> => {
    setLoading(true);
    try {
      const response = await BatchService.getAllBatchSchedules();
      if (response.success) {
        return response.data || [];
      } else {
        toast.error(response.message);
        return [];
      }
    } catch (error) {
      console.error('Error fetching batch schedules:', error);
      toast.error('Failed to fetch batch schedules');
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  const getBatchSchedulesByBatchId = useCallback(async (batchId: string): Promise<BatchSchedule[]> => {
    setLoading(true);
    try {
      const response = await BatchService.getBatchSchedulesByBatchId(batchId);
      if (response.success) {
        return response.data || [];
      } else {
        toast.error(response.message);
        return [];
      }
    } catch (error) {
      console.error('Error fetching batch schedules by batch:', error);
      toast.error('Failed to fetch batch schedules');
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    loading,
    // Batch operations
    createBatch,
    updateBatch,
    deleteBatch,
    getBatchById,
    getAllBatches,
    getBatchesByCourseId,
    // Batch Schedule operations
    createBatchSchedule,
    createBatchSchedules,
    updateBatchSchedule,
    deleteBatchSchedule,
    getBatchScheduleById,
    getAllBatchSchedules,
    getBatchSchedulesByBatchId,
  };
};
