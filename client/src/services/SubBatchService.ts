import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { fetchWithCredentials } from '@/lib/utils';

// Types for subBatch operations
export interface SubBatch {
  id?: string;
  _id?: string; // MongoDB ObjectId
  batchId: string | any; // Can be string or populated object
  startDate: string | Date;
  endDate: string | Date;
  studentId: string[] | any[]; // Array of student IDs or populated student objects
  schedule?: Array<{
    _id?: string;
    id?: string;
    day_of_week: number;
    start_time: string;
    end_time: string;
    emailforTheMeeting?: string;
  }> | string[]; // Array of schedule objects or IDs
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateSubBatchRequest {
  batchId: string;
  startDate: string;
  endDate: string;
  studentId?: string[];
}

export interface UpdateSubBatchRequest {
  batchId?: string;
  startDate?: string;
  endDate?: string;
  studentId?: string[];
}

export interface ApiResponse<T> {
  success: boolean;
  status: number;
  message?: string;
  data?: T;
}

class SubBatchService {
  private static getAuthHeaders(): HeadersInit {
    const token = localStorage.getItem('authToken');
    return {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    };
  }

  // SubBatch CRUD Operations
  static async createSubBatch(subBatchData: CreateSubBatchRequest): Promise<ApiResponse<SubBatch>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.subBatch.create}`, {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(subBatchData),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'SubBatch created successfully' : 'Failed to create subBatch'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error creating subBatch:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while creating subBatch',
      };
    }
  }

  static async getSubBatchById(id: string): Promise<ApiResponse<SubBatch>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.subBatch.getById}/${id}`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'SubBatch retrieved successfully' : 'Failed to retrieve subBatch'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error fetching subBatch:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while fetching subBatch',
      };
    }
  }

  static async getAllSubBatches(): Promise<ApiResponse<SubBatch[]>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.subBatch.getAll}`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'SubBatches retrieved successfully' : 'Failed to retrieve subBatches'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error fetching subBatches:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while fetching subBatches',
      };
    }
  }

  static async getSubBatchesByBatchId(batchId: string): Promise<ApiResponse<SubBatch[]>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.subBatch.getByBatchId}/${batchId}`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'SubBatches retrieved successfully' : 'Failed to retrieve subBatches'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error fetching subBatches by batchId:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while fetching subBatches',
      };
    }
  }

  static async updateSubBatch(id: string, subBatchData: UpdateSubBatchRequest): Promise<ApiResponse<SubBatch>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.subBatch.update}/${id}`, {
        method: 'PUT',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(subBatchData),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'SubBatch updated successfully' : 'Failed to update subBatch'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error updating subBatch:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while updating subBatch',
      };
    }
  }

  static async deleteSubBatch(id: string): Promise<ApiResponse<void>> {
    try {
      const response = await fetchWithCredentials(`${API_BASE_URL}${API_ENDPOINTS.subBatch.delete}/${id}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders(),
      });

      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'SubBatch deleted successfully' : 'Failed to delete subBatch'),
      };
    } catch (error) {
      console.error('Error deleting subBatch:', error);
      return {
        success: false,
        status: 500,
        message: 'Network error occurred while deleting subBatch',
      };
    }
  }
}

export default SubBatchService;

