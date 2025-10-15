
import { Link } from "react-router-dom";
import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import HeroSection from "@/components/HeroSection";
import FeatureCard from "@/components/FeatureCard";
import HomeCourseCard from "@/components/HomeCourseCard";
import { RootState, AppDispatch } from "@/store/store";
import { fetchAllCourses } from "@/store/slices/coursesSlice";
import { Skeleton } from "@/components/ui/skeleton";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api-config";
import { 
  Heart, 
  Users, 
  Star, 
  Shield, 
  Play, 
  Calendar, 
  BookOpen, 
  Award,
  CheckCircle,
  ArrowRight,
  Quote
} from "lucide-react";

const Index = () => {
  const dispatch = useDispatch<AppDispatch>();
  const { courses, loading, error } = useSelector((state: RootState) => state.courses);

  useEffect(() => {
    // Fetch courses when component mounts
    dispatch(fetchAllCourses());
  }, [dispatch]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      
      <main className="flex-grow">
        <HeroSection />
        
        {/* Trusted by Section */}
        <section className="py-16 bg-white">
          <div className="container">
            <div className="text-center mb-12">
              <h2 className="text-2xl font-semibold text-gray-800 mb-4">Trusted by thousands of moms for a reason</h2>
            </div>
            
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
              <div className="space-y-2">
                <div className="text-4xl font-bold text-pregnancy101-primary">5k+</div>
                <div className="text-gray-600 font-medium">Happy Mothers</div>
              </div>
              <div className="space-y-2">
                <div className="text-4xl font-bold text-pregnancy101-primary">6</div>
                <div className="text-gray-600 font-medium">Certified Instructors</div>
              </div>
              <div className="space-y-2">
                <div className="text-4xl font-bold text-pregnancy101-primary">4.8</div>
                <div className="text-gray-600 font-medium">Average Rating</div>
              </div>
              <div className="space-y-2">
                <div className="text-4xl font-bold text-pregnancy101-primary">100%</div>
                <div className="text-gray-600 font-medium">Satisfaction Guaranteed</div>
              </div>
            </div>
          </div>
        </section>

        {/* Courses Section */}
        <section className="py-20 bg-gray-50">
          <div className="container">
            <div className="text-center mb-16">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">Popular Courses</h2>
              <p className="text-lg text-gray-600 max-w-3xl mx-auto">
                Explore our wide range of courses designed to help you achieve your learning goals.
              </p>
            </div>
            
            {loading && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="space-y-3">
                    <Skeleton className="h-48 w-full" />
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-8 w-1/3" />
                  </div>
                ))}
              </div>
            )}
            
            {error && (
              <div className="text-center py-12">
                <p className="text-red-600 mb-4">Failed to load courses</p>
                <Button onClick={() => dispatch(fetchAllCourses())}>
                  Try Again
                </Button>
              </div>
            )}
            
            {!loading && !error && courses.length === 0 && (
              <div className="text-center py-12">
                <p className="text-gray-600 mb-4">No courses available at the moment</p>
                <Button asChild>
                  <Link to="/courses">Browse All Courses</Link>
                </Button>
              </div>
            )}
            
            {!loading && !error && courses.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                {courses.slice(0, 4).map((course) => (
                  <HomeCourseCard
                    key={course._id}
                    id={course._id}
                    title={course.title}
                    description={course.description}
                    imageUrl={course.image_url}
                    price={Array.isArray(course.price) && course.price.length > 0 ? course.price[0].amount : (typeof course.price === 'number' ? course.price : 0)}
                    duration={course.duration_hours}
                    category={typeof course.category === 'string' ? course.category : course.category?.name || 'General'}
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Expert-led Sessions Section */}
        <section className="py-20 bg-gray-50">
          <div className="container">
            <div className="text-center mb-16">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
                Expert-led live sessions designed with your schedule in mind
              </h2>
              <p className="text-lg text-gray-600 max-w-4xl mx-auto">
                No matter how busy your day is, our flexible schedules allow you to participate from anywhere. 
                Join our classes from the comfort of your home or wherever you are, at a time that works best for you.
              </p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <Card className="text-center p-8 hover:shadow-lg transition-shadow">
                <CardContent className="pt-6">
                  <div className="w-16 h-16 bg-pregnancy101-light rounded-full flex items-center justify-center mx-auto mb-6">
                    <Heart className="h-8 w-8 text-pregnancy101-primary" />
                  </div>
                  <h3 className="text-xl font-semibold mb-4">PRENATAL SESSIONS</h3>
                  <p className="text-gray-600 mb-6">
                    Gentle exercises and yoga sessions designed specifically for expecting mothers to stay fit and healthy.
                  </p>
                  <Button variant="outline" className="border-pregnancy101-primary text-pregnancy101-primary hover:bg-pregnancy101-light">
                    Learn More
                  </Button>
                </CardContent>
              </Card>

              <Card className="text-center p-8 hover:shadow-lg transition-shadow">
                <CardContent className="pt-6">
                  <div className="w-16 h-16 bg-pregnancy101-light rounded-full flex items-center justify-center mx-auto mb-6">
                    <BookOpen className="h-8 w-8 text-pregnancy101-primary" />
                  </div>
                  <h3 className="text-xl font-semibold mb-4">GARBHA SANSKAR</h3>
                  <p className="text-gray-600 mb-6">
                    Traditional practices and spiritual guidance to connect with your baby during pregnancy.
                  </p>
                  <Button variant="outline" className="border-pregnancy101-primary text-pregnancy101-primary hover:bg-pregnancy101-light">
                    Learn More
                  </Button>
                </CardContent>
              </Card>

              <Card className="text-center p-8 hover:shadow-lg transition-shadow">
                <CardContent className="pt-6">
                  <div className="w-16 h-16 bg-pregnancy101-light rounded-full flex items-center justify-center mx-auto mb-6">
                    <Users className="h-8 w-8 text-pregnancy101-primary" />
                  </div>
                  <h3 className="text-xl font-semibold mb-4">INFORMATION SESSIONS</h3>
                  <p className="text-gray-600 mb-6">
                    Comprehensive guidance on pregnancy, birth, and postpartum care from certified experts.
                  </p>
                  <Button variant="outline" className="border-pregnancy101-primary text-pregnancy101-primary hover:bg-pregnancy101-light">
                    Learn More
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Live Classes CTA */}
        <section className="py-20 bg-gradient-to-r from-pregnancy101-primary to-pregnancy101-dark text-white">
          <div className="container text-center">
            <h2 className="text-3xl md:text-4xl font-bold mb-6">
              Feel the energy of live classes, without leaving home.
            </h2>
            <Button size="lg" className="bg-white text-pregnancy101-primary hover:bg-gray-100 text-lg px-8 py-3">
              BOOK 1 WEEK FREE CLASSES
            </Button>
          </div>
        </section>
        
        {/* Testimonials Section */}
        <section className="py-20 bg-white">
          <div className="container">
            <div className="text-center mb-16">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">Testimonials</h2>
              <p className="text-lg text-gray-600 max-w-3xl mx-auto">
                Our personalised care and expert guidance have earned the trust of families. See why they recommend us to others.
              </p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              <Card className="p-6">
                <CardContent className="pt-6">
                  <Quote className="h-8 w-8 text-pregnancy101-primary mb-4" />
                  <p className="text-gray-600 mb-4">
                    "Joining was the best decision I made. The yoga and meditation sessions were a game changer for my pregnancy."
                  </p>
                  <div className="font-semibold text-gray-900">Priya Mehta</div>
                </CardContent>
              </Card>

              <Card className="p-6">
                <CardContent className="pt-6">
                  <Quote className="h-8 w-8 text-pregnancy101-primary mb-4" />
                  <p className="text-gray-600 mb-4">
                    "These classes helped me stay fit and calm throughout my pregnancy. I felt prepared and supported every step of the way."
                  </p>
                  <div className="font-semibold text-gray-900">Neha Shah</div>
                </CardContent>
              </Card>

              <Card className="p-6">
                <CardContent className="pt-6">
                  <Quote className="h-8 w-8 text-pregnancy101-primary mb-4" />
                  <p className="text-gray-600 mb-4">
                    "The instructors were amazing. I felt confident and ready for labour, and the postnatal support was just as great!"
                  </p>
                  <div className="font-semibold text-gray-900">Anjali Verma</div>
                </CardContent>
              </Card>

              <Card className="p-6">
                <CardContent className="pt-6">
                  <Quote className="h-8 w-8 text-pregnancy101-primary mb-4" />
                  <p className="text-gray-600 mb-4">
                    "From yoga to diet sessions, they covered it all. I highly recommend it to any expecting mom."
                  </p>
                  <div className="font-semibold text-gray-900">Shweta Patel</div>
                </CardContent>
              </Card>

              <Card className="p-6">
                <CardContent className="pt-6">
                  <Quote className="h-8 w-8 text-pregnancy101-primary mb-4" />
                  <p className="text-gray-600 mb-4">
                    "The guidance and support I received made my pregnancy journey so much easier and stress-free."
                  </p>
                  <div className="font-semibold text-gray-900">Aarti Joshi</div>
                </CardContent>
              </Card>

              <Card className="p-6 bg-pregnancy101-light">
                <CardContent className="pt-6">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-pregnancy101-primary mb-2">Loved by over 5k+ mothers</div>
                    <div className="flex justify-center space-x-1 mb-4">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star key={star} className="h-5 w-5 fill-yellow-400 text-yellow-400" />
                      ))}
                    </div>
                    <p className="text-gray-600">Join thousands of happy mothers who trust Pregnancy101</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        
        {/* Expert Hands Section */}
        <section className="py-20 bg-gray-50">
          <div className="container">
            <div className="text-center mb-16">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">You're in expert hands</h2>
              <p className="text-lg text-gray-600 max-w-3xl mx-auto">
                Every class is taught by a team of experienced, certified instructors, so you receive quality care you can trust.
              </p>
              </div>
            
            <div className="text-center">
              <div className="inline-block bg-pregnancy101-light rounded-lg p-8">
                <p className="text-lg text-gray-700">
                  Rita's Pregnancy 101's Pregnancy Class is attended by more than 5000 expectant women.
                </p>
              </div>
            </div>
          </div>
        </section>
        
        {/* Final CTA Section */}
        <section className="py-20 bg-gradient-to-r from-pregnancy101-primary to-pregnancy101-dark text-white">
          <div className="container">
            <div className="text-center max-w-4xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold mb-6">
                Ready to Start Your Pregnancy Journey with Expert Guidance?
              </h2>
              <p className="text-xl mb-8 opacity-90">
                Join thousands of mothers who have trusted Pregnancy101 for their antenatal care, live classes, and expert support throughout their pregnancy journey.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Button size="lg" className="bg-white text-pregnancy101-primary hover:bg-gray-100 text-lg px-8 py-3">
                  BOOK FREE DEMO
                </Button>
                <Button size="lg" variant="outline" className="border-white text-white hover:bg-white hover:text-pregnancy101-primary text-lg px-8 py-3">
                  <Link to="/courses" className="flex items-center">
                    Explore Courses <ArrowRight className="ml-2 h-5 w-5" />
                </Link>
              </Button>
              </div>
            </div>
          </div>
        </section>
      </main>
      
      <Footer />
    </div>
  );
};

export default Index;
