import { useQuery } from '@tanstack/react-query';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';

// Hook for fetching trainer dashboard statistics
export const useTrainerDashboardStats = () => {
  return useQuery({
    queryKey: ['trainerDashboardStats'],
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      const url = `${API_BASE_URL}${API_ENDPOINTS.trainerDashboard.getStats}`;

      console.log('Fetching trainer dashboard stats from:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      console.log('Trainer dashboard stats API response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Trainer dashboard stats API error:', errorData);
        throw new Error(errorData.message || 'Failed to fetch trainer dashboard stats');
      }

      const data = await response.json();
      console.log('Trainer dashboard stats API response data:', data);
      return data.data;
    }
  });
};

// Hook for fetching trainer's upcoming classes
export const useTrainerUpcomingClasses = (limit: number = 5) => {
  return useQuery({
    queryKey: ['trainerUpcomingClasses', limit],
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      // Handle both relative and absolute URLs
      const baseUrl = `${API_BASE_URL}${API_ENDPOINTS.trainerDashboard.getUpcomingClasses}`;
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

      console.log('Fetching trainer upcoming classes from:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      console.log('Trainer upcoming classes API response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Trainer upcoming classes API error:', errorData);
        throw new Error(errorData.message || 'Failed to fetch trainer upcoming classes');
      }

      const data = await response.json();
      console.log('Trainer upcoming classes API response data:', data);
      return data.data;
    }
  });
};

// Hook for fetching trainer's recent recordings
export const useTrainerRecentRecordings = (limit: number = 5) => {
  return useQuery({
    queryKey: ['trainerRecentRecordings', limit],
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      // Handle both relative and absolute URLs
      const baseUrl = `${API_BASE_URL}${API_ENDPOINTS.trainerDashboard.getRecentRecordings}`;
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

      console.log('Fetching trainer recent recordings from:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      console.log('Trainer recent recordings API response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Trainer recent recordings API error:', errorData);
        throw new Error(errorData.message || 'Failed to fetch trainer recent recordings');
      }

      const data = await response.json();
      console.log('Trainer recent recordings API response data:', data);
      return data.data;
    }
  });
};

// Hook for fetching trainer's student progress
export const useTrainerStudentProgress = () => {
  return useQuery({
    queryKey: ['trainerStudentProgress'],
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      const url = `${API_BASE_URL}${API_ENDPOINTS.trainerDashboard.getStudentProgress}`;

      console.log('Fetching trainer student progress from:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      console.log('Trainer student progress API response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Trainer student progress API error:', errorData);
        throw new Error(errorData.message || 'Failed to fetch trainer student progress');
      }

      const data = await response.json();
      console.log('Trainer student progress API response data:', data);
      return data.data;
    }
  });
};
