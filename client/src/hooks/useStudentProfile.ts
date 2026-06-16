import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';

interface StudentProfile {
  _id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  role: string;
  pregnancy_stage: string;
  trimester?: string;
  due_date?: string | null;
  current_pregnancy_week?: number | null;
  address?: string;
  pincode?: string;
  medical_conditions?: string;
  work_profession?: string;
  verified: boolean;
  status: string;
  createdAt: string;
  updatedAt: string;
}

interface UseStudentProfileReturn {
  profile: StudentProfile | null;
  loading: boolean;
  error: string | null;
  updateProfile: (data: Record<string, unknown>) => Promise<boolean>;
  refetch: () => Promise<void>;
}

export const useStudentProfile = (): UseStudentProfileReturn => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      setError(null);

      // Get token from localStorage (stored as accessToken in user object)
      const storedUser = localStorage.getItem('user');
      let token = null;
      
      if (storedUser) {
        try {
          const userData = JSON.parse(storedUser);
          token = userData.accessToken;
        } catch (error) {
          console.error('Error parsing stored user data:', error);
        }
      }

      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.student.profile}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include', // Include cookies for authentication
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to fetch profile');
      }

      // Check if the response has data (successful response)
      if (data.data) {
        setProfile(data.data);
      } else {
        throw new Error(data.message || 'Failed to fetch profile');
      }
    } catch (err) {
      console.error('Error fetching profile:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch profile');
    } finally {
      setLoading(false);
    }
  };

  const updateProfile = async (updateData: Record<string, unknown>): Promise<boolean> => {
    try {
      setError(null);

      // Get token from localStorage (stored as accessToken in user object)
      const storedUser = localStorage.getItem('user');
      let token = null;
      
      if (storedUser) {
        try {
          const userData = JSON.parse(storedUser);
          token = userData.accessToken;
        } catch (error) {
          console.error('Error parsing stored user data:', error);
        }
      }

      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.student.profile}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include', // Include cookies for authentication
        body: JSON.stringify(updateData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to update profile');
      }

      // Check if the response has data (successful response)
      if (data.data) {
        setProfile(data.data);
        return true;
      } else {
        throw new Error(data.message || 'Failed to update profile');
      }
    } catch (err) {
      console.error('Error updating profile:', err);
      setError(err instanceof Error ? err.message : 'Failed to update profile');
      return false;
    }
  };

  const refetch = async () => {
    await fetchProfile();
  };

  useEffect(() => {
    // Check if user is authenticated (either from context or localStorage)
    const storedUser = localStorage.getItem('user');
    if (user || storedUser) {
      fetchProfile();
    }
  }, [user]);

  return {
    profile,
    loading,
    error,
    updateProfile,
    refetch,
  };
};
