
import { ReactNode, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

interface RouteGuardProps {
  children: ReactNode;
  requiredRole?: 'student' | 'trainer' | 'admin';
}

const RouteGuard = ({ children, requiredRole = 'admin' }: RouteGuardProps) => {
  const { user, userRole, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading) {
      if (!user) {
        // Not logged in, redirect to login
        navigate('/auth/login');
      } else if (requiredRole && userRole !== requiredRole) {
        // Does not have required role, redirect to home
        navigate('/');
      }
    }
  }, [user, userRole, loading, navigate, requiredRole]);

  // Show nothing while checking authentication
  if (loading || !user || (requiredRole && userRole !== requiredRole)) {
    return <div className="flex items-center justify-center h-screen">Loading...</div>;
  }

  return <>{children}</>;
};

export default RouteGuard;
