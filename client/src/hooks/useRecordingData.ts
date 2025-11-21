import { useQuery } from '@tanstack/react-query';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';

// Hook for fetching all recordings (admin)
export const useAllRecordings = (page: number = 1, limit: number = 10) => {
  return useQuery({
    queryKey: ['allRecordings', page, limit],
    staleTime: 0, // Always consider data stale to fetch fresh data
    gcTime: 0, // Don't cache old data (React Query v5)
    refetchOnMount: true, // Refetch when component mounts
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      // Handle both relative and absolute URLs
      const baseUrl = `${API_BASE_URL}${API_ENDPOINTS.recording.getAll}`;
      let url: string;
      
      if (API_BASE_URL.startsWith('http://') || API_BASE_URL.startsWith('https://')) {
        // Absolute URL - use URL constructor
        const urlObj = new URL(baseUrl);
        urlObj.searchParams.append('page', page.toString());
        urlObj.searchParams.append('limit', limit.toString());
        url = urlObj.toString();
      } else {
        // Relative URL - use string concatenation
        const params = new URLSearchParams();
        params.append('page', page.toString());
        params.append('limit', limit.toString());
        url = `${baseUrl}?${params.toString()}`;
      }

      console.log('Fetching all recordings from:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      console.log('All recordings API response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('All recordings API error:', errorData);
        throw new Error(errorData.message || 'Failed to fetch recordings');
      }

      const data = await response.json();
      console.log('All recordings API response data:', data);
      return data.data;
    }
  });
};

// Hook for fetching student recordings
export const useStudentRecordings = (page: number = 1, limit: number = 10) => {
  return useQuery({
    queryKey: ['studentRecordings', page, limit],
    staleTime: 0, // Always consider data stale to fetch fresh data
    gcTime: 0, // Don't cache old data (React Query v5)
    refetchOnMount: true, // Refetch when component mounts
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      // Handle both relative and absolute URLs
      const baseUrl = `${API_BASE_URL}${API_ENDPOINTS.recording.getStudent}`;
      let url: string;
      
      if (API_BASE_URL.startsWith('http://') || API_BASE_URL.startsWith('https://')) {
        // Absolute URL - use URL constructor
        const urlObj = new URL(baseUrl);
        urlObj.searchParams.append('page', page.toString());
        urlObj.searchParams.append('limit', limit.toString());
        url = urlObj.toString();
      } else {
        // Relative URL - use string concatenation
        const params = new URLSearchParams();
        params.append('page', page.toString());
        params.append('limit', limit.toString());
        url = `${baseUrl}?${params.toString()}`;
      }

      console.log('Fetching student recordings from:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      console.log('Student recordings API response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Student recordings API error:', errorData);
        throw new Error(errorData.message || 'Failed to fetch student recordings');
      }

      const data = await response.json();
      console.log('Student recordings API response data:', data);
      return data.data;
    }
  });
};

// Hook for fetching trainer recordings
export const useTrainerRecordings = (page: number = 1, limit: number = 10) => {
  return useQuery({
    queryKey: ['trainerRecordings', page, limit],
    staleTime: 0, // Always consider data stale to fetch fresh data
    gcTime: 0, // Don't cache old data (React Query v5)
    refetchOnMount: true, // Refetch when component mounts
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      // Handle both relative and absolute URLs
      const baseUrl = `${API_BASE_URL}${API_ENDPOINTS.recording.getTrainer}`;
      let url: string;
      
      if (API_BASE_URL.startsWith('http://') || API_BASE_URL.startsWith('https://')) {
        // Absolute URL - use URL constructor
        const urlObj = new URL(baseUrl);
        urlObj.searchParams.append('page', page.toString());
        urlObj.searchParams.append('limit', limit.toString());
        url = urlObj.toString();
      } else {
        // Relative URL - use string concatenation
        const params = new URLSearchParams();
        params.append('page', page.toString());
        params.append('limit', limit.toString());
        url = `${baseUrl}?${params.toString()}`;
      }

      console.log('Fetching trainer recordings from:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      console.log('Trainer recordings API response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Trainer recordings API error:', errorData);
        throw new Error(errorData.message || 'Failed to fetch trainer recordings');
      }

      const data = await response.json();
      console.log('Trainer recordings API response data:', data);
      return data.data;
    }
  });
};
