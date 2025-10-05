
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';

const HeroSection = () => {
  return (
    <section className="bg-gradient-to-br from-pregnancy101-light to-white py-16 md:py-24">
      <div className="container">
        <div className="flex flex-col md:flex-row items-center justify-between">
          <div className="md:w-1/2 mb-12 md:mb-0 animate-fade-in">
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-gray-900 mb-6">
              Revolutionize Your <span className="text-[#d9176d]">Learning</span> Experience
            </h1>
            <p className="text-lg md:text-xl text-gray-700 mb-8 max-w-lg">
              Access high-quality courses, connect with expert instructors, and advance your skills on our comprehensive education platform.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Button asChild size="lg" className="text-white text-lg transition-colors duration-200" style={{ backgroundColor: '#d9176d' }} onMouseEnter={(e) => e.target.style.backgroundColor = '#c0155f'} onMouseLeave={(e) => e.target.style.backgroundColor = '#d9176d'}>
                <Link to="/courses">
                  Browse Courses
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="text-lg transition-colors duration-200" style={{ borderColor: '#d9176d', color: '#d9176d' }} onMouseEnter={(e) => { e.target.style.backgroundColor = '#d9176d'; e.target.style.color = 'white'; }} onMouseLeave={(e) => { e.target.style.backgroundColor = 'transparent'; e.target.style.color = '#d9176d'; }}>
                <Link to="/">
                  Learn More
                </Link>
              </Button>
            </div>
          </div>
          
          <div className="md:w-1/2 flex justify-center md:justify-end animate-fade-in" style={{ animationDelay: '0.2s' }}>
            <div className="relative">
              <div className="absolute -inset-1 bg-gradient-to-r from-pregnancy101-primary to-pregnancy101-secondary rounded-2xl blur-sm"></div>
              <img 
                src="https://images.unsplash.com/photo-1523240795612-9a054b0db644?ixlib=rb-4.0.3&ixid=MnwxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8&auto=format&fit=crop&w=880&q=80" 
                alt="Students learning together" 
                className="relative w-full h-auto rounded-2xl shadow-lg object-cover max-w-md"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
