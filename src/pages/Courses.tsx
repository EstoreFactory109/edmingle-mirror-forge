
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CourseCard from "@/components/CourseCard";

const Courses = () => {
  const [searchTerm, setSearchTerm] = useState("");
  
  // Sample course data
  const courses = [
    {
      id: 1,
      title: "Complete Web Development Bootcamp",
      instructor: "Dr. Angela Yu",
      description: "Learn to build websites with HTML, CSS, JavaScript, React, Node, and more.",
      image: "https://images.unsplash.com/photo-1498050108023-c5249f4df085?ixlib=rb-4.0.3&ixid=MnwxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8&auto=format&fit=crop&w=1172&q=80",
      rating: 4.8,
      students: 12534,
      price: 19.99,
      originalPrice: 119.99,
      level: "Beginner",
      duration: "52 hours"
    },
    {
      id: 2,
      title: "The Data Science Course 2023",
      instructor: "Kirill Eremenko",
      description: "Complete data science training: mathematics, statistics, Python, advanced statistics, machine learning.",
      image: "https://images.unsplash.com/photo-1551288049-bebda4e38f71?ixlib=rb-4.0.3&ixid=MnwxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8&auto=format&fit=crop&w=1170&q=80",
      rating: 4.6,
      students: 8976,
      price: 24.99,
      originalPrice: 149.99,
      level: "Intermediate",
      duration: "41 hours"
    },
    {
      id: 3,
      title: "UI/UX Design Masterclass",
      instructor: "Sarah Johnson",
      description: "Master modern UI/UX design principles and create stunning user interfaces.",
      image: "https://images.unsplash.com/photo-1561070791-2526d30994b5?ixlib=rb-4.0.3&ixid=MnwxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8&auto=format&fit=crop&w=1164&q=80",
      rating: 4.9,
      students: 5632,
      price: 29.99,
      originalPrice: 199.99,
      level: "All Levels",
      duration: "38 hours"
    },
    {
      id: 4,
      title: "Machine Learning A-Z",
      instructor: "Andrei Neagoie",
      description: "Learn to create machine learning algorithms in Python and R.",
      image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?ixlib=rb-4.0.3&ixid=MnwxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8&auto=format&fit=crop&w=1169&q=80",
      rating: 4.7,
      students: 10245,
      price: 22.99,
      originalPrice: 139.99,
      level: "Advanced",
      duration: "44 hours"
    },
    {
      id: 5,
      title: "Digital Marketing Fundamentals",
      instructor: "Mark Smith",
      description: "Learn the core strategies for successful digital marketing campaigns.",
      image: "https://images.unsplash.com/photo-1527689368864-3a821dbccc34?ixlib=rb-4.0.3&ixid=MnwxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8&auto=format&fit=crop&w=1170&q=80",
      rating: 4.5,
      students: 7845,
      price: 17.99,
      originalPrice: 99.99,
      level: "Beginner",
      duration: "32 hours"
    },
    {
      id: 6,
      title: "iOS App Development with Swift",
      instructor: "Chris Anderson",
      description: "Build professional iOS apps using Swift and Xcode from scratch.",
      image: "https://images.unsplash.com/photo-1531403009284-440f080d1e12?ixlib=rb-4.0.3&ixid=MnwxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8&auto=format&fit=crop&w=1170&q=80",
      rating: 4.8,
      students: 5234,
      price: 24.99,
      originalPrice: 149.99,
      level: "Intermediate",
      duration: "37 hours"
    }
  ];
  
  // Filter courses based on search term
  const filteredCourses = courses.filter(course => 
    course.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    course.instructor.toLowerCase().includes(searchTerm.toLowerCase()) ||
    course.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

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
        <section className="section bg-gray-50">
          <div className="container">
            <div className="flex justify-between items-center mb-8">
              <h2 className="text-2xl font-bold">
                {filteredCourses.length} Courses Available
              </h2>
              <div>
                <select className="border border-gray-300 rounded p-2 text-gray-700">
                  <option value="popular">Sort by: Popularity</option>
                  <option value="newest">Sort by: Newest</option>
                  <option value="price-low">Sort by: Price (Low to High)</option>
                  <option value="price-high">Sort by: Price (High to Low)</option>
                  <option value="rating">Sort by: Highest Rated</option>
                </select>
              </div>
            </div>
            
            {filteredCourses.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {filteredCourses.map((course) => (
                  <CourseCard key={course.id} {...course} />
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
            <div className="mt-12 flex justify-center">
              <div className="flex border border-gray-300 rounded-md overflow-hidden">
                <button className="px-4 py-2 bg-white border-r border-gray-300 hover:bg-gray-100">
                  Previous
                </button>
                <button className="px-4 py-2 bg-pregnancy101-primary text-white">
                  1
                </button>
                <button className="px-4 py-2 bg-white border-l border-gray-300 hover:bg-gray-100">
                  2
                </button>
                <button className="px-4 py-2 bg-white border-l border-gray-300 hover:bg-gray-100">
                  3
                </button>
                <button className="px-4 py-2 bg-white border-l border-gray-300 hover:bg-gray-100">
                  Next
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
      
      <Footer />
    </div>
  );
};

export default Courses;
