import { API_BASE_URL } from '@/lib/api-config';
import { fetchWithCredentials } from '@/lib/utils';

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
}

export interface RecordingsResponse {
  success: boolean;
  status: number;
  message: string;
  data: {
    recordings: Recording[];
    totalCount: number;
    currentPage: number;
    totalPages: number;
  };
}

class RecordingsService {
  private static getAuthHeaders() {
    return {
      'Content-Type': 'application/json',
    };
  }

  static async getStudentRecordings(page: number = 1, limit: number = 50): Promise<RecordingsResponse> {
    try {
      const response = await fetchWithCredentials(
        `${API_BASE_URL}/recording/student?page=${page}&limit=${limit}`,
        {
          method: 'GET',
          headers: this.getAuthHeaders(),
        }
      );

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Recordings retrieved successfully' : 'Failed to retrieve recordings'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error fetching student recordings:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while fetching recordings',
        data: {
          recordings: [],
          totalCount: 0,
          currentPage: 1,
          totalPages: 0,
        },
      };
    }
  }
}

export default RecordingsService;
