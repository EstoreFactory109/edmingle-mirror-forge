import React, { createContext, useState, useContext, useEffect } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { loginStart, loginSuccess, loginFailure, logout as logoutAction } from '@/store/slices/userSlice';
import { clearAllNextTokens } from '@/store/slices/nextTokenSlice';

type AuthContextType = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  userRole: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, firstName: string, lastName: string, contactNumber?: string, pregnancyStage?: string, trimester?: string) => Promise<void>;
  signOut: () => Promise<void>;
};

// Create a context with a default undefined value
const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const reduxUser = useAppSelector(state => state.user.user);
  const isAuthenticated = useAppSelector(state => state.user.isAuthenticated);

  useEffect(() => {
    console.log("AuthProvider initialized");
    
    // Check for existing user in Redux store
    if (reduxUser) {
      console.log("Found user in Redux store:", reduxUser);
      setUser({ id: reduxUser.userId, email: reduxUser.email } as any);
      setUserRole(reduxUser.role);
      setLoading(false);
    } else {
      // Check localStorage as fallback
      const storedUser = localStorage.getItem('user');
      if (storedUser) {
        try {
          const userData = JSON.parse(storedUser);
          console.log("Found stored user in localStorage:", userData);
          // Dispatch to Redux store
          dispatch(loginSuccess(userData));
          setUser({ id: userData.userId, email: userData.email } as any);
          setUserRole(userData.role);
        } catch (error) {
          console.error("Error parsing stored user data:", error);
          localStorage.removeItem('user');
        }
      }
      setLoading(false);
    }
  }, [reduxUser, dispatch]);

  // Note: This function is kept for compatibility but may need to be updated
  // to fetch user role from your server API instead of Supabase
  const fetchUserRole = async (userId: string) => {
    try {
      console.log("Fetching role for user:", userId);
      // For now, default to student role since we're focusing on student signup
      setUserRole('student');
      setLoading(false);
    } catch (error) {
      console.error('Exception in fetchUserRole:', error);
      setUserRole('student');
      setLoading(false);
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      dispatch(loginStart());
      setLoading(true);
      
      // Call the common login API
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.common.login}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include', // Include cookies for authentication
        body: JSON.stringify({
          email,
          password
        })
      });

      const data = await response.json();

      if (!response.ok) {
        dispatch(loginFailure());
        toast.error(data.message || 'Failed to login');
        return;
      }

      // Store user data in Redux and localStorage
      if (data.data) {
        const userData = {
          userId: data.data.userId || data.data.id,
          email: data.data.email,
          first_name: data.data.first_name,
          last_name: data.data.last_name,
          role: data.data.role,
          phone: data.data.phone,
          accessToken: data.data.accessToken
        };
        
        // Dispatch to Redux store
        dispatch(loginSuccess(userData));
        
        // Store in localStorage for persistence
        localStorage.setItem('user', JSON.stringify(userData));
        
        // Set local state
        setUser({ id: userData.userId, email: userData.email } as any);
        setUserRole(userData.role);
      }

      toast.success('Signed in successfully!');
      
      // Role-based redirection
      if (data.data.role === 'admin') {
        navigate('/admin/dashboard');
      } else if (data.data.role === 'trainer') {
        navigate('/trainer/dashboard');
        } else if (data.data.role === 'student') {
          // Check if student has completed mandatory info
          const mandatoryInfo = localStorage.getItem('mandatoryInfo');
          if (!mandatoryInfo) {
            navigate('/auth/mandatory-info');
          } else {
            try {
              const parsedInfo = JSON.parse(mandatoryInfo);
              if (!parsedInfo.contactNumber || !parsedInfo.pregnancyStage || parsedInfo.userId !== userData.userId) {
                localStorage.removeItem('mandatoryInfo');
                navigate('/auth/mandatory-info');
              } else {
                // Redirect students to home page instead of student dashboard
                navigate('/');
              }
            } catch (error) {
              localStorage.removeItem('mandatoryInfo');
              navigate('/auth/mandatory-info');
            }
          }
        } else {
        // Default fallback
        navigate('/');
      }
    } catch (error) {
      console.error('Error in signIn:', error);
      dispatch(loginFailure());
      toast.error('An error occurred during sign in');
    } finally {
      setLoading(false);
    }
  };

  const signUp = async (email: string, password: string, firstName: string, lastName: string, contactNumber = '', pregnancyStage = '', trimester = '') => {
    try {
      setLoading(true);
      
      // Call the server API for student signup
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.student.signup}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include', // Include cookies for authentication
        body: JSON.stringify({
          first_name: firstName,
          last_name: lastName,
          email,
          phone: contactNumber,
          role: 'student', // Default role is student
          password,
          pregnancy_stage: pregnancyStage,
          trimester: pregnancyStage === 'Pregnant' ? trimester : undefined
        })
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(data.message || 'Failed to create account');
        return;
      }

      toast.success('Account created successfully! Please complete your profile.');
      // After successful signup, redirect to mandatory info page with user data
      navigate('/auth/mandatory-info', {
        state: {
          email: email,
          firstName: firstName,
          lastName: lastName,
          fromSignup: true
        }
      });
    } catch (error) {
      console.error('Error in signUp:', error);
      toast.error('An error occurred during sign up');
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    try {
      // Call the server API for student logout
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.student.logout}`, {
        method: 'GET',
        credentials: 'include', // Include cookies for authentication
      });

      if (response.ok) {
        // Clear user data from Redux and localStorage
        dispatch(logoutAction());
        dispatch(clearAllNextTokens());
        localStorage.removeItem('user');
        setUser(null);
        setUserRole(null);
        navigate('/auth/login');
        toast.success('Signed out successfully!');
      } else {
        // Even if server logout fails, clear local data
        dispatch(logoutAction());
        dispatch(clearAllNextTokens());
        localStorage.removeItem('user');
        setUser(null);
        setUserRole(null);
        navigate('/auth/login');
      }
    } catch (error) {
      console.error('Error in signOut:', error);
      // Clear local data anyway
      dispatch(logoutAction());
      dispatch(clearAllNextTokens());
      localStorage.removeItem('user');
      setUser(null);
      setUserRole(null);
      navigate('/auth/login');
      toast.error('An error occurred during sign out');
    }
  };

  const reduxLoading = useAppSelector(state => state.user.loading);
  
  // Create the context value with all required properties
  const contextValue: AuthContextType = {
    session,
    user: user || (reduxUser ? { id: reduxUser.userId, email: reduxUser.email } as any : null),
    loading: loading || reduxLoading,
    userRole: userRole || reduxUser?.role || null,
    signIn,
    signUp,
    signOut
  };

  console.log("AuthProvider rendering - User:", user?.id, "Role:", userRole, "Loading:", loading);
  
  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

// Export the hook with proper error handling
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
