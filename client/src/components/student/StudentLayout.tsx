
import React, { useEffect } from 'react';
import { Outlet, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useSelector } from 'react-redux';
import { RootState } from '@/store/store';
import ProfileCompletionDialog from '@/components/student/ProfileCompletionDialog';
import {
  Sidebar,
  SidebarContent,
  SidebarProvider,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarInset,
  useSidebar,
} from '@/components/ui/sidebar';
import { 
  BookOpen, User, 
  Calendar, Settings, LogOut, LayoutDashboard, Video, Clock, GraduationCap, Menu
} from 'lucide-react';

// Define the sidebar navigation items
const SIDEBAR_ITEMS = [
  { name: 'Dashboard', path: '/student/dashboard', icon: LayoutDashboard },
  { name: 'My Profile', path: '/student/profile', icon: User },
  { name: 'Enrolled Courses', path: '/student/courses', icon: BookOpen },
  { name: 'Extra Class', path: '/student/extra-class', icon: GraduationCap },
  { name: 'Upcoming Classes', path: '/student/upcoming-classes', icon: Clock },
  { name: 'Recordings', path: '/student/recordings', icon: Video },
  { name: 'Subscriptions', path: '/student/subscriptions', icon: Calendar },
  { name: 'Settings', path: '/student/settings', icon: Settings },
  { name: 'Logout', path: '#logout', icon: LogOut }
];

const CloseMobileSidebarOnNavigate = () => {
  const location = useLocation();
  const { setOpenMobile } = useSidebar();

  useEffect(() => {
    setOpenMobile(false);
  }, [location.pathname, setOpenMobile]);

  return null;
};

interface StudentLayoutShellProps {
  getUserInitials: () => string;
  getUserFirstName: () => string;
  avatarUrl?: string;
  handleLogout: (e: React.MouseEvent) => Promise<void>;
}

const StudentLayoutShell = ({
  getUserInitials,
  getUserFirstName,
  avatarUrl,
  handleLogout,
}: StudentLayoutShellProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isMobile, setOpenMobile, toggleSidebar } = useSidebar();

  const handleNavClick = (item: (typeof SIDEBAR_ITEMS)[number]) => (e: React.MouseEvent) => {
    if (item.path === '#logout') {
      void handleLogout(e);
    } else {
      navigate(item.path);
      if (isMobile) {
        setOpenMobile(false);
      }
    }
  };

  return (
    <>
      <CloseMobileSidebarOnNavigate />
      <div className="flex min-h-screen w-full overflow-x-hidden bg-gray-50">
        <Sidebar side="left" collapsible="icon" className="border-r border-gray-200">
          <SidebarContent>
            <div className="flex flex-col items-center border-b border-gray-200 bg-white p-4 sm:p-6">
              <Avatar className="h-16 w-16 border-4 border-white bg-pregnancy101-primary text-white shadow-md sm:h-20 sm:w-20">
                <AvatarFallback className="text-xl font-bold sm:text-2xl">{getUserInitials()}</AvatarFallback>
                <AvatarImage src={avatarUrl} />
              </Avatar>
              <div className="mt-3 text-center">
                <p className="text-sm font-medium text-gray-500">Welcome,</p>
                <p className="text-base font-bold text-gray-800 sm:text-lg">{getUserFirstName()}</p>
              </div>
            </div>
            
            <div className="mt-2 sm:mt-4">
              {SIDEBAR_ITEMS.map((item) => (
                <SidebarMenuItem key={item.path}>
                  <SidebarMenuButton
                    isActive={location.pathname === item.path}
                    onClick={handleNavClick(item)}
                    className={`min-h-11 touch-manipulation ${
                      item.path === '#logout' 
                        ? 'text-red-500 hover:bg-red-50' 
                        : 'text-gray-700 hover:bg-pregnancy101-light hover:text-pregnancy101-primary'
                    } ${
                      location.pathname === item.path 
                        ? 'bg-pregnancy101-light font-medium text-pregnancy101-primary' 
                        : ''
                    }`}
                  >
                    <item.icon className="h-5 w-5 shrink-0" />
                    <span>{item.name}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </div>
          </SidebarContent>
        </Sidebar>

        <SidebarInset className="min-w-0 overflow-x-hidden bg-gray-50">
          <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b border-gray-200 bg-white px-4 md:hidden">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-11 w-11 shrink-0 touch-manipulation text-gray-800 hover:bg-gray-100"
              onClick={toggleSidebar}
              aria-label="Open menu"
            >
              <Menu className="h-7 w-7" strokeWidth={2.25} />
            </Button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-gray-500">Welcome back</p>
              <p className="truncate text-base font-semibold text-gray-800">{getUserFirstName()}</p>
            </div>
          </header>
          <div className="min-w-0 flex-1 overflow-x-hidden">
            <Outlet />
          </div>
        </SidebarInset>
      </div>
    </>
  );
};

const StudentLayout = () => {
  const { user, userRole, loading, signOut } = useAuth();
  const reduxUser = useSelector((state: RootState) => state.user.user);
  const navigate = useNavigate();
  const location = useLocation();
  
  // Check for mandatory info - only redirect if user is coming from signup flow
  useEffect(() => {
    if (!loading && user && userRole === 'student') {
      const storedInfo = localStorage.getItem('mandatoryInfo');
      const isOnMandatoryInfoPage = location.pathname === '/student/mandatory-info';

      // Only the in-session navigation flags indicate a real signup flow.
      // We intentionally do NOT key off localStorage 'tempUserId' here: it is a
      // browser-level leftover from a Google signup and would wrongly force the
      // profile form on every normal login in that browser (and the real signup
      // flow runs under /auth/* anyway, not this guard).
      const isFromSignupFlow = location.state?.fromSignup ||
                              location.state?.fromGoogleSignup ||
                              location.state?.fromOTPVerification;

      // Self-heal: a normal login that isn't part of a signup flow should not
      // carry a stale tempUserId. Clear it so it can never re-trigger the form.
      if (!isFromSignupFlow && localStorage.getItem('tempUserId')) {
        localStorage.removeItem('tempUserId');
      }

      if (isFromSignupFlow) {
        if (!storedInfo) {
          if (!isOnMandatoryInfoPage) {
            navigate('/student/mandatory-info', { replace: true });
          }
        } else {
          try {
            const parsedInfo = JSON.parse(storedInfo);
            if (!parsedInfo.pregnancyStage || parsedInfo.userId !== user.id) {
              localStorage.removeItem('mandatoryInfo');
              if (!isOnMandatoryInfoPage) {
                navigate('/student/mandatory-info', { replace: true });
              }
            }
          } catch {
            localStorage.removeItem('mandatoryInfo');
            if (!isOnMandatoryInfoPage) {
              navigate('/student/mandatory-info', { replace: true });
            }
          }
        }
      }
    }
  }, [user, userRole, loading, navigate, location.pathname, location.state]);
  
  if (loading) {
    return <div className="flex h-screen items-center justify-center">Loading...</div>;
  }

  if (!user || userRole !== 'student') {
    return <Navigate to="/auth/login" replace />;
  }

  const handleLogout = async (e: React.MouseEvent) => {
    e.preventDefault();
    await signOut();
  };

  const getUserInitials = () => {
    if (!reduxUser) return 'ST';
    
    const firstName = reduxUser.first_name || '';
    const lastName = reduxUser.last_name || '';
    
    return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || 'ST';
  };

  const getUserFirstName = () => {
    if (!reduxUser) return 'Student';
    
    const firstName = reduxUser.first_name || '';
    
    return firstName || 'Student';
  };

  return (
    <SidebarProvider defaultOpen={true}>
      <StudentLayoutShell
        getUserInitials={getUserInitials}
        getUserFirstName={getUserFirstName}
        avatarUrl={reduxUser?.avatar_url}
        handleLogout={handleLogout}
      />
      {/* Reminds students to finish their profile after the streamlined signup. */}
      <ProfileCompletionDialog />
    </SidebarProvider>
  );
};

export default StudentLayout;
