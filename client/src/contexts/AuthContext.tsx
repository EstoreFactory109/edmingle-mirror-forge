import React, { createContext, useState, useContext, useEffect } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

type AuthContextType = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  userRole: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, firstName: string, lastName: string, contactNumber?: string) => Promise<void>;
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

  useEffect(() => {
    console.log("AuthProvider initialized");
    
    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        console.log("Auth state changed:", event, "User ID:", session?.user?.id, "Session exists:", !!session);
        setSession(session);
        setUser(session?.user ?? null);
        
        if (session?.user) {
          console.log("User authenticated, fetching role for user:", session.user.id);
          // Use setTimeout to prevent potential deadlocks in the Supabase client
          setTimeout(() => {
            fetchUserRole(session.user.id);
          }, 0);
        } else {
          console.log("No user session, clearing role");
          setUserRole(null);
          setLoading(false);
        }
      }
    );

    // THEN check for existing session
    supabase.auth.getSession().then(({ data: { session }, error }) => {
      if (error) {
        console.error("Error getting session:", error);
      }
      console.log("Got initial session:", session?.user?.id, "Session exists:", !!session);
      setSession(session);
      setUser(session?.user ?? null);
      
      if (session?.user) {
        console.log("Initial session found, fetching role for user:", session.user.id);
        fetchUserRole(session.user.id);
      } else {
        console.log("No initial session found");
        setLoading(false);
      }
    });

    return () => {
      console.log("Cleaning up auth subscription");
      subscription.unsubscribe();
    };
  }, []);

  const fetchUserRole = async (userId: string) => {
    try {
      console.log("Fetching role for user:", userId);
      const { data, error } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', userId)
        .single();

      if (error) {
        console.error('Error fetching user role:', error);
        // Don't treat missing profile as fatal error for admin dashboard
        if (error.code === 'PGRST116') {
          console.warn('No profile found for user, defaulting to student role');
          setUserRole('student');
        }
        setLoading(false);
        return;
      }

      if (data) {
        console.log("Successfully fetched user role:", data.role, "for user:", userId);
        setUserRole(data.role);
      } else {
        console.warn("No role data returned for user:", userId);
        setUserRole('student');
      }
    } catch (error) {
      console.error('Exception in fetchUserRole:', error);
      setUserRole('student');
    } finally {
      setLoading(false);
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      setLoading(true);
      const { error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        toast.error(error.message);
        return;
      }

      toast.success('Signed in successfully!');
      
      // Redirect based on user role
      const { data } = await supabase.auth.getUser();
      if (data?.user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', data.user.id)
          .single();
          
        if (profile?.role === 'admin') {
          navigate('/admin/dashboard');
        } else if (profile?.role === 'student') {
          // Always redirect students to student dashboard
          navigate('/student/dashboard');
        } else {
          // Default fallback
          navigate('/student/dashboard');
        }
      } else {
        navigate('/');
      }
    } catch (error) {
      console.error('Error in signIn:', error);
      toast.error('An error occurred during sign in');
    } finally {
      setLoading(false);
    }
  };

  const signUp = async (email: string, password: string, firstName: string, lastName: string, contactNumber = '') => {
    try {
      setLoading(true);
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            first_name: firstName,
            last_name: lastName,
            contact_number: contactNumber
          }
        }
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      toast.success('Signed up successfully! Please check your email for verification.');
    } catch (error) {
      console.error('Error in signUp:', error);
      toast.error('An error occurred during sign up');
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
      navigate('/auth/login');
      toast.success('Signed out successfully!');
    } catch (error) {
      console.error('Error in signOut:', error);
      toast.error('An error occurred during sign out');
    }
  };

  // Create the context value with all required properties
  const contextValue: AuthContextType = {
    session,
    user,
    loading,
    userRole,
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
