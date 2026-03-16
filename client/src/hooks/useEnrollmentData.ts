import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';

// Hook for fetching enrollments data with pagination
export const useEnrollmentsData = (startDate: Date, endDate: Date, page: number = 1, limit: number = 10, searchTerm?: string) => {
  return useQuery({
    queryKey: ['enrollments', format(startDate, 'yyyy-MM-dd'), format(endDate, 'yyyy-MM-dd'), page, limit, searchTerm || ''],
    queryFn: async () => {
      const token = getAccessToken();
      // Handle both relative and absolute URLs
      const baseUrl = `${API_BASE_URL}${API_ENDPOINTS.enrollment.getAll}`;
      let url: string;
      
      if (API_BASE_URL.startsWith('http://') || API_BASE_URL.startsWith('https://')) {
        // Absolute URL - use URL constructor
        const urlObj = new URL(baseUrl);
        urlObj.searchParams.append('startDate', format(startDate, 'yyyy-MM-dd'));
        urlObj.searchParams.append('endDate', format(endDate, 'yyyy-MM-dd'));
        urlObj.searchParams.append('page', page.toString());
        urlObj.searchParams.append('limit', limit.toString());
        if (searchTerm && searchTerm.trim()) {
          urlObj.searchParams.append('search', searchTerm.trim());
        }
        url = urlObj.toString();
      } else {
        // Relative URL - use string concatenation
        const params = new URLSearchParams();
        params.append('startDate', format(startDate, 'yyyy-MM-dd'));
        params.append('endDate', format(endDate, 'yyyy-MM-dd'));
        params.append('page', page.toString());
        params.append('limit', limit.toString());
        if (searchTerm && searchTerm.trim()) {
          params.append('search', searchTerm.trim());
        }
        url = `${baseUrl}?${params.toString()}`;
      }

      console.log('Fetching enrollments data from:', url);
      console.log('Auth token available:', !!token);
      console.log('Date range being used:', { startDate: format(startDate, 'yyyy-MM-dd'), endDate: format(endDate, 'yyyy-MM-dd'), page, limit, searchTerm });

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      console.log('Enrollments API response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Enrollments API error:', errorData);
        throw new Error(errorData.message || 'Failed to fetch enrollments data');
      }

      const data = await response.json();
      console.log('Enrollments API response data:', data);
      console.log('Enrollments API response data.data:', data.data);
      return data.data;
    }
  });
};

// Hook for fetching enrollment statistics
export const useEnrollmentStats = (startDate: Date, endDate: Date) => {
  return useQuery({
    queryKey: ['enrollmentStats', format(startDate, 'yyyy-MM-dd'), format(endDate, 'yyyy-MM-dd')],
    queryFn: async () => {
      const token = getAccessToken();
      // Handle both relative and absolute URLs
      const baseUrl = `${API_BASE_URL}${API_ENDPOINTS.enrollment.getStats}`;
      let url: string;
      
      if (API_BASE_URL.startsWith('http://') || API_BASE_URL.startsWith('https://')) {
        // Absolute URL - use URL constructor
        const urlObj = new URL(baseUrl);
        urlObj.searchParams.append('startDate', format(startDate, 'yyyy-MM-dd'));
        urlObj.searchParams.append('endDate', format(endDate, 'yyyy-MM-dd'));
        url = urlObj.toString();
      } else {
        // Relative URL - use string concatenation
        const params = new URLSearchParams();
        params.append('startDate', format(startDate, 'yyyy-MM-dd'));
        params.append('endDate', format(endDate, 'yyyy-MM-dd'));
        url = `${baseUrl}?${params.toString()}`;
      }

      console.log('Fetching enrollment stats from:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });
      
      console.log('Enrollment stats API response status:', response.status);

      if (response.status !== 200) {
        const errorData = await response.json();
        console.error('Enrollment stats API error:', errorData);
        throw new Error(errorData.message || 'Failed to fetch enrollment statistics');
      }

      const data = await response.json();
      console.log('Enrollment stats API response data:', data);
      console.log('Enrollment stats API response data.data:', data.data);
      return data.data;
    }
  });
};

// Utility for exporting data as CSV
export const exportToCSV = (data: any[], fileName: string) => {
  if (!data.length) return;
  
  // Get headers from the first object
  const headers = Object.keys(data[0]);
  
  // Convert data to CSV format
  const csvRows = [];
  
  // Add headers
  csvRows.push(headers.join(','));
  
  // Add rows
  for (const row of data) {
    const values = headers.map(header => {
      const value = row[header];
      const escaped = ('' + (value ?? '')).replace(/"/g, '""');
      return `"${escaped}"`;
    });
    csvRows.push(values.join(','));
  }
  
  // Combine into a single string
  const csvString = csvRows.join('\n');
  
  // Create a download link
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${fileName}_${format(new Date(), 'yyyy-MM-dd')}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
