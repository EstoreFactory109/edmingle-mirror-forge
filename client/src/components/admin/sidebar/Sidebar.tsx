
import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { 
  BarChart, 
  BookOpen, 
  Calendar, 
  Clock,
  DollarSign, 
  Users, 
  Settings, 
  Menu, 
  X, 
  Layers,
  BookOpenCheck,
  Webhook,
  FileText,
  Tag,
  User,
  Lock,
  Building,
  Sliders,
  Mail,
  MessageSquare
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import NavItem, { NavItemType } from './NavItem';
import UserProfile from './UserProfile';
import SidebarLogo from './SidebarLogo';
import { User as SuperbaseUser } from '@supabase/supabase-js';

type SidebarProps = {
  user: SuperbaseUser | null;
  signOut: () => void;
};

const Sidebar = ({ user, signOut }: SidebarProps) => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const location = useLocation();

  // Get user initials for avatar
  const getInitials = () => {
    const firstName = user?.user_metadata?.first_name || '';
    const lastName = user?.user_metadata?.last_name || '';
    return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
  };

  const toggleGroup = (groupName: string) => {
    setOpenGroups(prevState => 
      prevState.includes(groupName) 
        ? prevState.filter(name => name !== groupName)
        : [...prevState, groupName]
    );
  };

  const isGroupOpen = (groupName: string) => {
    return openGroups.includes(groupName);
  };

  const navItems: NavItemType[] = [
    { name: 'Dashboard', path: '/admin/dashboard', icon: <BarChart className="h-5 w-5" /> },
    { 
      name: 'Course delivery', 
      path: '#', 
      icon: <BookOpen className="h-5 w-5" />,
      hasDropdown: true,
      children: [
        { name: 'Courses', path: '/admin/courses', icon: <BookOpenCheck className="h-4 w-4" /> },
        { name: 'Batches', path: '/admin/batches', icon: <Calendar className="h-4 w-4" /> },
        { name: 'Schedules', path: '/admin/schedules', icon: <Clock className="h-4 w-4" /> },
        { name: 'Sessions', path: '/admin/sessions', icon: <Calendar className="h-4 w-4" /> },
        { name: 'Curriculum', path: '/admin/curriculum', icon: <FileText className="h-4 w-4" />, isNew: true },
        { name: 'Categories', path: '/admin/categories', icon: <Layers className="h-4 w-4" /> },
        { name: 'Submissions', path: '/admin/submissions', icon: <FileText className="h-4 w-4" /> },
        { name: 'Recordings', path: '/admin/recordings', icon: <FileText className="h-4 w-4" /> },
      ]
    },
    { 
      name: 'Users', 
      path: '#', 
      icon: <Users className="h-5 w-5" />, 
      hasDropdown: true,
      children: [
        { name: 'All Users', path: '/admin/users', icon: <Users className="h-4 w-4" /> },
        { name: 'Learners', path: '/admin/learners', icon: <Users className="h-4 w-4" /> },
        { name: 'Trainers', path: '/admin/admins-instructors', icon: <Users className="h-4 w-4" /> },
        { name: 'New Enrollment', path: '/admin/new-enrollment', icon: <Users className="h-4 w-4" /> },
      ]
    },
    { 
      name: 'Sales', 
      path: '#', 
      icon: <DollarSign className="h-5 w-5" />,
      hasDropdown: true,
      children: [
        { name: 'Payments Transactions', path: '/admin/sales/transactions', icon: <DollarSign className="h-4 w-4" /> },
        { name: 'Payment Settlements', path: '/admin/sales/settlements', icon: <DollarSign className="h-4 w-4" /> },
        { name: 'Fee Details', path: '/admin/sales/fee-details', icon: <FileText className="h-4 w-4" /> },
        { name: 'Promo Codes', path: '/admin/sales/promo-codes', icon: <Tag className="h-4 w-4" /> },
      ]
    },
    { 
      name: 'Reports', 
      path: '#', 
      icon: <BarChart className="h-5 w-5" />,
      hasDropdown: true,
      children: [
        { name: 'Sales', path: '/admin/reports/sales', icon: <DollarSign className="h-4 w-4" /> },
        { name: 'Enrollments', path: '/admin/reports/enrollments', icon: <Users className="h-4 w-4" /> },
        { name: 'Payments', path: '/admin/reports/payments', icon: <DollarSign className="h-4 w-4" /> },
        { name: 'Attendance', path: '/admin/reports/attendance', icon: <Calendar className="h-4 w-4" /> },
        { name: 'Course Wise Enrollments', path: '/admin/reports/course-wise-enrollments', icon: <BookOpen className="h-4 w-4" /> },
        { name: 'Promo Code Statistics', path: '/admin/reports/promo-code-statistics', icon: <Tag className="h-4 w-4" /> },
      ]
    },
    { name: 'Integrations', path: '/admin/integrations', icon: <Webhook className="h-5 w-5" /> },
    { 
      name: 'Settings', 
      path: '/admin/settings', 
      icon: <Settings className="h-5 w-5" />,
      hasDropdown: true,
      children: [
        { name: 'Your Profile', path: '/admin/settings/your-profile', icon: <User className="h-4 w-4" /> },
        { name: 'Change Password', path: '/admin/settings/change-password', icon: <Lock className="h-4 w-4" /> },
        { name: 'Branches', path: '/admin/settings/branches', icon: <Building className="h-4 w-4" /> },
        { name: 'General Preferences', path: '/admin/settings/general-preferences', icon: <Settings className="h-4 w-4" /> },
        { name: 'Email Notification', path: '/admin/settings/email-notification', icon: <Mail className="h-4 w-4" /> },
        { name: 'SMS Notification', path: '/admin/settings/sms-notification', icon: <MessageSquare className="h-4 w-4" /> },
        { name: 'Field Customisation', path: '/admin/settings/field-customisation', icon: <Sliders className="h-4 w-4" /> },
        { name: 'Roles and Permissions', path: '/admin/settings/roles-permissions', icon: <Users className="h-4 w-4" /> },
        { name: 'Website & App Setup', path: '/admin/settings/website-app-setup', icon: <Settings className="h-4 w-4" /> },
      ]
    },
  ];

  // Check if current path matches any of the child routes and open the corresponding group
  useEffect(() => {
    navItems.forEach(item => {
      if (item.children) {
        const hasActiveChild = item.children.some(child => location.pathname === child.path || location.pathname.startsWith(child.path + '/'));
        if (hasActiveChild && !isGroupOpen(item.name)) {
          setOpenGroups(prev => [...prev, item.name]);
        }
      }
    });
  }, [location.pathname]);

  return (
    <>
      {/* Mobile sidebar toggle */}
      <div className="lg:hidden fixed top-4 left-4 z-50">
        <Button 
          variant="outline" 
          size="icon" 
          onClick={() => setSidebarOpen(!sidebarOpen)}
        >
          {sidebarOpen ? <X /> : <Menu />}
        </Button>
      </div>

      {/* Sidebar */}
      <div 
        className={`fixed inset-y-0 left-0 z-40 w-64 transform transition-transform duration-300 ease-in-out bg-[#111827] text-white lg:translate-x-0 lg:static lg:inset-auto lg:z-auto ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-full flex-col">
          {/* Organization logo/name */}
          <SidebarLogo />
          
          {/* Navigation */}
          <div className="flex flex-col flex-1 overflow-y-auto">
            <nav className="flex-1 px-3 py-2 space-y-1">
              {navItems.map((item) => (
                <NavItem 
                  key={item.name}
                  item={item} 
                  isGroupOpen={isGroupOpen} 
                  toggleGroup={toggleGroup}
                  location={location}
                />
              ))}
            </nav>
          </div>
          
          {/* User profile */}
          <UserProfile 
            user={user} 
            signOut={signOut}
            getInitials={getInitials}
          />
        </div>
      </div>
    </>
  );
};

export default Sidebar;
