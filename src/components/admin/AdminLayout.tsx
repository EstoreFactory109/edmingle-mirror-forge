import { useState, ReactNode, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { 
  BarChart, 
  BookOpen, 
  Calendar, 
  DollarSign, 
  Users, 
  Settings, 
  LogOut, 
  Menu, 
  X, 
  Layers,
  ChevronDown,
  ChevronRight,
  BookOpenCheck,
  Webhook,
  FileText,
  Tag
} from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

type AdminLayoutProps = {
  children: ReactNode;
};

type NavItem = {
  name: string;
  path: string;
  icon: JSX.Element;
  hasDropdown?: boolean;
  children?: NavItem[];
  isNew?: boolean;
};

const AdminLayout = ({ children }: AdminLayoutProps) => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const { signOut, user, userRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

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

  const navItems: NavItem[] = [
    { name: 'Dashboard', path: '/admin/dashboard', icon: <BarChart className="h-5 w-5" /> },
    { 
      name: 'Course delivery', 
      path: '#', 
      icon: <BookOpen className="h-5 w-5" />,
      hasDropdown: true,
      children: [
        { name: 'Courses', path: '/admin/courses', icon: <BookOpenCheck className="h-4 w-4" /> },
        { name: 'Batches', path: '/admin/batches', icon: <Calendar className="h-4 w-4" /> },
        { name: 'Sessions', path: '/admin/sessions', icon: <Calendar className="h-4 w-4" /> },
        { name: 'Curriculum', path: '/admin/curriculum', icon: <FileText className="h-4 w-4 text-blue-500" />, isNew: true },
        { name: 'Categories', path: '/admin/categories', icon: <Layers className="h-4 w-4" /> },
      ]
    },
    { 
      name: 'Users', 
      path: '/admin/users', 
      icon: <Users className="h-5 w-5" />, 
      hasDropdown: true,
      children: [
        { name: 'Learners', path: '/admin/users/learner', icon: <Users className="h-4 w-4" /> },
        { name: 'Admins & Instructors', path: '/admin/users/admins-instructors', icon: <Users className="h-4 w-4" /> },
        { name: 'New Enrollment', path: '/admin/users/new-enrollment', icon: <Users className="h-4 w-4" /> },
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
    { name: 'Settings', path: '/admin/settings', icon: <Settings className="h-5 w-5" /> },
  ];

  // Check if current path matches any of the child routes and open the corresponding group
  useEffect(() => {
    navItems.forEach(item => {
      if (item.children) {
        const hasActiveChild = item.children.some(child => location.pathname === child.path);
        if (hasActiveChild && !isGroupOpen(item.name)) {
          setOpenGroups(prev => [...prev, item.name]);
        }
      }
    });
  }, [location.pathname]);

  // If not admin and trying to access admin routes, redirect to home
  if (userRole !== 'admin' && location.pathname.startsWith('/admin')) {
    navigate('/');
    return null;
  }

  return (
    <div className="flex h-screen overflow-hidden">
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
          <div className="flex items-center px-6 py-4">
            <Avatar className="h-8 w-8 rounded-full bg-gray-700">
              <AvatarFallback>P</AvatarFallback>
            </Avatar>
            <span className="ml-3 text-sm font-semibold">Pregnancy 101</span>
          </div>
          
          {/* Navigation */}
          <div className="flex flex-col flex-1 overflow-y-auto">
            <nav className="flex-1 px-3 py-2 space-y-1">
              {navItems.map((item) => (
                item.hasDropdown && item.children ? (
                  <div key={item.name} className="mb-1">
                    <button 
                      onClick={() => toggleGroup(item.name)}
                      className={`flex items-center justify-between w-full px-3 py-2 text-sm rounded-md ${
                        location.pathname.startsWith(item.path !== '#' ? item.path : '/not-matching') || 
                        (item.children && item.children.some(child => location.pathname.includes(child.path)))
                          ? 'bg-gray-700 text-white'
                          : 'text-gray-300 hover:bg-gray-700 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center">
                        <span className="mr-3">{item.icon}</span>
                        <span>{item.name}</span>
                      </div>
                      {isGroupOpen(item.name) ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>
                    
                    {isGroupOpen(item.name) && item.children && (
                      <div className="ml-6 mt-1 space-y-1">
                        {item.children.map(child => (
                          <Link
                            key={child.name}
                            to={child.path}
                            className={`flex items-center pl-3 pr-2 py-2 text-sm rounded-md ${
                              location.pathname.includes(child.path)
                                ? 'bg-gray-700 text-white'
                                : 'text-gray-300 hover:bg-gray-600 hover:text-white'
                            }`}
                          >
                            <span className="mr-2">{child.icon}</span>
                            <span>{child.name}</span>
                            {child.isNew && (
                              <span className="ml-2 bg-blue-100 text-blue-600 text-xs px-2 py-0.5 rounded-full font-bold">NEW</span>
                            )}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <Link
                    key={item.name}
                    to={item.path}
                    className={`flex items-center justify-between px-3 py-2 text-sm rounded-md ${
                      location.pathname === item.path
                        ? 'bg-gray-700 text-white'
                        : 'text-gray-300 hover:bg-gray-700 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center">
                      <span className="mr-3">{item.icon}</span>
                      <span>{item.name}</span>
                    </div>
                    {item.hasDropdown && (
                      <ChevronRight className="h-4 w-4" />
                    )}
                  </Link>
                )
              ))}
            </nav>
          </div>
          
          {/* User profile */}
          <div className="p-3">
            <div className="flex items-center justify-between bg-gray-800 p-2 rounded-md">
              <div className="flex items-center">
                <div className="relative">
                  <Avatar className="h-8 w-8 rounded-full bg-purple-500">
                    <AvatarFallback>{getInitials()}</AvatarFallback>
                  </Avatar>
                  <span className="absolute right-0 bottom-0 h-2 w-2 rounded-full bg-green-400 border border-white"></span>
                </div>
                <div className="ml-3">
                  <p className="text-sm font-medium text-white">
                    {user?.user_metadata?.first_name} {user?.user_metadata?.last_name}
                  </p>
                  <p className="text-xs text-gray-400 uppercase">
                    SUPER ADMIN
                  </p>
                </div>
              </div>
              
              <Button 
                variant="ghost" 
                size="icon" 
                className="text-gray-400 hover:text-white"
                onClick={signOut}
              >
                <LogOut className="h-5 w-5" />
              </Button>
            </div>
          </div>
        </div>
      </div>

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
