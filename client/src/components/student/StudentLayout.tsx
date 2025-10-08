
import React, { useEffect } from 'react';
import { Outlet, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import {
  Sidebar,
  SidebarContent,
  SidebarProvider,
  SidebarMenuItem,
  SidebarMenuButton,
} from '@/components/ui/sidebar';
import { 
  BookOpen, User, Star, Award, ShoppingCart, 
  Calendar, FileText, Settings, LogOut, LayoutDashboard, Video
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

// Define the sidebar navigation items
const SIDEBAR_ITEMS = [
  { name: 'Dashboard', path: '/student/dashboard', icon: LayoutDashboard },
  { name: 'My Profile', path: '/student/profile', icon: User },
  { name: 'Enrolled Courses', path: '/student/courses', icon: BookOpen },
  { name: 'Recordings', path: '/student/recordings', icon: Video },
  { name: 'Wishlist', path: '/student/wishlist', icon: Star },
  { name: 'Reviews', path: '/student/reviews', icon: Star },
  { name: 'My Quiz Attempts', path: '/student/quiz-attempts', icon: Award },
  { name: 'Order History', path: '/student/order-history', icon: ShoppingCart },
  { name: 'Subscriptions', path: '/student/subscriptions', icon: Calendar },
  { name: 'Question & Answer', path: '/student/qa', icon: FileText },
  { name: 'Calendar', path: '/student/calendar', icon: Calendar },
  { name: 'Settings', path: '/student/settings', icon: Settings },
  { name: 'Logout', path: '#logout', icon: LogOut }
];

const StudentLayout = () => {
  const { user, userRole, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  
  // Check for mandatory info
  useEffect(() => {
    if (!loading && user && userRole === 'student') {
      const storedInfo = localStorage.getItem('mandatoryInfo');
      const isOnMandatoryInfoPage = location.pathname === '/student/mandatory-info';
      
      if (!storedInfo || !JSON.parse(storedInfo).contactNumber || !JSON.parse(storedInfo).pregnancyStage) {
        // User hasn't completed mandatory info
        if (!isOnMandatoryInfoPage) {
          navigate('/student/mandatory-info', { replace: true });
        }
      } else {
        // Verify the mandatory info belongs to current user
        const parsedInfo = JSON.parse(storedInfo);
        if (parsedInfo.userId !== user.id) {
          localStorage.removeItem('mandatoryInfo');
          if (!isOnMandatoryInfoPage) {
            navigate('/student/mandatory-info', { replace: true });
          }
        }
      }
    }
  }, [user, userRole, loading, navigate, location.pathname]);
  
  // Handle loading state
  if (loading) {
    return <div className="flex items-center justify-center h-screen">Loading...</div>;
  }

  // Check if user is logged in and has the appropriate role
  if (!user || userRole !== 'student') {
    return <Navigate to="/auth/login" replace />;
  }

  // Handle logout
  const handleLogout = async (e: React.MouseEvent) => {
    e.preventDefault();
    await signOut();
  };

  // Get user initials for avatar fallback
  const getUserInitials = () => {
    if (!user?.user_metadata) return 'ST';
    
    const firstName = user.user_metadata.first_name || '';
    const lastName = user.user_metadata.last_name || '';
    
    return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || 'ST';
  };

  // Get user's full name
  const getUserFullName = () => {
    if (!user?.user_metadata) return 'Student User';
    
    const firstName = user.user_metadata.first_name || '';
    const lastName = user.user_metadata.last_name || '';
    
    return `${firstName} ${lastName}`.trim() || 'Student User';
  };

  return (
    <SidebarProvider defaultOpen={true}>
      <div className="flex min-h-screen w-full bg-gray-50">
        <Sidebar side="left" collapsible="icon" className="border-r border-gray-200">
          <SidebarContent>
            <div className="flex flex-col items-center p-6 border-b border-gray-200 bg-white">
              <Avatar className="w-20 h-20 bg-pregnancy101-primary text-white border-4 border-white shadow-md">
                <AvatarFallback className="text-2xl font-bold">{getUserInitials()}</AvatarFallback>
                <AvatarImage src={user.user_metadata?.avatar_url} />
              </Avatar>
              <div className="mt-3 text-center">
                <p className="text-sm font-medium text-gray-500">Welcome,</p>
                <p className="text-lg font-bold text-gray-800">{getUserFullName()}</p>
              </div>
            </div>
            
            <div className="mt-4">
              {SIDEBAR_ITEMS.map((item) => (
                <SidebarMenuItem key={item.path}>
                  <SidebarMenuButton
                    isActive={location.pathname === item.path}
                    onClick={item.path === '#logout' ? handleLogout : () => navigate(item.path)}
                    className={`${
                      item.path === '#logout' 
                        ? 'text-red-500 hover:bg-red-50' 
                        : 'hover:bg-pregnancy101-light hover:text-pregnancy101-primary'
                    } ${
                      location.pathname === item.path 
                        ? 'bg-pregnancy101-light text-pregnancy101-primary font-medium' 
                        : 'text-gray-700'
                    }`}
                  >
                    <item.icon className="w-5 h-5" />
                    <span>{item.name}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </div>
          </SidebarContent>
        </Sidebar>

        <div className="flex-1 flex flex-col overflow-auto">
          <Outlet />
        </div>
      </div>
    </SidebarProvider>
  );
};

export default StudentLayout;
