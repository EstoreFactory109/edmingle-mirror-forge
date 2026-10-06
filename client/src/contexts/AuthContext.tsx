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

// Info about an active admin "login as user" session (for the banner + exit).
type ImpersonationState = {
  adminName: string;
  adminEmail: string;
  userName: string;
  userEmail: string;
  userRole?: string;
} | null;

const IMPERSONATION_KEY = 'impersonation';
// Full admin session (incl. token) stashed at impersonation start so we can
// always restore it on exit, even if the server "exit" call fails.
const IMPERSONATION_BACKUP_KEY = 'impersonation_admin_backup';

type AuthContextType = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  userRole: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  sendLoginOtp: (phone: string) => Promise<boolean>;
  verifyLoginOtp: (phone: string, otp: string, options?: { redirect?: boolean }) => Promise<boolean>;
  /** Establish a session without navigating. Used by the marketing funnel. */
  applySession: (data: any) => void;
  signUp: (email: string, password: string, firstName: string, lastName: string, contactNumber?: string, pregnancyStage?: string, trimester?: string, dueDate?: string, extra?: { address?: string; pincode?: string; medicalConditions?: string; workProfession?: string; currentPregnancyWeek?: string; countryCode?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  // Admin-only: start "login as user" for the given user id.
  startImpersonation: (userId: string) => Promise<boolean>;
  // End the active impersonation session and return to the admin account.
  stopImpersonation: () => Promise<void>;
  impersonation: ImpersonationState;
};

// Create a context with a default undefined value
const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [impersonation, setImpersonation] = useState<ImpersonationState>(() => {
    try {
      const raw = localStorage.getItem(IMPERSONATION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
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
        // Default fallback for unrecognized roles — send to login (no home page).
        navigate('/auth/login');
      }
    } catch (error) {
      console.error('Error in signIn:', error);
      dispatch(loginFailure());
      toast.error('An error occurred during sign in');
    } finally {
      setLoading(false);
    }
  };

  /**
   * Writes a successful login response into the three places that hold session
   * state (Redux, localStorage, context) WITHOUT navigating.
   *
   * Split out of applyLoginSession because the marketing funnel needs to log a
   * visitor in and keep her exactly where she is — applyLoginSession's redirect
   * to /student/dashboard would throw her out of the funnel mid-purchase.
   */
  const applySession = (data: any) => {
    if (!data?.data) return;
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
  };

  // Apply a successful login response (token + user) to Redux/localStorage/state and
  // redirect (returnTo if present, else role-based). Shared by OTP login.
  const applyLoginSession = (data: any) => {
    applySession(data);
    const returnTo = popReturnTo();
    if (returnTo) { navigate(returnTo); return; }
    const role = data?.data?.role;
    if (role === 'admin') navigate('/admin/dashboard');
    else if (role === 'trainer') navigate('/trainer/dashboard');
    else if (role === 'student') navigate('/student/dashboard');
    else navigate('/auth/login');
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
  const verifyLoginOtp = async (
    phone: string,
    otp: string,
    options?: { redirect?: boolean },
  ): Promise<boolean> => {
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
      // redirect: false keeps the caller in place — see applySession.
      if (options?.redirect === false) applySession(data);
      else applyLoginSession(data);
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

  const signUp = async (email: string, password: string, firstName: string, lastName: string, contactNumber = '', pregnancyStage = '', trimester = '', dueDate = '', extra: { address?: string; pincode?: string; medicalConditions?: string; workProfession?: string; currentPregnancyWeek?: string; countryCode?: string } = {}) => {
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
          country_code: extra.countryCode || undefined,
          role: 'student', // Default role is student
          password,
          // Pregnancy / contact details are no longer collected at signup — the
          // student fills them in from their profile page after registering.
          // Any extras passed here are still forwarded for backward compatibility.
          pregnancy_stage: pregnancyStage || undefined,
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

      // The number belongs to an older account saved without its country code:
      // a code was sent to this number, and entering it logs her into that account.
      if (data?.data?.claimRequired) {
        toast.info(data.message);
        navigate('/auth/login', { state: { otpPhone: `+${data.data.phone}`, otpSent: true } });
        return;
      }

      toast.success('Account created successfully! Please verify your phone number.');
      // After successful signup, redirect to OTP verification page
      navigate('/auth/otp-verification', {
        state: {
          email: email,
          // Exactly as the server stores it — resend-otp matches on it.
          phone: extra.countryCode ? `${extra.countryCode}${contactNumber}` : contactNumber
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

  // Admin-only: begin a "login as user" session. Backs up the current admin
  // session, installs the impersonation token returned by the server as the
  // active session, and redirects into the target user's portal.
  const startImpersonation = async (userId: string): Promise<boolean> => {
    try {
      const adminSnapshot = localStorage.getItem('user');
      const response = await fetch(
        `${API_BASE_URL}${API_ENDPOINTS.admin.impersonateStart.replace(':userId', userId)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(reduxUser?.accessToken ? { Authorization: `Bearer ${reduxUser.accessToken}` } : {}),
          },
          credentials: 'include',
        }
      );
      const data = await response.json();
      if (!response.ok) {
        toast.error(data.message || 'Failed to start impersonation');
        return false;
      }

      const target = data.data;
      const admin = adminSnapshot ? JSON.parse(adminSnapshot) : null;

      // Stash the full admin session so exit can always restore it locally,
      // independent of the server round-trip.
      if (adminSnapshot) {
        localStorage.setItem(IMPERSONATION_BACKUP_KEY, adminSnapshot);
      }

      // Remember who we are so the banner + exit know where to return.
      const impState: ImpersonationState = {
        adminName: admin ? `${admin.first_name || ''} ${admin.last_name || ''}`.trim() || admin.email : 'Admin',
        adminEmail: admin?.email || '',
        userName: `${target.first_name || ''} ${target.last_name || ''}`.trim() || target.email,
        userEmail: target.email,
        userRole: target.role,
      };
      localStorage.setItem(IMPERSONATION_KEY, JSON.stringify(impState));
      setImpersonation(impState);

      const userData = {
        userId: target.userId || target.id,
        email: target.email,
        first_name: target.first_name,
        last_name: target.last_name,
        role: target.role,
        phone: target.phone,
        accessToken: target.accessToken,
      };
      dispatch(loginSuccess(userData));
      localStorage.setItem('user', JSON.stringify(userData));
      localStorage.setItem('authToken', userData.accessToken);
      setUser({ id: userData.userId, email: userData.email } as any);
      setUserRole(userData.role);

      toast.success(`You are now viewing as ${impState.userName}`);
      // Hard reload (not SPA navigate) so the whole app re-bootstraps under the
      // impersonated identity — clearing any admin data cached in Redux/memory.
      window.location.href = userData.role === 'trainer' ? '/trainer/dashboard' : '/student/dashboard';
      return true;
    } catch (error) {
      console.error('Error starting impersonation:', error);
      toast.error('An error occurred while starting impersonation');
      return false;
    }
  };

  // End the active impersonation session. The server validates the impersonation
  // token, restores the admin's cookie, and returns a fresh admin session.
  const stopImpersonation = async (): Promise<void> => {
    // Restore an admin session object into Redux/localStorage/state and clean up
    // the impersonation markers. Used for both the server response and the local
    // backup fallback.
    const restoreAdmin = (admin: any) => {
      const adminData = {
        userId: admin.userId || admin.id,
        email: admin.email,
        first_name: admin.first_name,
        last_name: admin.last_name,
        role: admin.role,
        phone: admin.phone,
        accessToken: admin.accessToken,
      };
      dispatch(loginSuccess(adminData));
      localStorage.setItem('user', JSON.stringify(adminData));
      localStorage.setItem('authToken', adminData.accessToken);
      setUser({ id: adminData.userId, email: adminData.email } as any);
      setUserRole(adminData.role);

      localStorage.removeItem(IMPERSONATION_KEY);
      localStorage.removeItem(IMPERSONATION_BACKUP_KEY);
      setImpersonation(null);
    };

    const backupRaw = localStorage.getItem(IMPERSONATION_BACKUP_KEY);
    const backup = backupRaw ? JSON.parse(backupRaw) : null;

    // Return the admin to the management page for the role they were impersonating
    // (captured before restoreAdmin clears the impersonation markers).
    const impRaw = localStorage.getItem(IMPERSONATION_KEY);
    const impRole = impRaw ? (JSON.parse(impRaw)?.userRole as string | undefined) : undefined;
    const returnPath = impRole === 'trainer' ? '/admin/admins-instructors' : '/admin/learners';

    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.admin.impersonateExit}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(reduxUser?.accessToken ? { Authorization: `Bearer ${reduxUser.accessToken}` } : {}),
        },
        credentials: 'include',
      });
      const data = await response.json();

      if (response.ok && data?.data?.accessToken) {
        // Server restored the cookie and issued a fresh admin token — prefer it.
        restoreAdmin(data.data);
        toast.success('Returned to your admin account');
        window.location.href = returnPath;
        return;
      }

      // Server exit failed (e.g. the short-lived impersonation token expired).
      // Fall back to the locally backed-up admin session so the admin is never
      // left stranded. The Bearer token now wins over any lingering cookie.
      if (backup) {
        restoreAdmin(backup);
        toast.success('Returned to your admin account');
        window.location.href = returnPath;
        return;
      }

      toast.error(data?.message || 'Could not exit impersonation. Please log in again.');
    } catch (error) {
      console.error('Error exiting impersonation:', error);
      if (backup) {
        restoreAdmin(backup);
        toast.success('Returned to your admin account');
        window.location.href = returnPath;
        return;
      }
      toast.error('An error occurred while exiting impersonation');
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
    applySession,
    signUp,
    signOut,
    startImpersonation,
    stopImpersonation,
    impersonation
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
