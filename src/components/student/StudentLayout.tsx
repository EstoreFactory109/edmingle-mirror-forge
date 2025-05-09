
import React from 'react';
import { Outlet, Navigate, useNavigate } from 'react-router-dom';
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

// Define the sidebar navigation items
const SIDEBAR_ITEMS = [
  { name: 'Dashboard', path: '/student/dashboard', icon: 'dashboard' },
  { name: 'My Profile', path: '/student/profile', icon: 'user' },
  { name: 'Enrolled Courses', path: '/student/courses', icon: 'book' },
  { name: 'Wishlist', path: '/student/wishlist', icon: 'star' },
  { name: 'Reviews', path: '/student/reviews', icon: 'star-half' },
  { name: 'My Quiz Attempts', path: '/student/quiz-attempts', icon: 'award' },
  { name: 'Order History', path: '/student/order-history', icon: 'shopping-cart' },
  { name: 'Subscriptions', path: '/student/subscriptions', icon: 'calendar' },
  { name: 'Question & Answer', path: '/student/qa', icon: 'file-text' },
  { name: 'Calendar', path: '/student/calendar', icon: 'calendar' },
  { name: 'Settings', path: '/student/settings', icon: 'settings' },
  { name: 'Logout', path: '#logout', icon: 'log-out' }
];

const StudentLayout = () => {
  const { user, userRole, loading, signOut } = useAuth();
  const navigate = useNavigate();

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
      <div className="flex min-h-screen w-full">
        <Sidebar side="left" collapsible="icon">
          <SidebarContent>
            <div className="flex flex-col items-center p-4 border-b border-gray-200">
              <Avatar className="w-20 h-20 bg-edmingle-primary text-white">
                <AvatarFallback className="text-2xl">{getUserInitials()}</AvatarFallback>
                <AvatarImage src={user.user_metadata?.avatar_url} />
              </Avatar>
              <div className="mt-2 text-center">
                <p className="text-sm font-medium">Hello,</p>
                <p className="text-lg font-bold">{getUserFullName()}</p>
              </div>
            </div>
            
            <div className="mt-2">
              {SIDEBAR_ITEMS.map((item) => (
                <SidebarMenuItem key={item.path}>
                  <SidebarMenuButton
                    isActive={location.pathname === item.path}
                    onClick={item.path === '#logout' ? handleLogout : () => navigate(item.path)}
                    className={item.path === '#logout' ? 'text-red-500 hover:text-red-600' : ''}
                  >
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
