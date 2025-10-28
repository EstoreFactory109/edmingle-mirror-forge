import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { RootState, AppDispatch } from '@/store/store';
import { fetchAllCourses } from '@/store/slices/coursesSlice';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { useCurriculumSections } from '@/hooks/useCurriculumSections';
import { 
  Clock, 
  Users, 
  ArrowLeft,
  Calendar,
  BookOpen
} from 'lucide-react';

interface Course {
  _id: string;
  title: string;
  description: string;
  image_url?: string;
  duration_hours: number;
  category: { name: string } | null;
  is_published: boolean;
  types: 'live' | 'video';
  price: number;
  createdAt: string;
  trainers?: string[];
  curriculums?: CurriculumSection[];
  who_is_suitable_for?: string;
  program_structure?: string;
}

interface CurriculumSection {
  _id: string;
  title: string;
  description: string;
  materials?: Material[];
}

interface Material {
  _id: string;
  title: string;
  type: string;
  url?: string;
}

const TrainerCourseDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { courses, loading: coursesLoading } = useSelector((state: RootState) => state.courses);
  const { user } = useSelector((state: RootState) => state.user);
  const [course, setCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [curriculumId, setCurriculumId] = useState<string | undefined>(undefined);
  
  const fetchCourseDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Get token from localStorage
      const storedUser = localStorage.getItem('user');
      let token = null;
      
      if (storedUser) {
        try {
          const userData = JSON.parse(storedUser);
          token = userData.accessToken;
        } catch (error) {
          console.error('Error parsing stored user data:', error);
        }
      }

      // Fetch course details
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.course.getById}/${id}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error('Failed to fetch course details');
      }

      const data = await response.json();
      setCourse(data.data);

      // Fetch curriculum by course to get curriculumId for sections
      try {
        const curRes = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.getByCourse}/${id}`, {
          method: 'GET',
          headers: { 'Content-Type': 'application/json', ...(token && { 'Authorization': `Bearer ${token}` }) },
          credentials: 'include'
        });
        if (curRes.ok) {
          const curJson = await curRes.json();
          const curData = curJson?.data;
          // Support both array and single object shapes
          const cur = Array.isArray(curData) ? curData[0] : curData;
          const cid = cur?._id || cur?.id;
          if (cid) setCurriculumId(cid);
        }
      } catch (e) {
        // non-blocking
        console.warn('Failed to fetch curriculum by course', e);
      }
    } catch (error) {
      console.error('Error fetching course details:', error);
      setError('Failed to load course details');
      toast.error('Failed to load course details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) {
      fetchCourseDetails();
    }
  }, [id, fetchCourseDetails]);

  // Load sections for the curriculum
  const { sections, isLoading: sectionsLoading } = useCurriculumSections(curriculumId);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="space-y-6">
            <Skeleton className="h-8 w-64" />
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2 space-y-6">
                <Skeleton className="h-64 w-full" />
                <Skeleton className="h-32 w-full" />
              </div>
              <div className="space-y-6">
                <Skeleton className="h-64 w-full" />
                <Skeleton className="h-32 w-full" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Course not found</h2>
          <p className="text-gray-600 mb-6">The course you're looking for doesn't exist or you don't have access to it.</p>
          <Button onClick={() => navigate('/trainer/courses')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Courses
          </Button>
        </div>
      </div>
    );
  }


  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <Button
            variant="ghost"
            onClick={() => navigate('/trainer/courses')}
            className="mb-4"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Courses
          </Button>
          
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <h1 className="text-3xl font-bold text-gray-900 mb-2">{course.title}</h1>
              <p className="text-lg text-gray-600 mb-4">{course.description}</p>
              
              <div className="flex items-center space-x-6 text-sm text-gray-500">
                <div className="flex items-center">
                  <Clock className="h-4 w-4 mr-1" />
                  {course.duration_hours} hours
                </div>
                <div className="flex items-center">
                  <Users className="h-4 w-4 mr-1" />
                  {course.types === 'live' ? 'Live' : 'Video'} Course
                </div>
                <div className="flex items-center">
                  <Calendar className="h-4 w-4 mr-1" />
                  Created {new Date(course.createdAt).toLocaleDateString()}
                </div>
              </div>
            </div>
            
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8">
          {/* Main Content */}
          <div className="space-y-8">
            {/* Course Image */}
            {course.image_url && (
              <div className="aspect-video bg-gray-200 rounded-lg overflow-hidden">
                <img
                  src={course.image_url}
                  alt={course.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {/* Course Information Tabs */}
            <Tabs defaultValue="overview" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="curriculum">Curriculum</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Course Overview</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <h4 className="font-semibold mb-2">Description</h4>
                      <p className="text-gray-600">{course.description}</p>
                    </div>
                    
                    {course.who_is_suitable_for && (
                      <div>
                        <h4 className="font-semibold mb-2">Who is this course for?</h4>
                        <p className="text-gray-600">{course.who_is_suitable_for}</p>
                      </div>
                    )}
                    
                    {course.program_structure && (
                      <div>
                        <h4 className="font-semibold mb-2">Program Structure</h4>
                        <p className="text-gray-600">{course.program_structure}</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="curriculum" className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Curriculum</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {sectionsLoading ? (
                      <div className="space-y-2">
                        <Skeleton className="h-6 w-1/2" />
                        <Skeleton className="h-24 w-full" />
                        <Skeleton className="h-6 w-2/3" />
                      </div>
                    ) : sections && sections.length > 0 ? (
                      <div className="space-y-4">
                        {sections.map((section) => (
                          <div key={section.id} className="border rounded-lg p-4">
                            <h4 className="font-semibold mb-2">{section.name}</h4>
                            {section.description && (
                              <p className="text-gray-600 text-sm">{section.description}</p>
                            )}
                            {section.materials && section.materials.length > 0 && (
                              <div className="mt-2">
                                <span className="text-sm text-gray-500">
                                  {section.materials.length} materials
                                </span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-gray-500 text-center py-8">No curriculum sections available</p>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>

        </div>
      </div>
    </div>
  );
};

export default TrainerCourseDetail;
