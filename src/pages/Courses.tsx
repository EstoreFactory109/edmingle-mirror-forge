
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CourseCard from "@/components/CourseCard";
import { toast } from "sonner";

interface Course {
  id: string;
  title: string;
  instructor: string;
  description: string;
  image: string;
  rating: number;
  studentsCount: number;
  price: number;
  originalPrice: number;
  level: string;
  duration: string;
}

const Courses = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortOption, setSortOption] = useState("popular");
  const [currentPage, setCurrentPage] = useState(1);
  const coursesPerPage = 6;
  
  // Fetch courses from Supabase
  useEffect(() => {
    fetchCourses();
  }, []);
  
  const fetchCourses = async () => {
    try {
      setLoading(true);
      
      // Get published courses
      const { data, error } = await supabase
        .from('courses')
        .select(`
          id,
          title,
          description,
          image_url,
          duration_hours
        `)
        .eq('is_published', true);
        
      if (error) {
        toast.error("Error loading courses");
        console.error(error);
        return;
      }
      
      // Get pricing for each course
      const coursesWithPricing = await Promise.all(data.map(async (course) => {
        // Get pricing plan
        const { data: pricingData, error: pricingError } = await supabase
          .from('pricing_plans')
          .select('price')
          .eq('course_id', course.id)
          .eq('is_active', true)
          .order('price', { ascending: true })
          .limit(1)
          .maybeSingle();
          
        // Get enrollment count
        const { data: batchData } = await supabase
          .from('batches')
          .select('id')
          .eq('course_id', course.id);
          
        let enrollmentCount = 0;
        
        if (batchData && batchData.length > 0) {
          const batchIds = batchData.map(batch => batch.id);
          const { data: enrollmentData } = await supabase
            .from('enrollments')
            .select('id', { count: 'exact' })
            .in('batch_id', batchIds);
            
          enrollmentCount = enrollmentData?.length || 0;
        }
        
        // Get instructor info from the first batch
        let instructorName = "Expert Instructor";
        if (batchData && batchData.length > 0) {
          const { data: batchInfo } = await supabase
            .from('batches')
            .select('title')
            .eq('id', batchData[0].id)
            .single();
            
          if (batchInfo) {
            instructorName = batchInfo.title || instructorName;
          }
        }
        
        // Format for display
        // Use the actual course image if available, otherwise use a placeholder image
        const defaultImage = "https://images.unsplash.com/photo-1498050108023-c5249f4df085?ixlib=rb-4.0.3&ixid=MnwxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8&auto=format&fit=crop&w=1172&q=80";
        
        return {
          id: course.id,
          title: course.title,
          instructor: instructorName,
          description: course.description || "No description available",
          image: course.image_url || defaultImage,
          rating: 4.5, // Default value
          studentsCount: enrollmentCount,
          price: pricingData?.price || 0,
          originalPrice: (pricingData?.price || 0) * 1.5, // Example discount calculation
          level: course.duration_hours > 30 ? "Advanced" : course.duration_hours > 15 ? "Intermediate" : "Beginner",
          duration: `${course.duration_hours || 0} hours`
        };
      }));
      
      setCourses(coursesWithPricing);
    } catch (error) {
      toast.error("Error loading courses");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  // Filter courses based on search term
  const filteredCourses = courses.filter(course => 
    course.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    course.instructor.toLowerCase().includes(searchTerm.toLowerCase()) ||
    course.description.toLowerCase().includes(searchTerm.toLowerCase())
  );
  
  // Sort courses based on sort option
  const sortedCourses = [...filteredCourses].sort((a, b) => {
    switch (sortOption) {
      case "newest":
        // Sort by ID as string comparison
        return b.id.localeCompare(a.id);
      case "price-low":
        return a.price - b.price;
      case "price-high":
        return b.price - a.price;
      case "rating":
        return b.rating - a.rating;
      default: // popular
        return b.studentsCount - a.studentsCount;
    }
  });
  
  // Pagination
  const indexOfLastCourse = currentPage * coursesPerPage;
  const indexOfFirstCourse = indexOfLastCourse - coursesPerPage;
  const currentCourses = sortedCourses.slice(indexOfFirstCourse, indexOfLastCourse);
  const totalPages = Math.ceil(sortedCourses.length / coursesPerPage);

  // Change page
  const paginate = (pageNumber: number) => setCurrentPage(pageNumber);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      
      <main className="flex-grow">
        {/* Header Section */}
        <section className="bg-gradient-to-r from-pregnancy101-light to-white py-12">
          <div className="container">
            <div className="max-w-3xl mx-auto text-center">
              <h1 className="text-3xl md:text-4xl font-bold mb-4">
                Explore Our Course Catalog
              </h1>
              <p className="text-lg text-gray-700 mb-8">
                Discover a wide range of courses designed to help you achieve your learning goals.
              </p>
              
              {/* Search */}
              <div className="flex flex-col md:flex-row max-w-xl mx-auto gap-2">
                <Input
                  type="text"
                  placeholder="Search courses..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="flex-grow"
                />
                <Button className="bg-pregnancy101-primary hover:bg-pregnancy101-dark">
                  Search
                </Button>
              </div>
            </div>
          </div>
        </section>
        
        {/* Courses List */}
        <section className="section bg-gray-50 py-12">
          <div className="container">
            <div className="flex justify-between items-center mb-8">
              <h2 className="text-2xl font-bold">
                {loading ? 'Loading courses...' : `${filteredCourses.length} Courses Available`}
              </h2>
              <div>
                <select 
                  className="border border-gray-300 rounded p-2 text-gray-700"
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value)}
                >
                  <option value="popular">Sort by: Popularity</option>
                  <option value="newest">Sort by: Newest</option>
                  <option value="price-low">Sort by: Price (Low to High)</option>
                  <option value="price-high">Sort by: Price (High to Low)</option>
                  <option value="rating">Sort by: Highest Rated</option>
                </select>
              </div>
            </div>
            
            {loading ? (
              <div className="flex justify-center py-12">
                <div className="animate-pulse text-center">
                  <p className="text-lg text-gray-500 mb-2">Loading courses...</p>
                  <p className="text-sm text-gray-400">Please wait while we fetch the courses</p>
                </div>
              </div>
            ) : currentCourses.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {currentCourses.map((course) => (
                  <CourseCard 
                    key={course.id} 
                    id={course.id}
                    title={course.title}
                    description={course.description}
                    instructor={course.instructor}
                    duration={course.duration}
                    studentsCount={course.studentsCount}
                    rating={course.rating}
                    price={course.price}
                    image={course.image}
                    level={course.level}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center py-12">
                <p className="text-xl text-gray-600 mb-4">No courses found for "{searchTerm}"</p>
                <Button
                  onClick={() => setSearchTerm("")}
                  variant="outline"
                  className="border-pregnancy101-primary text-pregnancy101-primary hover:bg-pregnancy101-light"
                >
                  Clear Search
                </Button>
              </div>
            )}
            
            {/* Pagination */}
            {!loading && filteredCourses.length > coursesPerPage && (
              <div className="mt-12 flex justify-center">
                <div className="flex border border-gray-300 rounded-md overflow-hidden">
                  <button 
                    className={`px-4 py-2 bg-white border-r border-gray-300 hover:bg-gray-100 ${currentPage === 1 ? 'text-gray-400 cursor-not-allowed' : ''}`}
                    onClick={() => currentPage > 1 && paginate(currentPage - 1)}
                    disabled={currentPage === 1}
                  >
                    Previous
                  </button>
                  
                  {[...Array(totalPages)].map((_, index) => (
                    <button 
                      key={index} 
                      className={`px-4 py-2 ${currentPage === index + 1 ? 'bg-pregnancy101-primary text-white' : 'bg-white border-l border-gray-300 hover:bg-gray-100'}`}
                      onClick={() => paginate(index + 1)}
                    >
                      {index + 1}
                    </button>
                  ))}
                  
                  <button 
                    className={`px-4 py-2 bg-white border-l border-gray-300 hover:bg-gray-100 ${currentPage === totalPages ? 'text-gray-400 cursor-not-allowed' : ''}`}
                    onClick={() => currentPage < totalPages && paginate(currentPage + 1)}
                    disabled={currentPage === totalPages}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
      
      <Footer />
    </div>
  );
};

export default Courses;
