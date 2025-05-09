
import { ReactNode, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import Sidebar from './sidebar/Sidebar';

type AdminLayoutProps = {
  children: ReactNode;
};

const AdminLayout = ({ children }: AdminLayoutProps) => {
  const { signOut, user, userRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    // Redirect to your-profile subpage when clicking the main settings route
    if (location.pathname === '/admin/settings') {
      navigate('/admin/settings/your-profile');
    }
  }, [location.pathname, navigate]);

  // If not admin and trying to access admin routes, redirect to home
  if (userRole !== 'admin' && location.pathname.startsWith('/admin')) {
    navigate('/');
    return null;
  }

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar Component */}
      <Sidebar user={user} signOut={signOut} />

      {/* Main Content */}
      <div className="flex flex-col flex-1 overflow-hidden">
        {/* Page Content */}
        <main className="flex-1 overflow-y-auto bg-gray-50 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
