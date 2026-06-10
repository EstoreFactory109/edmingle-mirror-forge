import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { fetchWithCredentials, getAccessToken } from '@/lib/utils';

export interface WhatsappLogEntry {
  _id: string;
  phone: string;
  userName?: string | null;
  userEmail?: string | null;
  template?: string;
  success: boolean;
  requestId?: string | null;
  error?: string | null;
  createdAt?: string;
}

export interface WhatsappLogResponse {
  logs: WhatsappLogEntry[];
  summary: { total: number; sent: number; failed: number };
  pagination: { page: number; limit: number; totalItems: number; totalPages: number };
}

interface ApiResult<T> {
  success: boolean;
  status: number;
  message: string;
  data?: T;
}

class WhatsappLogService {
  private static getAuthHeaders(): HeadersInit {
    const token = getAccessToken();
    return {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    };
  }

  static async getLogs(
    page = 1,
    limit = 50,
    status: 'all' | 'sent' | 'failed' = 'all'
  ): Promise<ApiResult<WhatsappLogResponse>> {
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (status !== 'all') params.set('status', status);

      const response = await fetchWithCredentials(
        `${API_BASE_URL}${API_ENDPOINTS.whatsappLogs.getAll}?${params.toString()}`,
        { method: 'GET', headers: this.getAuthHeaders() }
      );
      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Logs fetched' : 'Failed to fetch logs'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error fetching WhatsApp logs:', error);
      return { success: false, status: 500, message: 'An error occurred while fetching WhatsApp logs' };
    }
  }
}

export default WhatsappLogService;
