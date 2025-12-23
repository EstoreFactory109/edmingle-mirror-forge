
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useIsMobile } from '@/hooks/use-mobile';
import { useAuth } from '@/contexts/AuthContext';

const Navbar = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const isMobile = useIsMobile();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const navigate = useNavigate();
  
  // Use try/catch to help debug the useAuth issue
  let user, userRole, signOut;
  try {
    // Access auth context safely
    const auth = useAuth();
    user = auth.user;
    userRole = auth.userRole;
    signOut = auth.signOut;
    console.log("Navbar: Auth context accessed successfully", { user: user?.id, userRole });
  } catch (error) {
    console.error("Error accessing auth context in Navbar:", error);
    // Provide fallbacks to prevent rendering errors
    user = null;
    userRole = null;
    signOut = () => console.error("Auth not available");
  }

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        isScrolled ? 'bg-white shadow-md py-3' : 'bg-transparent py-5'
      }`}
    >
      <div className="container flex justify-between items-center">
        <Link
          to="/"
          className="flex items-center space-x-2"
        >
          <img 
            src="/logo.jpg" 
            alt="Pregnancy101 Logo" 
            className="h-8 w-8 rounded-full object-cover"
          />
          <span className="text-2xl font-bold text-pregnancy101-primary">Pregnancy101</span>
        </Link>

        {isMobile ? (
          <div>
            <Button
              variant="ghost"
              size="sm"
              className={isScrolled ? 'text-gray-800' : 'text-white'}
              onClick={() => setIsMenuOpen(!isMenuOpen)}
            >
              {isMenuOpen ? 'Close' : 'Menu'}
            </Button>
            {isMenuOpen && (
              <div className="absolute top-16 right-0 w-full bg-white shadow-lg p-4 space-y-3">
                <Link
                  to="/courses"
                  className="block px-4 py-2 text-gray-800 hover:text-pregnancy101-primary rounded transition-colors duration-200"
                  onClick={() => setIsMenuOpen(false)}
                >
                  Courses
                </Link>
                
                {user ? (
                  <>
                    {userRole === 'admin' && (
                      <Link
                        to="/admin/dashboard"
                        className="block px-4 py-2 text-gray-800 hover:text-pregnancy101-primary rounded transition-colors duration-200"
                        onClick={() => setIsMenuOpen(false)}
                      >
                        Admin Dashboard
                      </Link>
                    )}
                    {userRole === 'student' && (
                      <Link
                        to="/student/dashboard"
                        className="block px-4 py-2 text-gray-800 hover:bg-gray-100 rounded"
                        onClick={() => setIsMenuOpen(false)}
                      >
                        Student Dashboard
                      </Link>
                    )}
                    {userRole === 'trainer' && (
                      <Link
                        to="/trainer/dashboard"
                        className="block px-4 py-2 text-gray-800 hover:bg-gray-100 rounded"
                        onClick={() => setIsMenuOpen(false)}
                      >
                        Trainer Dashboard
                      </Link>
                    )}
                    <button
                      onClick={() => {
                        signOut();
                        setIsMenuOpen(false);
                      }}
                      className="block w-full text-left px-4 py-2 text-gray-800 hover:text-pregnancy101-primary rounded transition-colors duration-200"
                    >
                      Sign Out
                    </button>
                  </>
                ) : (
                  <Link
                    to="/auth/login"
                    className="block px-4 py-2 text-gray-800 hover:bg-gray-100 rounded"
                    onClick={() => setIsMenuOpen(false)}
                  >
                    Sign In
                  </Link>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center space-x-6">
            <Link
              to="/courses"
              className="text-base font-medium transition-colors duration-200 text-gray-800 hover:text-pregnancy101-primary"
            >
              Courses
            </Link>
            
            {user ? (
              <>
                {userRole === 'admin' && (
                  <Link
                    to="/admin/dashboard"
                    className="text-base font-medium transition-colors duration-200 text-gray-800 hover:text-pregnancy101-primary"
                  >
                    Admin Dashboard
                  </Link>
                )}
                {userRole === 'student' && (
                  <Link
                    to="/student/dashboard"
                    className={`text-base font-medium ${
                      isScrolled ? 'text-gray-800' : 'text-white'
                    } hover:opacity-80`}
                  >
                    Student Dashboard
                  </Link>
                )}
                {userRole === 'trainer' && (
                  <Link
                    to="/trainer/dashboard"
                    className={`text-base font-medium ${
                      isScrolled ? 'text-gray-800' : 'text-white'
                    } hover:opacity-80`}
                  >
                    Trainer Dashboard
                  </Link>
                )}
                <Button 
                  onClick={signOut} 
                  variant={isScrolled ? "outline" : "secondary"}
                  className="text-gray-800 hover:text-pregnancy101-primary transition-colors duration-200"
                >
                  Sign Out
                </Button>
              </>
            ) : (
              <Link to="/auth/login">
                <Button 
                  variant={isScrolled ? "outline" : "secondary"}
                >
                  Sign In
                </Button>
              </Link>
            )}
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
