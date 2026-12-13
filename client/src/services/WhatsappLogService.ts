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
  /** The real outcome from MSG91's delivery reports; "accepted" until one arrives. */
  status?: WhatsappLogStatus;
  status_at?: string | null;
  failure_code?: string | null;
  failure_reason?: string | null;
  /** The failure in plain words. */
  failureSimple?: string | null;
  /** Class links only. */
  context?: { kind: 'class_link'; course?: string; class_time?: string; link?: string } | null;
  attempt?: number;
  failure_outcome?: string | null;
  support_alerted_at?: string | null;
  manual_retry_at?: string | null;
  /** A class link (any status) whose message is stored, not yet retried by hand. */
  canRetry?: boolean;
}

export type WhatsappLogStatus = 'accepted' | 'sent' | 'delivered' | 'read' | 'failed';
export type WhatsappLogFilter = 'all' | 'delivered' | 'pending' | 'failed';

export interface WhatsappLogResponse {
  logs: WhatsappLogEntry[];
  summary: { total: number; delivered: number; pending: number; failed: number };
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
    status: WhatsappLogFilter = 'all'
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

  /** Re-sends a failed class link now. */
  static async retry(id: string): Promise<ApiResult<null>> {
    try {
      const response = await fetchWithCredentials(
        `${API_BASE_URL}${API_ENDPOINTS.whatsappLogs.retry(id)}`,
        { method: 'POST', headers: this.getAuthHeaders() }
      );
      const result = await response.json().catch(() => ({}));
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Sent again' : 'Could not retry'),
      };
    } catch (error) {
      console.error('Error retrying WhatsApp message:', error);
      return { success: false, status: 500, message: 'An error occurred while retrying the message' };
    }
  }
}

export default WhatsappLogService;
