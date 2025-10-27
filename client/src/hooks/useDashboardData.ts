import { useQuery } from '@tanstack/react-query';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';

// Hook for fetching dashboard statistics
export const useDashboardStats = () => {
  return useQuery({
    queryKey: ['dashboardStats'],
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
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
      const token = localStorage.getItem('authToken');
      const url = new URL(`${API_BASE_URL}${API_ENDPOINTS.dashboard.getRecentActivity}`);
      url.searchParams.append('limit', limit.toString());

      console.log('Fetching recent activity from:', url.toString());

      const response = await fetch(url.toString(), {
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
