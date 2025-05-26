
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

  console.log("RouteGuard - User:", user?.id, "Role:", userRole, "Loading:", loading, "Required roles:", roles);

  useEffect(() => {
    if (!loading) {
      console.log("RouteGuard - Auth loading complete. User exists:", !!user, "User role:", userRole);
      
      if (!user) {
        console.log("RouteGuard - No user, redirecting to login");
        navigate('/auth/login');
      } else if (roles && !roles.includes(userRole || '')) {
        console.log("RouteGuard - User role", userRole, "not in required roles", roles, "redirecting to home");
        navigate('/');
      } else {
        console.log("RouteGuard - Access granted for user", user.id, "with role", userRole);
      }
    }
  }, [user, userRole, loading, navigate, roles]);

  // Show loading while checking authentication
  if (loading) {
    console.log("RouteGuard - Still loading auth state");
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  // Show nothing while redirecting
  if (!user || (roles && !roles.includes(userRole || ''))) {
    console.log("RouteGuard - Access denied, should be redirecting");
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <p>Redirecting...</p>
        </div>
      </div>
    );
  }

  console.log("RouteGuard - Rendering protected content");
  return children ? <>{children}</> : <Outlet />;
};

export default RouteGuard;
