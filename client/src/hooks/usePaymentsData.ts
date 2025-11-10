import { useQuery } from '@tanstack/react-query';
import { format, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, addDays, addWeeks, addMonths } from 'date-fns';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';

type ViewMode = 'Day' | 'Week' | 'Month' | 'Year';

type DateRange = {
  startDate: Date;
  endDate: Date;
};

// Get date range based on view mode and reference date
export const getDateRange = (viewMode: ViewMode, date: Date): DateRange => {
  switch (viewMode) {
    case 'Day':
      return {
        startDate: startOfDay(date),
        endDate: endOfDay(date)
      };
    case 'Week':
      return {
        startDate: startOfWeek(date, { weekStartsOn: 1 }),
        endDate: endOfWeek(date, { weekStartsOn: 1 })
      };
    case 'Month':
      return {
        startDate: startOfMonth(date),
        endDate: endOfMonth(date)
      };
    case 'Year':
      return {
        startDate: new Date(date.getFullYear(), 0, 1),
        endDate: new Date(date.getFullYear(), 11, 31, 23, 59, 59, 999)
      };
    default:
      return {
        startDate: startOfDay(date),
        endDate: endOfDay(date)
      };
  }
};

// Get next date range based on current view mode and date range
export const getNextDateRange = (viewMode: ViewMode, currentRange: DateRange): DateRange => {
  switch (viewMode) {
    case 'Day':
      return {
        startDate: addDays(currentRange.startDate, 1),
        endDate: addDays(currentRange.endDate, 1)
      };
    case 'Week':
      return {
        startDate: addWeeks(currentRange.startDate, 1),
        endDate: addWeeks(currentRange.endDate, 1)
      };
    case 'Month':
      return {
        startDate: addMonths(currentRange.startDate, 1),
        endDate: addMonths(currentRange.endDate, 1)
      };
    case 'Year':
      return {
        startDate: new Date(currentRange.startDate.getFullYear() + 1, 0, 1),
        endDate: new Date(currentRange.startDate.getFullYear() + 1, 11, 31, 23, 59, 59, 999)
      };
    default:
      return currentRange;
  }
};

// Get previous date range based on current view mode and date range
export const getPreviousDateRange = (viewMode: ViewMode, currentRange: DateRange): DateRange => {
  switch (viewMode) {
    case 'Day':
      return {
        startDate: addDays(currentRange.startDate, -1),
        endDate: addDays(currentRange.endDate, -1)
      };
    case 'Week':
      return {
        startDate: addWeeks(currentRange.startDate, -1),
        endDate: addWeeks(currentRange.endDate, -1)
      };
    case 'Month':
      return {
        startDate: addMonths(currentRange.startDate, -1),
        endDate: addMonths(currentRange.endDate, -1)
      };
    case 'Year':
      return {
        startDate: new Date(currentRange.startDate.getFullYear() - 1, 0, 1),
        endDate: new Date(currentRange.startDate.getFullYear() - 1, 11, 31, 23, 59, 59, 999)
      };
    default:
      return currentRange;
  }
};

// Format date range for display
export const formatDateRange = (dateRange: DateRange): string => {
  return `${format(dateRange.startDate, 'dd MMM, yyyy')} to ${format(dateRange.endDate, 'dd MMM, yyyy')}`;
};

// Hook for fetching payments data with pagination
export const usePaymentsData = (startDate: Date, endDate: Date, page: number = 1, limit: number = 10) => {
  return useQuery({
    queryKey: ['payments', format(startDate, 'yyyy-MM-dd'), format(endDate, 'yyyy-MM-dd'), page, limit],
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      // Handle both relative and absolute URLs
      const baseUrl = `${API_BASE_URL}${API_ENDPOINTS.payments.getAll}`;
      let url: string;
      
      if (API_BASE_URL.startsWith('http://') || API_BASE_URL.startsWith('https://')) {
        // Absolute URL - use URL constructor
        const urlObj = new URL(baseUrl);
        urlObj.searchParams.append('startDate', format(startDate, 'yyyy-MM-dd'));
        urlObj.searchParams.append('endDate', format(endDate, 'yyyy-MM-dd'));
        urlObj.searchParams.append('page', page.toString());
        urlObj.searchParams.append('limit', limit.toString());
        url = urlObj.toString();
      } else {
        // Relative URL - use string concatenation
        const params = new URLSearchParams();
        params.append('startDate', format(startDate, 'yyyy-MM-dd'));
        params.append('endDate', format(endDate, 'yyyy-MM-dd'));
        params.append('page', page.toString());
        params.append('limit', limit.toString());
        url = `${baseUrl}?${params.toString()}`;
      }

      console.log('Fetching payments data from:', url);
      console.log('Auth token available:', !!token);
      console.log('Date range being used:', { startDate: format(startDate, 'yyyy-MM-dd'), endDate: format(endDate, 'yyyy-MM-dd'), page, limit });

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      console.log('Payments API response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Payments API error:', errorData);
        throw new Error(errorData.message || 'Failed to fetch payments data');
      }

      const data = await response.json();
      console.log('Payments API response data:', data);
      console.log('Payments API response data.data:', data.data);
      return data.data;
    }
  });
};

// Hook for fetching payment statistics
export const usePaymentStats = (startDate: Date, endDate: Date) => {
  return useQuery({
    queryKey: ['paymentStats', format(startDate, 'yyyy-MM-dd'), format(endDate, 'yyyy-MM-dd')],
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      // Handle both relative and absolute URLs
      const baseUrl = `${API_BASE_URL}${API_ENDPOINTS.payments.getStats}`;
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

      console.log('Fetching payment stats from:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });
      

      console.log('Payment stats API response status:', response.status);

      if (response.status !== 200) {
        const errorData = await response.json();
        console.error('Payment stats API error:', errorData);
        throw new Error(errorData.message || 'Failed to fetch payment statistics');
      }

      const data = await response.json();
      console.log('Payment stats API response data:', data);
      console.log('Payment stats API response data.data:', data.data);
      return data.data;
    }
  });
};

// Hook for fetching payment chart data
export const usePaymentChartData = (startDate: Date, endDate: Date, groupBy: string = 'day') => {
  return useQuery({
    queryKey: ['paymentChart', format(startDate, 'yyyy-MM-dd'), format(endDate, 'yyyy-MM-dd'), groupBy],
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      // Handle both relative and absolute URLs
      const baseUrl = `${API_BASE_URL}${API_ENDPOINTS.payments.getChart}`;
      let url: string;
      
      if (API_BASE_URL.startsWith('http://') || API_BASE_URL.startsWith('https://')) {
        // Absolute URL - use URL constructor
        const urlObj = new URL(baseUrl);
        urlObj.searchParams.append('startDate', format(startDate, 'yyyy-MM-dd'));
        urlObj.searchParams.append('endDate', format(endDate, 'yyyy-MM-dd'));
        urlObj.searchParams.append('groupBy', groupBy);
        url = urlObj.toString();
      } else {
        // Relative URL - use string concatenation
        const params = new URLSearchParams();
        params.append('startDate', format(startDate, 'yyyy-MM-dd'));
        params.append('endDate', format(endDate, 'yyyy-MM-dd'));
        params.append('groupBy', groupBy);
        url = `${baseUrl}?${params.toString()}`;
      }

      console.log('Fetching payment chart data from:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      console.log('Payment chart API response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Payment chart API error:', errorData);
        throw new Error(errorData.message || 'Failed to fetch payment chart data');
      }

      const data = await response.json();
      console.log('Payment chart API response data:', data);
      console.log('Payment chart API response data.data:', data.data);
      console.log('Payment chart API response data.data length:', data.data?.length);
      return data.data;
    }
  });
};

// Test hook to get all payments without date filtering
export const useAllPaymentsTest = () => {
  return useQuery({
    queryKey: ['allPaymentsTest'],
    queryFn: async () => {
      const token = localStorage.getItem('authToken');
      // Handle both relative and absolute URLs
      const baseUrl = `${API_BASE_URL}${API_ENDPOINTS.payments.getAllNoFilter}`;
      const url = baseUrl; // No query params needed

      console.log('Testing all payments from:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      console.log('All payments test response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('All payments test error:', errorData);
        throw new Error(errorData.message || 'Failed to fetch all payments');
      }

      const data = await response.json();
      console.log('All payments test response data:', data);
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
