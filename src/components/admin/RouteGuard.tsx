
import { ReactNode, useEffect } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

interface RouteGuardProps {
  children?: ReactNode;
  roles?: string[];
}

const RouteGuard = ({ children, roles = ['admin'] }: RouteGuardProps) => {
  const { user, userRole, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading) {
      if (!user) {
        // Not logged in, redirect to login
        navigate('/auth/login');
      } else if (roles && !roles.includes(userRole)) {
        // Does not have required role, redirect to home
        navigate('/');
      }
    }
  }, [user, userRole, loading, navigate, roles]);

  // Show nothing while checking authentication
  if (loading || !user || (roles && !roles.includes(userRole))) {
    return <div className="flex items-center justify-center h-screen">Loading...</div>;
  }

  return children ? <>{children}</> : <Outlet />;
};

export default RouteGuard;
