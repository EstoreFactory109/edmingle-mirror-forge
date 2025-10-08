import { useQuery } from '@tanstack/react-query';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';

// Hook for fetching all recordings (admin)
export const useAllRecordings = (page: number = 1, limit: number = 10) => {
  return useQuery({
    queryKey: ['allRecordings', page, limit],
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      const url = new URL(`${API_BASE_URL}${API_ENDPOINTS.recording.getAll}`);
      url.searchParams.append('page', page.toString());
      url.searchParams.append('limit', limit.toString());

      console.log('Fetching all recordings from:', url.toString());

      const response = await fetch(url.toString(), {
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
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      const url = new URL(`${API_BASE_URL}${API_ENDPOINTS.recording.getStudent}`);
      url.searchParams.append('page', page.toString());
      url.searchParams.append('limit', limit.toString());

      console.log('Fetching student recordings from:', url.toString());

      const response = await fetch(url.toString(), {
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
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      const url = new URL(`${API_BASE_URL}${API_ENDPOINTS.recording.getTrainer}`);
      url.searchParams.append('page', page.toString());
      url.searchParams.append('limit', limit.toString());

      console.log('Fetching trainer recordings from:', url.toString());

      const response = await fetch(url.toString(), {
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
