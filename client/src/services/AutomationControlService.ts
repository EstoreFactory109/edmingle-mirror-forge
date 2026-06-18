import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { fetchWithCredentials, getAccessToken } from '@/lib/utils';

export interface AutomationSettingEntry {
  key: string;
  label: string;
  description: string;
  enabled: boolean;
}

interface ApiResult<T> {
  success: boolean;
  status: number;
  message: string;
  data?: T;
}

class AutomationControlService {
  private static getAuthHeaders(): HeadersInit {
    const token = getAccessToken();
    return {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    };
  }

  static async getSettings(): Promise<ApiResult<{ settings: AutomationSettingEntry[] }>> {
    try {
      const response = await fetchWithCredentials(
        `${API_BASE_URL}${API_ENDPOINTS.automationControl.getAll}`,
        { method: 'GET', headers: this.getAuthHeaders() }
      );
      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Settings fetched' : 'Failed to fetch settings'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error fetching automation settings:', error);
      return { success: false, status: 500, message: 'An error occurred while fetching automation settings' };
    }
  }

  static async updateSetting(
    key: string,
    enabled: boolean
  ): Promise<ApiResult<{ settings: AutomationSettingEntry[] }>> {
    try {
      const response = await fetchWithCredentials(
        `${API_BASE_URL}${API_ENDPOINTS.automationControl.update}`,
        { method: 'PATCH', headers: this.getAuthHeaders(), body: JSON.stringify({ key, enabled }) }
      );
      const result = await response.json();
      return {
        success: response.ok,
        status: response.status,
        message: result.message || (response.ok ? 'Setting updated' : 'Failed to update setting'),
        data: result.data,
      };
    } catch (error) {
      console.error('Error updating automation setting:', error);
      return { success: false, status: 500, message: 'An error occurred while updating the automation setting' };
    }
  }
}

export default AutomationControlService;
