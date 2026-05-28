import { useQuery } from '@tanstack/react-query';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';

// Hook for fetching dashboard statistics
export const useDashboardStats = () => {
  return useQuery({
    queryKey: ['dashboardStats'],
    queryFn: async () => {
      const token = getAccessToken();
      const url = `${API_BASE_URL}${API_ENDPOINTS.dashboard.getStats}`;

      console.log('Fetching dashboard stats from:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      console.log('Dashboard stats API response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Dashboard stats API error:', errorData);
        throw new Error(errorData.message || 'Failed to fetch dashboard statistics');
      }

      const data = await response.json();
      console.log('Dashboard stats API response data:', data);
      return data.data;
    }
  });
};

// Hook for fetching recent activity
export const useRecentActivity = (limit: number = 10) => {
  return useQuery({
    queryKey: ['recentActivity', limit],
    queryFn: async () => {
      const token = getAccessToken();
      // Handle both relative and absolute URLs
      const baseUrl = `${API_BASE_URL}${API_ENDPOINTS.dashboard.getRecentActivity}`;
      let url: string;
      
      if (API_BASE_URL.startsWith('http://') || API_BASE_URL.startsWith('https://')) {
        // Absolute URL - use URL constructor
        const urlObj = new URL(baseUrl);
        urlObj.searchParams.append('limit', limit.toString());
        url = urlObj.toString();
      } else {
        // Relative URL - use string concatenation
        const params = new URLSearchParams();
        params.append('limit', limit.toString());
        url = `${baseUrl}?${params.toString()}`;
      }

      console.log('Fetching recent activity from:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      console.log('Recent activity API response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Recent activity API error:', errorData);
        throw new Error(errorData.message || 'Failed to fetch recent activity');
      }

      const data = await response.json();
      console.log('Recent activity API response data:', data);
      return data.data;
    }
  });
};

// Hook for fetching the permanent Demo Class meeting (start URL for admin)
export const useDemoClassMeeting = () => {
  return useQuery({
    queryKey: ['demoClassMeeting'],
    queryFn: async () => {
      const token = getAccessToken();
      const url = `${API_BASE_URL}${API_ENDPOINTS.dashboard.getDemoClassMeeting}`;

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      if (!response.ok) {
        return null;
      }

      const data = await response.json();
      return data.data as {
        topic: string;
        meeting_id: string;
        start_url: string;
        join_url: string;
        status: string;
      };
    },
    retry: false,
  });
};
