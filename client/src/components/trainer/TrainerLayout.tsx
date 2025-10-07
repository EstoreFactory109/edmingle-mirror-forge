import React from 'react';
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
  BookOpen, Users, Calendar, Video, LayoutDashboard, 
  ClipboardList, Settings, LogOut, User, BarChart3
} from 'lucide-react';

// Define the sidebar navigation items for trainers
const SIDEBAR_ITEMS = [
  { name: 'Dashboard', path: '/trainer/dashboard', icon: LayoutDashboard },
  { name: 'My Profile', path: '/trainer/profile', icon: User },
  { name: 'My Courses', path: '/trainer/courses', icon: BookOpen },
  { name: 'My Batches', path: '/trainer/batches', icon: Users },
  { name: 'Schedule', path: '/trainer/schedule', icon: Calendar },
  { name: 'Recordings', path: '/trainer/recordings', icon: Video },
  { name: 'Attendance', path: '/trainer/attendance', icon: ClipboardList },
  { name: 'Performance Reports', path: '/trainer/reports', icon: BarChart3 },
  { name: 'Settings', path: '/trainer/settings', icon: Settings },
  { name: 'Logout', path: '#logout', icon: LogOut }
];

const TrainerLayout = () => {
  const { user, userRole, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  
  // Handle loading state
  if (loading) {
    return <div className="flex items-center justify-center h-screen">Loading...</div>;
  }

  // Check if user is logged in and has trainer role
  if (!user || userRole !== 'trainer') {
    return <Navigate to="/auth/login" replace />;
  }

  // Handle logout
  const handleLogout = async (e: React.MouseEvent) => {
    e.preventDefault();
    await signOut();
  };

  // Get user initials for avatar fallback
  const getUserInitials = () => {
    if (!user?.user_metadata) return 'TR';
    
    const firstName = user.user_metadata.first_name || '';
    const lastName = user.user_metadata.last_name || '';
    
    return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || 'TR';
  };

  // Get user's full name
  const getUserFullName = () => {
    if (!user?.user_metadata) return 'Trainer User';
    
    const firstName = user.user_metadata.first_name || '';
    const lastName = user.user_metadata.last_name || '';
    
    return `${firstName} ${lastName}`.trim() || 'Trainer User';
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
                <p className="text-xs text-gray-500 mt-1">Trainer</p>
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

export default TrainerLayout;
