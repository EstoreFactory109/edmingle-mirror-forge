import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { updateUserCourses } from '@/store/slices/userSlice';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Clock, Users, Search, Calendar } from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { filterCoursesByRole } from '@/utils/courseFilters';
import { formatDescription } from '@/utils/formatUtils';

interface Material {
  _id: string;
  title: string;
  type: string;
  url?: string;
}

interface CurriculumSection {
  _id: string;
  title: string;
  description: string;
  materials?: Material[];
}

interface Course {
  _id: string;
  title: string;
  description: string;
  image_url?: string;
  duration_hours: number;
  category: { name: string } | null;
  is_published: boolean;
  types: 'live' | 'video' | 'webinar';
  price: number;
  createdAt: string;
  trainers?: string[];
  curriculums?: CurriculumSection[];
}

const TrainerCourses = () => {
  const { user } = useAuth();
  const reduxUser = useAppSelector(state => state.user.user);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [courseCount, setCourseCount] = useState<number>(0);
  const [showPublishedOnly, setShowPublishedOnly] = useState(false);

  const fetchCourses = useCallback(async (publishedOnly = false) => {
    try {
      setLoading(true);
      
      if (!reduxUser?.accessToken) {
        toast.error('Please log in to access your courses');
        return;
      }

      const endpoint = publishedOnly 
        ? API_ENDPOINTS.trainer.courses.getPublished 
        : API_ENDPOINTS.trainer.courses.getAll;

      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${reduxUser.accessToken}`
        },
        credentials: 'include'
      });

      const data = await response.json();

      console.log('Response data:', data);
      
      if (response.status===200) {
        const coursesData = data.data || [];
        
        // Apply frontend filtering for safety (trainers should see all their courses, but this provides extra protection)
        const userRole = reduxUser?.role;
        const filteredCoursesData = filterCoursesByRole(coursesData, userRole);
        
        setCourses(filteredCoursesData);
        if (filteredCoursesData.length > 0) {
          dispatch(updateUserCourses(filteredCoursesData));
        }
        if (filteredCoursesData.length === 0) {
          toast.info(publishedOnly ? 'No published courses found' : 'No courses assigned yet');
        } else {
          toast.success(`Found ${filteredCoursesData.length} course${filteredCoursesData.length > 1 ? 's' : ''}`);
        }
      } else {
        toast.error(data.message || 'Failed to fetch courses');
      }
    } catch (error) {
      toast.error('Failed to fetch courses');
    } finally {
      setLoading(false);
    }
  }, [reduxUser?.accessToken, reduxUser?.role, dispatch]);

  const fetchCourseCount = useCallback(async () => {
    try {
      if (!reduxUser?.accessToken) return;

      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.trainer.courses.getCount}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${reduxUser.accessToken}`
        },
        credentials: 'include'
      });

      const data = await response.json();
      if (response.ok && data.success) {
        const count = data.data.count || 0;
        setCourseCount(count);
      }
    } catch (error) {
      console.error('Error fetching course count:', error);
    }
  }, [reduxUser?.accessToken]);

  useEffect(() => {
    if (user) {
      if (reduxUser?.courses && reduxUser.courses.length > 0) {
        setCourses(reduxUser.courses);
        setLoading(false);
      } else {
        fetchCourses();
      }
      fetchCourseCount();
    }
  }, [user, reduxUser?.courses, fetchCourses, fetchCourseCount]);

  const filteredCourses = Array.isArray(courses) ? courses.filter(course => {
    try {
      const title = course?.title || '';
      const description = course?.description || '';
      const categoryName = course?.category?.name || '';
      
      return title.toLowerCase().includes(searchTerm.toLowerCase()) ||
             description.toLowerCase().includes(searchTerm.toLowerCase()) ||
             categoryName.toLowerCase().includes(searchTerm.toLowerCase());
    } catch (error) {
      console.error('Error filtering course:', course, error);
      return false;
    }
  }) : [];

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };


  if (loading) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">My Courses</h1>
          <p className="text-gray-600 mt-2">Loading your courses...</p>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-lg border border-gray-200 p-6 animate-pulse">
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <div className="h-6 bg-gray-200 rounded mb-2"></div>
                  <div className="h-4 bg-gray-200 rounded w-2/3"></div>
                </div>
                <div className="h-5 w-5 bg-gray-200 rounded"></div>
              </div>
              <div className="space-y-3">
                <div className="h-4 bg-gray-200 rounded"></div>
                <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                <div className="h-4 bg-gray-200 rounded w-1/2"></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">My Courses</h1>
        <p className="text-gray-600 mt-2">
          Manage and view the courses you're teaching
          {courseCount > 0 && (
            <span className="ml-2 text-sm bg-blue-100 text-blue-800 px-2 py-1 rounded-full">
              {courseCount} total courses
            </span>
          )}
        </p>
      </div>

      {/* Search Bar and Filters */}
      <div className="mb-6 flex flex-col md:flex-row gap-4">
        <div className="flex-1">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
            <Input
              type="text"
              placeholder="Search courses..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>
        
        <div className="flex gap-2">
          <Button
            variant={!showPublishedOnly ? 'default' : 'outline'}
            size="sm"
            onClick={() => {
              setShowPublishedOnly(false);
              fetchCourses(false);
            }}
          >
            All Courses
          </Button>
          <Button
            variant={showPublishedOnly ? 'default' : 'outline'}
            size="sm"
            onClick={() => {
              setShowPublishedOnly(true);
              fetchCourses(true);
            }}
          >
            Published Only
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredCourses.length > 0 ? (
          filteredCourses.map((course) => (
            <Card
              key={course._id}
              className="hover:shadow-xl transition-all duration-300 cursor-pointer border border-gray-200 hover:border-pregnancy101-primary/20 hover:-translate-y-1 bg-white"
            >
              {/* image */}
              {course.image_url ? (
                <div className="relative h-48 w-full overflow-hidden rounded-t-lg">
                  <img
                    src={course.image_url}
                    alt={course.title}
                    className="h-full w-full object-cover transition-transform hover:scale-105"
                    onError={(e) => (e.currentTarget.style.display = 'none')}
                  />
                </div>
              ) : null}

              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="text-xl font-bold text-gray-900 mb-1">
                      {course.title || 'Untitled course'}
                    </CardTitle>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                        {course.category?.name || 'Uncategorized'}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                          course.is_published ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {course.is_published ? 'Published' : 'Draft'}
                      </span>
                    </div>
                  </div>
                  <BookOpen className="h-6 w-6 text-pregnancy101-primary" />
                </div>
              </CardHeader>

              <CardContent className="pt-0">
                <p className="text-gray-600 mb-4 line-clamp-3 text-sm whitespace-pre-line">
                  {formatDescription(course.description) || 'No description available'}
                </p>

                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center text-gray-500">
                      <Clock className="h-4 w-4 mr-2" />
                      Duration
                    </span>
                    <span className="font-semibold text-gray-900">
                      {course.duration_hours ?? 0} hours
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="flex items-center text-gray-500">
                      <BookOpen className="h-4 w-4 mr-2" />
                      Type
                    </span>
                    <span className="font-semibold text-gray-900 capitalize">
                      {course.types || 'video'}
                    </span>
                  </div>


                  <div className="flex items-center justify-between">
                    <span className="flex items-center text-gray-500">
                      <Calendar className="h-4 w-4 mr-2" />
                      Created
                    </span>
                    <span className="font-medium text-gray-700">
                      {formatDate(course.createdAt)}
                    </span>
                  </div>

                  {!!course.curriculums?.length && (
                    <div className="flex items-center justify-between">
                      <span className="flex items-center text-gray-500">
                        <BookOpen className="h-4 w-4 mr-2" />
                        Curriculum
                      </span>
                      <span className="font-medium text-gray-700">
                        {course.curriculums.length} sections
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-6 pt-4 border-t border-gray-100">
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/trainer/batches?course=${course._id}`);
                      }}
                    >
                      <Users className="h-4 w-4 mr-1" />
                      View batches
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/trainer/courses/${course._id}`);
                      }}
                    >
                      <BookOpen className="h-4 w-4 mr-1" />
                      View details
                    </Button>
                  </div>

                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <div className="col-span-full text-center py-12">
            <div className="max-w-md mx-auto">
              <BookOpen className="h-16 w-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                {searchTerm ? 'No courses found' : 'No courses assigned'}
              </h3>
              <p className="text-gray-500 mb-4">
                {searchTerm 
                  ? `No courses match your search "${searchTerm}"`
                  : 'You haven\'t been assigned to any courses yet. Contact your administrator.'
                }
              </p>
              {searchTerm && (
                <Button
                  variant="outline"
                  onClick={() => setSearchTerm('')}
                  className="mt-2"
                >
                  Clear Search
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TrainerCourses;
