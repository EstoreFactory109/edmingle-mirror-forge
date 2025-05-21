
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import HeroSection from "@/components/HeroSection";
import FeatureCard from "@/components/FeatureCard";
import { useAuth } from "@/contexts/AuthContext";

const Index = () => {
  const { user } = useAuth();
  
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      
      <main className="flex-grow">
        <HeroSection />
        
        {/* Student Dashboard Link for Logged In Users */}
        {user && (
          <div className="container text-center py-8">
            <div className="flex flex-col items-center gap-4">
              <Button asChild size="lg" className="bg-edmingle-primary hover:bg-edmingle-dark">
                <Link to="/student/dashboard">Go to Student Dashboard</Link>
              </Button>
              
              <p className="text-gray-600">
                Visit your dashboard to view enrolled courses and continue learning
              </p>
            </div>
          </div>
        )}
        
        {/* Features Section */}
        <section className="section bg-white">
          <div className="container">
            <div className="text-center mb-12">
              <h2 className="text-3xl md:text-4xl font-bold mb-4">Why Choose EdMingle?</h2>
              <p className="text-gray-600 max-w-3xl mx-auto">
                Our platform offers a comprehensive suite of tools and features designed to enhance the learning experience for students and educators alike.
              </p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <FeatureCard 
                icon={<svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                </svg>}
                title="Extensive Course Library"
                description="Access thousands of courses across various subjects, taught by industry experts and experienced educators."
                delay="0.1s"
              />
              
              <FeatureCard 
                icon={<svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>}
                title="Interactive Learning"
                description="Engage with course content through interactive lessons, quizzes, and real-time feedback to enhance retention."
                delay="0.2s"
              />
              
              <FeatureCard 
                icon={<svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>}
                title="Learn at Your Own Pace"
                description="Our flexible platform allows you to learn whenever and wherever is most convenient for you, with lifetime access to purchased courses."
                delay="0.3s"
              />
            </div>
          </div>
        </section>
        
        {/* Stats Section */}
        <section className="section bg-edmingle-light">
          <div className="container">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-8 text-center">
              <div className="bg-white p-8 rounded-xl shadow-sm">
                <div className="text-4xl font-bold text-edmingle-primary mb-2">10K+</div>
                <div className="text-gray-600">Online Courses</div>
              </div>
              <div className="bg-white p-8 rounded-xl shadow-sm">
                <div className="text-4xl font-bold text-edmingle-primary mb-2">500+</div>
                <div className="text-gray-600">Expert Instructors</div>
              </div>
              <div className="bg-white p-8 rounded-xl shadow-sm">
                <div className="text-4xl font-bold text-edmingle-primary mb-2">1M+</div>
                <div className="text-gray-600">Active Students</div>
              </div>
              <div className="bg-white p-8 rounded-xl shadow-sm">
                <div className="text-4xl font-bold text-edmingle-primary mb-2">95%</div>
                <div className="text-gray-600">Success Rate</div>
              </div>
            </div>
          </div>
        </section>
        
        {/* CTA Section */}
        <section className="section bg-gradient-to-r from-edmingle-primary to-edmingle-dark text-white">
          <div className="container">
            <div className="text-center max-w-3xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold mb-6">Ready to Transform Your Learning Journey?</h2>
              <p className="text-xl mb-8 opacity-90">
                Join thousands of students who are already enhancing their skills and advancing their careers with EdMingle.
              </p>
              <Button asChild size="lg" variant="secondary" className="bg-white text-edmingle-primary hover:bg-gray-100 text-lg px-8">
                <Link to="/courses">
                  Get Started Today
                </Link>
              </Button>
            </div>
          </div>
        </section>
      </main>
      
      <Footer />
    </div>
  );
};

export default Index;
