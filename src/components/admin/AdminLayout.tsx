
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
  MessageCircle, 
  Award, 
  FileText,
  ChevronDown,
  ChevronRight,
  Layers,
  BookOpenCheck,
  GraduationCap
} from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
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
        { name: 'Categories', path: '/admin/categories', icon: <Layers className="h-4 w-4" /> },
      ]
    },
    { 
      name: 'Users', 
      path: '/admin/users', 
      icon: <Users className="h-5 w-5" />,
      hasDropdown: true 
    },
    { 
      name: 'Marketing', 
      path: '#', 
      icon: <ChartIcon className="h-5 w-5" />,
      hasDropdown: true
    },
    { 
      name: 'Sales', 
      path: '/admin/payments', 
      icon: <DollarSign className="h-5 w-5" />,
      hasDropdown: true
    },
    { 
      name: 'Analytics', 
      path: '#', 
      icon: <BarChart className="h-5 w-5" />,
      hasDropdown: true
    },
    { 
      name: 'Reports', 
      path: '#', 
      icon: <FileText className="h-5 w-5" />,
      hasDropdown: true
    },
    { 
      name: 'Settings', 
      path: '/admin/settings', 
      icon: <Settings className="h-5 w-5" />,
      hasDropdown: true
    },
    { name: 'Certificates', path: '#', icon: <Award className="h-5 w-5" /> },
    { name: 'Exams/Tests', path: '#', icon: <FileText className="h-5 w-5" /> },
    { name: 'Discussions', path: '#', icon: <MessageCircle className="h-5 w-5" /> },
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
                        (item.children && item.children.some(child => location.pathname === child.path))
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
                              location.pathname === child.path
                                ? 'bg-gray-700 text-white'
                                : 'text-gray-300 hover:bg-gray-600 hover:text-white'
                            }`}
                          >
                            <span className="mr-2">{child.icon}</span>
                            <span>{child.name}</span>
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

// Custom marketing icon as shown in the image
const ChartIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 3v18h18"></path>
    <path d="M7 14l3-3 4 4 5-5"></path>
    <path d="M18 9v5h-5"></path>
  </svg>
);

export default AdminLayout;
