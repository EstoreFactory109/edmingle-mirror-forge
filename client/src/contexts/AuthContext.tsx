import React, { createContext, useState, useContext, useEffect } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { loginStart, loginSuccess, loginFailure, logout as logoutAction } from '@/store/slices/userSlice';
import { clearAllNextTokens } from '@/store/slices/nextTokenSlice';
import { popReturnTo } from '@/lib/authReturnTo';

type AuthContextType = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  userRole: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  sendLoginOtp: (phone: string) => Promise<boolean>;
  verifyLoginOtp: (phone: string, otp: string) => Promise<boolean>;
  signUp: (email: string, password: string, firstName: string, lastName: string, contactNumber?: string, pregnancyStage?: string, trimester?: string, dueDate?: string, extra?: { address?: string; pincode?: string; medicalConditions?: string; workProfession?: string; currentPregnancyWeek?: string }) => Promise<void>;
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
    // Check for existing user in Redux store
    if (reduxUser) {
      setUser({ id: reduxUser.userId, email: reduxUser.email } as any);
      setUserRole(reduxUser.role);
      setLoading(false);
    } else {
      // Check localStorage as fallback
      const storedUser = localStorage.getItem('user');
      if (storedUser) {
        try {
          const userData = JSON.parse(storedUser);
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
      // First check if we have the role in stored user data
      const storedUser = localStorage.getItem('user');
      if (storedUser) {
        try {
          const userData = JSON.parse(storedUser);
          if (userData.role) {
            setUserRole(userData.role);
            setLoading(false);
            return;
          }
        } catch (error) {
          console.error("Error parsing stored user for role:", error);
        }
      }
      
      // If no role found, default to student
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
        
        // Store in localStorage for persistence (PWA reads token from here)
        localStorage.setItem('user', JSON.stringify(userData));
        localStorage.setItem('authToken', userData.accessToken);
        
        // Set local state
        setUser({ id: userData.userId, email: userData.email } as any);
        setUserRole(userData.role);
      }

      toast.success('Signed in successfully!');

      // Honour a stashed returnTo (set by protected pages that bounced the user here).
      const returnTo = popReturnTo();
      if (returnTo) {
        navigate(returnTo);
        return;
      }

      // Role-based redirection
      if (data.data.role === 'admin') {
        navigate('/admin/dashboard');
      } else if (data.data.role === 'trainer') {
        navigate('/trainer/dashboard');
      } else if (data.data.role === 'student') {
        // Redirect students to student dashboard
        navigate('/student/dashboard');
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

  // Apply a successful login response (token + user) to Redux/localStorage/state and
  // redirect (returnTo if present, else role-based). Shared by OTP login.
  const applyLoginSession = (data: any) => {
    if (data?.data) {
      const userData = {
        userId: data.data.userId || data.data.id,
        email: data.data.email,
        first_name: data.data.first_name,
        last_name: data.data.last_name,
        role: data.data.role,
        phone: data.data.phone,
        accessToken: data.data.accessToken,
      };
      dispatch(loginSuccess(userData));
      localStorage.setItem('user', JSON.stringify(userData));
      localStorage.setItem('authToken', userData.accessToken);
      setUser({ id: userData.userId, email: userData.email } as any);
      setUserRole(userData.role);
    }
    const returnTo = popReturnTo();
    if (returnTo) { navigate(returnTo); return; }
    const role = data?.data?.role;
    if (role === 'admin') navigate('/admin/dashboard');
    else if (role === 'trainer') navigate('/trainer/dashboard');
    else if (role === 'student') navigate('/student/dashboard');
    else navigate('/');
  };

  // Send a login OTP to the user's WhatsApp (looked up by phone, any saved format).
  const sendLoginOtp = async (phone: string): Promise<boolean> => {
    try {
      setLoading(true);
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.student.loginOtp}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ phone }),
      });
      const data = await response.json();
      if (!response.ok) {
        toast.error(data.message || 'Failed to send OTP');
        return false;
      }
      toast.success('OTP sent to your WhatsApp');
      return true;
    } catch (error) {
      console.error('Error in sendLoginOtp:', error);
      toast.error('An error occurred while sending the OTP');
      return false;
    } finally {
      setLoading(false);
    }
  };

  // Verify the login OTP and establish the session.
  const verifyLoginOtp = async (phone: string, otp: string): Promise<boolean> => {
    try {
      dispatch(loginStart());
      setLoading(true);
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.student.verifyLoginOtp}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ phone, otp }),
      });
      const data = await response.json();
      if (!response.ok) {
        dispatch(loginFailure());
        toast.error(data.message || 'Invalid or expired OTP');
        return false;
      }
      toast.success('Logged in successfully!');
      applyLoginSession(data);
      return true;
    } catch (error) {
      console.error('Error in verifyLoginOtp:', error);
      dispatch(loginFailure());
      toast.error('An error occurred during OTP login');
      return false;
    } finally {
      setLoading(false);
    }
  };

  const signUp = async (email: string, password: string, firstName: string, lastName: string, contactNumber = '', pregnancyStage = '', trimester = '', dueDate = '', extra: { address?: string; pincode?: string; medicalConditions?: string; workProfession?: string; currentPregnancyWeek?: string } = {}) => {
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
          trimester: pregnancyStage === 'Pregnant' ? trimester : undefined,
          due_date: pregnancyStage === 'Pregnant' ? dueDate : undefined,
          address: extra.address || undefined,
          pincode: extra.pincode || undefined,
          medical_conditions: extra.medicalConditions || undefined,
          work_profession: extra.workProfession || undefined,
          current_pregnancy_week: pregnancyStage === 'Pregnant' && extra.currentPregnancyWeek
            ? Number(extra.currentPregnancyWeek)
            : undefined
        })
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(data.message || 'Failed to create account');
        return;
      }

      toast.success('Account created successfully! Please verify your phone number.');
      // After successful signup, redirect to OTP verification page
      navigate('/auth/otp-verification', {
        state: {
          email: email,
          phone: contactNumber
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
        localStorage.removeItem('authToken');
        setUser(null);
        setUserRole(null);
        navigate('/auth/login');
        toast.success('Signed out successfully!');
      } else {
        // Even if server logout fails, clear local data
        dispatch(logoutAction());
        dispatch(clearAllNextTokens());
        localStorage.removeItem('user');
        localStorage.removeItem('authToken');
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
      localStorage.removeItem('authToken');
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
    sendLoginOtp,
    verifyLoginOtp,
    signUp,
    signOut
  };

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
