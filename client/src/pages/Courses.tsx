
import { useState, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import HomeCourseCard from "@/components/HomeCourseCard";
import { RootState, AppDispatch } from "@/store/store";
import { fetchAllCourses } from "@/store/slices/coursesSlice";
import { fetchCategories } from "@/store/slices/categoriesSlice";
import { toast } from "sonner";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api-config";
import { getAccessToken } from "@/lib/utils";

const Courses = () => {
  const dispatch = useDispatch<AppDispatch>();
  const { courses, loading, error } = useSelector((state: RootState) => state.courses);
  const { categories, loading: categoriesLoading } = useSelector((state: RootState) => state.categories);
  const { user } = useSelector((state: RootState) => state.user);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  // Course ids the logged-in user already has an enrollment for (trial taken or purchased).
  const [enrolledCourseIds, setEnrolledCourseIds] = useState<Set<string>>(new Set());
  const coursesPerPage = 12;

  // Fetch courses and categories when component mounts
  useEffect(() => {
    dispatch(fetchAllCourses());
    dispatch(fetchCategories({ reset: true }));
  }, [dispatch]);

  // For a logged-in user, load their enrollments once so each card knows whether the
  // free trial has already been taken (→ show Buy Now instead of the trial button).
  useEffect(() => {
    let cancelled = false;
    const loadEnrollments = async () => {
      if (!user) {
        setEnrolledCourseIds(new Set());
        return;
      }
      try {
        const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.enrollment.getMyEnrollments}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
          },
          credentials: 'include',
        });
        if (!response.ok) return;
        const result = await response.json();
        const list = result?.data?.enrollments || result?.data || [];
        const ids = new Set<string>(
          (Array.isArray(list) ? list : [])
            .map((e: any) => {
              const c = e.course_id;
              return typeof c === 'object' && c !== null ? c._id : c;
            })
            .filter(Boolean)
            .map((x: any) => x.toString())
        );
        if (!cancelled) setEnrolledCourseIds(ids);
      } catch {
        /* non-blocking — cards just default to the trial button */
      }
    };
    loadEnrollments();
    return () => { cancelled = true; };
  }, [user]);


  // Filter courses based on search term and category
  const filteredCourses = courses.filter(course => {
    const matchesSearch = course.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      course.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (course.category && 
        (typeof course.category === 'string' 
          ? course.category.toLowerCase().includes(searchTerm.toLowerCase())
          : course.category.name.toLowerCase().includes(searchTerm.toLowerCase())
        )
      );
    
    
    // Find the selected category object to get its ID
    const selectedCategoryObj = categories.find(cat => cat.name.toLowerCase() === selectedCategory.toLowerCase());
    
    let matchesCategory = selectedCategory === "all";
    
    if (selectedCategory !== "all" && course.category && selectedCategoryObj) {
      if (typeof course.category === 'string') {
        // Category is stored as ObjectId string
        matchesCategory = course.category === selectedCategoryObj._id;
      } else {
        // Category is populated object
        matchesCategory = course.category._id === selectedCategoryObj._id;
      }
    }
    
    return matchesSearch && matchesCategory;
  });
  
  // Pagination
  const indexOfLastCourse = currentPage * coursesPerPage;
  const indexOfFirstCourse = indexOfLastCourse - coursesPerPage;
  const currentCourses = filteredCourses.slice(indexOfFirstCourse, indexOfLastCourse);
  const totalPages = Math.ceil(filteredCourses.length / coursesPerPage);

  // Change page
  const paginate = (pageNumber: number) => setCurrentPage(pageNumber);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedCategory]);

  // Clear all filters
  const clearFilters = () => {
    setSearchTerm("");
    setSelectedCategory("all");
  };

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
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-8 gap-4">
              <h2 className="text-2xl font-bold">
                {loading ? 'Loading courses...' : `${filteredCourses.length} Courses Available`}
              </h2>
              {/* Category Filter */}
              <div className="flex flex-wrap gap-2">
                <Badge 
                  variant={selectedCategory === "all" ? "default" : "outline"}
                  className={`cursor-pointer transition-colors h-10 px-4 py-2 text-sm font-medium ${
                    selectedCategory === "all" 
                      ? "bg-pregnancy101-primary text-white" 
                      : "hover:bg-pregnancy101-light"
                  }`}
                  onClick={() => setSelectedCategory("all")}
                >
                  All Categories
                </Badge>
                {categoriesLoading ? (
                  <div className="flex gap-2">
                    <Skeleton className="h-10 w-20" />
                    <Skeleton className="h-10 w-24" />
                    <Skeleton className="h-10 w-18" />
                  </div>
                ) : (
                  categories.map((category) => (
                    <Badge 
                      key={category._id}
                      variant={selectedCategory === category.name ? "default" : "outline"}
                      className={`cursor-pointer transition-colors h-10 px-4 py-2 text-sm font-medium ${
                        selectedCategory === category.name 
                          ? "bg-pregnancy101-primary text-white" 
                          : "hover:bg-pregnancy101-light"
                      }`}
                      onClick={() => setSelectedCategory(category.name)}
                    >
                      {category.name}
                    </Badge>
                  ))
                )}
              </div>
            </div>
            
            {loading && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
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
            
            {!loading && !error && currentCourses.length === 0 && (
              <div className="text-center py-12">
                <p className="text-xl text-gray-600 mb-4">
                  {searchTerm || selectedCategory !== "all" 
                    ? `No courses found matching your filters` 
                    : "No courses available at the moment"
                  }
                </p>
                {(searchTerm || selectedCategory !== "all") && (
                  <Button
                    onClick={clearFilters}
                    variant="outline"
                    className="border-pregnancy101-primary text-pregnancy101-primary hover:bg-pregnancy101-light"
                  >
                    Clear All Filters
                  </Button>
                )}
              </div>
            )}
            
            {!loading && !error && currentCourses.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                {currentCourses.map((course) => (
                  <HomeCourseCard
                    key={course._id}
                    id={course._id}
                    title={course.title}
                    description={course.description}
                    imageUrl={course.image_url}
                    price={Array.isArray(course.price) && course.price.length > 0 ? course.price[0].amount : (typeof course.price === 'number' ? course.price : 0)}
                    duration={course.duration_hours}
                    category={typeof course.category === 'string' ? course.category : course.category?.name || "General"}
                    enrollmentCount={course.enrollmentCount || 0}
                    instructorName={course.instructorName || "Expert Instructor"}
                    freeTrial={!!course.free_trial}
                    isLoggedIn={!!user}
                    hasTrialOrEnrollment={enrolledCourseIds.has(course._id)}
                  />
                ))}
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
