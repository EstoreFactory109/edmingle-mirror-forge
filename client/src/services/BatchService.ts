import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { fetchWithCredentials, getAccessToken } from '@/lib/utils';

export type CourseType = 'live' | 'video' | 'webinar';

/**
 * What a schedule's `webinar_link` points at:
 *   'single'   -> the webinar itself (a WebinarJam registration URL)
 *   'multiple' -> a page listing several webinar links for that slot
 * The two sit under different base URLs, so each uses its own WhatsApp template.
 */
export type WebinarLinkMode = 'single' | 'multiple';

// Types for batch operations
export interface Batch {
  id?: string;
  _id?: string; // MongoDB ObjectId
  title: string;
  course_id: string | any; // Can be string or populated object
  start_date: string;
  end_date: string;
  max_students: number;
  trainer_id?: string | any; // Can be string or populated object
  description?: string;
  status?: 'upcoming' | 'ongoing' | 'completed';
  created_at?: string;
  updated_at?: string;
  schedule?: Array<{
    _id: string;
    day_of_week: number;
    start_time: string;
    end_time: string;
    webinar_link?: string;
    webinar_link_mode?: WebinarLinkMode;
    trial_webinar_link?: string;
    trial_webinar_link_mode?: WebinarLinkMode;
  }>; // Populated schedule data
  students?: string[] | any[]; // Array of student IDs or populated student objects
}

export interface BatchSchedule {
  id?: string;
  _id?: string; // MongoDB ObjectId
  batch_id: string;
  day_of_week: number; // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  start_time: string; // HH:MM format
  end_time: string; // HH:MM format
  webinar_link?: string;
  webinar_link_mode?: WebinarLinkMode;
  trial_webinar_link?: string;
  trial_webinar_link_mode?: WebinarLinkMode;
  emailforTheMeeting?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CreateBatchRequest {
  title: string;
  course_id: string;
  start_date: string;
  end_date: string;
  max_students: number;
  trainer_id?: string;
  description?: string;
}

export interface UpdateBatchRequest {
  title?: string;
  course_id?: string;
  start_date?: string;
  end_date?: string;
  max_students?: number;
  trainer_id?: string;
  description?: string;
}

export interface CreateBatchScheduleRequest {
  batch_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  webinar_link?: string;
  webinar_link_mode?: WebinarLinkMode;
  trial_webinar_link?: string;
  trial_webinar_link_mode?: WebinarLinkMode;
}

export interface UpdateBatchScheduleRequest {
  batch_id?: string;
  day_of_week?: number;
  start_time?: string;
  end_time?: string;
  webinar_link?: string;
  webinar_link_mode?: WebinarLinkMode;
  trial_webinar_link?: string;
  trial_webinar_link_mode?: WebinarLinkMode;
}

export interface TodaySchedule {
  _id: string;
  batch_id: string;
  batch_title: string;
  course_title: string;
  course_description: string;
  course_type: CourseType | null;
  day_of_week: number;
  day_name: string;
  start_time: string;
  end_time: string;
  webinar_link: string | null;
  webinar_link_mode: WebinarLinkMode;
  trial_webinar_link?: string | null;
  trial_webinar_link_mode?: WebinarLinkMode;
  zoom_join_url: string | null;
  zoom_start_url: string | null;
  zoom_meeting_id: string | null;
  zoom_meeting_password: string | null;
  emailforTheMeeting: string | null;
  batch_start_date: string;
  batch_end_date: string;
}

export interface ApiResponse<T> {
  success: boolean;
  status: number;
  message: string;
  data?: T;
}

class BatchService {
  private static getAuthHeaders(): HeadersInit {
    const token = getAccessToken();
    return {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    };
  }

  // Batch CRUD Operations
  static async createBatch(batchData: CreateBatchRequest): Promise<ApiResponse<Batch>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.batch.create}`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(batchData),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Batch created successfully' : 'Failed to create batch'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error creating batch:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while creating batch',
      };
    }
  }

  static async getBatchById(id: string): Promise<ApiResponse<Batch>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.batch.getById}/${id}`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Batch retrieved successfully' : 'Failed to retrieve batch'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error fetching batch:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while fetching batch',
      };
    }
  }

  static async updateBatch(id: string, batchData: UpdateBatchRequest): Promise<ApiResponse<Batch>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.batch.update}/${id}`, {
        method: 'PUT',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(batchData),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Batch updated successfully' : 'Failed to update batch'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error updating batch:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while updating batch',
      };
    }
  }

  static async deleteBatch(id: string): Promise<ApiResponse<void>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.batch.delete}/${id}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Batch deleted successfully' : 'Failed to delete batch'),
      };
    } catch (error) {
      console.error('Error deleting batch:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while deleting batch',
      };
    }
  }

  static async getAllBatches(): Promise<ApiResponse<Batch[]>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.batch.getAll}`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Batches retrieved successfully' : 'Failed to retrieve batches'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error fetching batches:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while fetching batches',
      };
    }
  }

  static async getBatchesByCourseId(courseId: string): Promise<ApiResponse<Batch[]>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.batch.getByCourseId}/${courseId}`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Batches retrieved successfully' : 'Failed to retrieve batches'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error fetching batches by course:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while fetching batches',
      };
    }
  }

  /**
   * Student self-service: join (or move to) a batch of a course they own.
   *
   * The server derives the student from the token and appends to the roster
   * atomically, so this is safe under concurrent selection. The old flow read
   * the batch, appended locally and PUT the whole roster back through the admin
   * update-batch route — two students picking at once dropped one of them.
   */
  static async joinBatch(batchId: string): Promise<ApiResponse<{ batch: Batch }>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.batch.join}/${batchId}`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Batch selected successfully' : 'Failed to select batch'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error joining batch:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while selecting the batch',
      };
    }
  }

  // Batch Schedule CRUD Operations
  static async createBatchSchedule(scheduleData: CreateBatchScheduleRequest): Promise<ApiResponse<BatchSchedule>> {
    try {
      console.log("DEBUG: BatchService - Creating schedule with data:", scheduleData);
      console.log("DEBUG: BatchService - URL:", `${API_BASE_URL}${API_ENDPOINTS.batchSchedule.create}`);
      console.log("DEBUG: BatchService - Headers:", this.getAuthHeaders());
      
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.batchSchedule.create}`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(scheduleData),
      });

      console.log("DEBUG: BatchService - Response status:", response.status);
      console.log("DEBUG: BatchService - Response ok:", response.ok);

      const result = await response.json();
      console.log("DEBUG: BatchService - Response result:", result);
      
      const apiResponse = {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Batch schedule created successfully' : 'Failed to create batch schedule'),
        data: result.data,
      };
      
      console.log("DEBUG: BatchService - Final API response:", apiResponse);
      return apiResponse;
    } catch (error) {
      console.error('Error creating batch schedule:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while creating batch schedule',
      };
    }
  }

  /**
   * Creates several schedules in one go (e.g. the same time slot on Mon/Wed/Fri),
   * each with its own optional webinar link. This is a thin convenience wrapper
   * over createBatchSchedule — it issues one independent request per day and
   * reports the per-day outcome, so a day that already has a slot (409 from the
   * unique index) is surfaced without aborting the others.
   */
  static async createBatchSchedules(
    schedules: CreateBatchScheduleRequest[]
  ): Promise<Array<{ day_of_week: number; success: boolean; status: number; message: string; data?: BatchSchedule }>> {
    const results: Array<{ day_of_week: number; success: boolean; status: number; message: string; data?: BatchSchedule }> = [];
    for (const schedule of schedules) {
      const response = await this.createBatchSchedule(schedule);
      results.push({
        day_of_week: schedule.day_of_week,
        success: response.success,
        status: response.status,
        message: response.message,
        data: response.data,
      });
    }
    return results;
  }

  static async getBatchScheduleById(id: string): Promise<ApiResponse<BatchSchedule>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.batchSchedule.getById}/${id}`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Batch schedule retrieved successfully' : 'Failed to retrieve batch schedule'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error fetching batch schedule:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while fetching batch schedule',
      };
    }
  }

  static async updateBatchSchedule(id: string, scheduleData: UpdateBatchScheduleRequest): Promise<ApiResponse<BatchSchedule>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.batchSchedule.update}/${id}`, {
        method: 'PUT',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(scheduleData),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Batch schedule updated successfully' : 'Failed to update batch schedule'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error updating batch schedule:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while updating batch schedule',
      };
    }
  }

  static async deleteBatchSchedule(id: string): Promise<ApiResponse<void>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.batchSchedule.delete}/${id}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Batch schedule deleted successfully' : 'Failed to delete batch schedule'),
      };
    } catch (error) {
      console.error('Error deleting batch schedule:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while deleting batch schedule',
      };
    }
  }

  static async getAllBatchSchedules(): Promise<ApiResponse<BatchSchedule[]>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.batchSchedule.getAll}`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Batch schedules retrieved successfully' : 'Failed to retrieve batch schedules'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error fetching batch schedules:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while fetching batch schedules',
      };
    }
  }

  static async getBatchSchedulesByBatchId(batchId: string): Promise<ApiResponse<BatchSchedule[]>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.batchSchedule.getByBatchId}/${batchId}`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Batch schedules retrieved successfully' : 'Failed to retrieve batch schedules'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error fetching batch schedules by batch:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while fetching batch schedules',
      };
    }
  }

  // Get today's schedules
  static async getTodaySchedules(): Promise<ApiResponse<{ schedules: TodaySchedule[] }>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.batch.getTodaySchedules}`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Today\'s schedules fetched successfully' : 'Failed to fetch today\'s schedules'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error fetching today\'s schedules:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while fetching today\'s schedules',
      };
    }
  }

  // Utility methods
  static getDayName(dayOfWeek: number): string {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[dayOfWeek] || 'Unknown';
  }

  static formatTime(time: string): string {
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${displayHour}:${minutes} ${ampm}`;
  }

  static getBatchStatus(startDate: string, endDate: string): 'upcoming' | 'ongoing' | 'completed' {
    const now = new Date();
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (now < start) return 'upcoming';
    if (now > end) return 'completed';
    return 'ongoing';
  }

  // Get finished and ongoing meetings without recordings
  static async getFinishedMeetingsWithoutRecordings(): Promise<ApiResponse<{
    meetings: Array<{
      batchId: string;
      batchTitle: string;
      courseName: string;
      trainerName: string;
      scheduleId: string;
      dayOfWeek: number;
      dayName: string;
      startTime: string;
      endTime: string;
      meetingEndDate: string;
      hoursSinceEnd: number;
      zoomMeetingId: string;
      status: 'ongoing' | 'finished';
      canFetch: boolean;
    }>;
    totalCount: number;
  }>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}/batch/finished-meetings`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Finished meetings retrieved successfully' : 'Failed to retrieve finished meetings'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error fetching finished meetings:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while fetching finished meetings',
      };
    }
  }

  // Manually fetch recording for a batch
  static async manuallyFetchRecording(batchId: string): Promise<ApiResponse<{
    message: string;
    recordingUrl?: string;
  }>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}/batch/fetch-recording/${batchId}`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Recording fetched successfully' : 'Failed to fetch recording'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error fetching recording:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while fetching recording',
      };
    }
  }
}

export default BatchService;
