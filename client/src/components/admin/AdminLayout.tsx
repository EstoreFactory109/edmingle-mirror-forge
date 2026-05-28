
import { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import Sidebar from './sidebar/Sidebar';
import AiChatBubble from './ai/AiChatBubble';

type AdminLayoutProps = {
  children: ReactNode;
};

const AdminLayout = ({ children }: AdminLayoutProps) => {
  const { signOut, user, userRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  // If not admin and trying to access admin routes, redirect to home
  if (userRole !== 'admin' && location.pathname.startsWith('/admin')) {
    navigate('/');
    return null;
  }

  return (
    <div className="flex h-screen overflow-hidden bg-gray-100">
      {/* Sidebar Component */}
      <Sidebar user={user} signOut={signOut} />

      {/* Main Content */}
      <div className="flex flex-col flex-1 overflow-hidden">
        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>

      <AiChatBubble />
    </div>
  );
};

export default AdminLayout;
