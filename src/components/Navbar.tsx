
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Menu, X } from 'lucide-react';

const Navbar = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const toggleMobileMenu = () => {
    setMobileMenuOpen(!mobileMenuOpen);
  };

  return (
    <header className="bg-white shadow-sm sticky top-0 z-50">
      <div className="container py-4 flex items-center justify-between">
        <Link to="/" className="flex items-center space-x-2">
          <span className="text-2xl font-bold text-edmingle-primary">EdMingle</span>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center space-x-8">
          <Link to="/" className="font-medium text-gray-700 hover:text-edmingle-primary transition-colors">
            Home
          </Link>
          <Link to="/courses" className="font-medium text-gray-700 hover:text-edmingle-primary transition-colors">
            Courses
          </Link>
          <Link to="/" className="font-medium text-gray-700 hover:text-edmingle-primary transition-colors">
            About
          </Link>
          <Link to="/" className="font-medium text-gray-700 hover:text-edmingle-primary transition-colors">
            Contact
          </Link>
        </nav>

        {/* Auth Buttons */}
        <div className="hidden md:flex items-center space-x-4">
          <Button variant="outline" className="border-edmingle-primary text-edmingle-primary hover:bg-edmingle-light">
            Log in
          </Button>
          <Button className="bg-edmingle-primary hover:bg-edmingle-dark text-white">
            Sign up
          </Button>
        </div>

        {/* Mobile Menu Button */}
        <button className="md:hidden" onClick={toggleMobileMenu}>
          {mobileMenuOpen ? (
            <X size={24} className="text-gray-800" />
          ) : (
            <Menu size={24} className="text-gray-800" />
          )}
        </button>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white pb-4">
          <nav className="container flex flex-col space-y-4">
            <Link 
              to="/" 
              className="font-medium text-gray-700 hover:text-edmingle-primary transition-colors py-2"
              onClick={() => setMobileMenuOpen(false)}
            >
              Home
            </Link>
            <Link 
              to="/courses" 
              className="font-medium text-gray-700 hover:text-edmingle-primary transition-colors py-2"
              onClick={() => setMobileMenuOpen(false)}
            >
              Courses
            </Link>
            <Link 
              to="/" 
              className="font-medium text-gray-700 hover:text-edmingle-primary transition-colors py-2"
              onClick={() => setMobileMenuOpen(false)}
            >
              About
            </Link>
            <Link 
              to="/" 
              className="font-medium text-gray-700 hover:text-edmingle-primary transition-colors py-2"
              onClick={() => setMobileMenuOpen(false)}
            >
              Contact
            </Link>
            <div className="flex flex-col space-y-2 pt-2">
              <Button variant="outline" className="border-edmingle-primary text-edmingle-primary hover:bg-edmingle-light w-full">
                Log in
              </Button>
              <Button className="bg-edmingle-primary hover:bg-edmingle-dark text-white w-full">
                Sign up
              </Button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
};

export default Navbar;
