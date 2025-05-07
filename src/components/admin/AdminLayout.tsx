
import { useState, ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { 
  Users, BookOpen, Calendar, DollarSign, 
  BarChart, Settings, LogOut, Menu, X, User
} from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

type AdminLayoutProps = {
  children: ReactNode;
};

const AdminLayout = ({ children }: AdminLayoutProps) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { signOut, user, userRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const navItems = [
    { name: 'Dashboard', path: '/admin/dashboard', icon: <BarChart className="h-5 w-5" /> },
    { name: 'Users', path: '/admin/users', icon: <Users className="h-5 w-5" /> },
    { name: 'Courses', path: '/admin/courses', icon: <BookOpen className="h-5 w-5" /> },
    { name: 'Batches', path: '/admin/batches', icon: <Calendar className="h-5 w-5" /> },
    { name: 'Payments', path: '/admin/payments', icon: <DollarSign className="h-5 w-5" /> },
    { name: 'Settings', path: '/admin/settings', icon: <Settings className="h-5 w-5" /> },
  ];

  // If not admin and trying to access admin routes, redirect to home
  if (userRole !== 'admin' && location.pathname.startsWith('/admin')) {
    navigate('/');
    return null;
  }

  return (
    <div className="flex h-screen bg-gray-100">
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
      <Collapsible
        open={sidebarOpen}
        onOpenChange={setSidebarOpen}
        className={`fixed inset-y-0 left-0 z-40 w-64 transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:inset-auto lg:z-auto ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <CollapsibleContent className="flex h-full flex-col bg-white border-r">
          <div className="flex items-center justify-center h-16 border-b">
            <Link to="/" className="text-xl font-bold text-edmingle-primary">
              EdMingle Admin
            </Link>
          </div>
          <div className="flex flex-col flex-1 overflow-y-auto">
            <nav className="flex-1 px-2 py-4 space-y-1">
              {navItems.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center px-4 py-2 text-sm font-medium rounded-lg ${
                    location.pathname === item.path
                      ? 'bg-edmingle-light text-edmingle-primary'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <span className="mr-3">{item.icon}</span>
                  {item.name}
                </Link>
              ))}
              <button
                onClick={() => signOut()}
                className="flex items-center w-full px-4 py-2 mt-5 text-sm font-medium text-red-600 rounded-lg hover:bg-red-50"
              >
                <LogOut className="w-5 h-5 mr-3" />
                Logout
              </button>
            </nav>
          </div>
        </CollapsibleContent>
      </Collapsible>

      {/* Main Content */}
      <div className="flex flex-col flex-1 overflow-hidden">
        {/* Top Navigation */}
        <header className="bg-white border-b">
          <div className="px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-16">
              <div className="lg:hidden">
                <h1 className="text-lg font-medium text-gray-800">EdMingle Admin</h1>
              </div>
              <div className="flex items-center">
                <div className="ml-4 flex items-center md:ml-6">
                  <div className="relative">
                    <div className="flex items-center space-x-3">
                      <div className="flex flex-col text-right">
                        <span className="text-sm font-medium text-gray-700">
                          {user?.user_metadata?.first_name} {user?.user_metadata?.last_name}
                        </span>
                        <span className="text-xs text-gray-500 capitalize">
                          {userRole || 'User'}
                        </span>
                      </div>
                      <div className="bg-gray-200 p-1 rounded-full">
                        <User className="h-6 w-6 text-gray-600" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto bg-gray-50 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
