import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { RootState, AppDispatch } from '@/store/store';
import { fetchAllCourses } from '@/store/slices/coursesSlice';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { useCurriculumSections } from '@/hooks/useCurriculumSections';
import { Material } from '@/types/curriculum';
import { 
  Clock, 
  Users, 
  ArrowLeft,
  Calendar,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Video,
  FileText,
  HelpCircle,
  Edit,
  Activity,
  File
} from 'lucide-react';
import { isYoutubeUrl, getYoutubeEmbedUrl } from '@/utils/videoUtils';
import { formatDescription } from '@/utils/formatUtils';
import VideoPlayerModal from '@/components/ui/VideoPlayerModal';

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

// Material type is imported from @/types/curriculum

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
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<{url: string, title: string, type: string} | null>(null);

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

      // Fetch course details using trainer-specific endpoint
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.trainer.courses.getById}/${id}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Failed to fetch course details' }));
        throw new Error(errorData.message || 'Failed to fetch course details');
      }

      const data = await response.json();
      if (!data.success || !data.data) {
        throw new Error(data.message || 'Failed to fetch course details');
      }
      const courseData = data.data;
      setCourse(courseData);

      // Try to get curriculumId from course curriculums first, then fetch separately if needed
      let curriculumIdFound = null;
      
      // Check if course has curriculums populated
      if (courseData.curriculums && Array.isArray(courseData.curriculums) && courseData.curriculums.length > 0) {
        const firstCurriculum = courseData.curriculums[0];
        
        // Handle both populated objects and raw IDs (strings)
        if (typeof firstCurriculum === 'string') {
          curriculumIdFound = firstCurriculum;
          console.log('Found curriculum ID as string from course data:', curriculumIdFound);
        } else if (firstCurriculum && typeof firstCurriculum === 'object') {
          curriculumIdFound = firstCurriculum._id || firstCurriculum.id || firstCurriculum.toString();
          console.log('Found curriculum ID from populated course data:', curriculumIdFound);
        }
      } else if (courseData.curriculum_id) {
        // Check if course has a direct curriculum_id field
        curriculumIdFound = courseData.curriculum_id;
        console.log('Found curriculum ID from course.curriculum_id:', curriculumIdFound);
      }

      // If not found in course data, fetch curriculum by course
      if (!curriculumIdFound) {
        try {
          console.log('Fetching curriculum by course ID:', id);
          const curRes = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.getByCourse}/${id}`, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json', ...(token && { 'Authorization': `Bearer ${token}` }) },
            credentials: 'include'
          });
          
          if (curRes.ok) {
            const curJson = await curRes.json();
            console.log('Curriculum fetch response:', curJson);
            
            if (curJson.status === 200 && curJson.data) {
              const curData = curJson.data;
              // Support both array and single object shapes
              const cur = Array.isArray(curData) ? curData[0] : curData;
              curriculumIdFound = cur?._id || cur?.id;
              console.log('Found curriculum ID from API:', curriculumIdFound);
            } else {
              console.warn('Curriculum API returned non-success status:', curJson);
            }
          } else {
            const errorText = await curRes.text();
            console.warn('Failed to fetch curriculum, status:', curRes.status, 'response:', errorText);
          }
        } catch (e) {
          console.error('Error fetching curriculum by course:', e);
        }
      }

      if (curriculumIdFound) {
        console.log('Setting curriculum ID:', curriculumIdFound);
        setCurriculumId(curriculumIdFound);
      } else {
        console.warn('No curriculum ID found for course:', id);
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

  // Debug logging for sections
  useEffect(() => {
    console.log('Curriculum ID:', curriculumId);
    console.log('Sections loading:', sectionsLoading);
    console.log('Sections count:', sections.length);
    console.log('Sections data:', sections);
  }, [curriculumId, sections, sectionsLoading]);

  // Filter sections and materials for trainer visibility
  // Show sections with display === 'trainer' or display === 'all'
  const currentDate = new Date();
  // Set time to midnight for date comparison
  const today = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());
  
  const filteredSections = sections
    .filter(section => {
      const isVisible = section.display === 'trainer' || section.display === 'all';
      if (!isVisible) {
        console.log('Section filtered out (display):', section.name, 'display:', section.display);
      }
      return isVisible;
    })
    .map(section => {
      const filteredMaterials = section.materials.filter(
        (material: Material) => {
          // First check display visibility
          const isDisplayVisible = material.display === 'trainer' || material.display === 'all';
          if (!isDisplayVisible) {
            console.log('Material filtered out (display):', material.title, 'display:', material.display);
            return false;
          }

          // Skip schedule_date check for monthly_schedule automation - it uses user_display_dates instead
          const isMonthlySchedule = section.automation && section.automation_type === 'monthly_schedule';
          if (isMonthlySchedule) {
            // For monthly_schedule, trainers should see all materials (they manage the schedule)
            return true;
          }

          // If material has automation enabled, check if schedule date has passed
          if (material.automate === true) {
            if (material.schedule_date) {
              const scheduleDate = new Date(material.schedule_date);
              const scheduleDateOnly = new Date(scheduleDate.getFullYear(), scheduleDate.getMonth(), scheduleDate.getDate());
              
              // Compare dates: show material if schedule date is today or in the past
              // This means once the visibility date has passed, it should always be visible
              if (scheduleDateOnly.getTime() <= today.getTime()) {
                // Material is automated and schedule date has passed - show it
                console.log('Material shown (automation):', material.title, 'schedule_date:', material.schedule_date, 'current date:', today);
                return true;
              } else {
                // Material is automated but schedule date hasn't arrived yet - hide it
                console.log('Material filtered out (automation - future date):', material.title, 'schedule_date:', material.schedule_date, 'current date:', today);
                return false;
              }
            } else {
              // Material has automation but no schedule_date - hide it
              console.log('Material filtered out (automation without date):', material.title);
              return false;
            }
          }

          // Material doesn't have automation (automate is false or undefined) - show based on display settings
          return true;
        }
      );
      return {
        ...section,
        materials: filteredMaterials
      };
    });

  // Handle section toggle
  const handleSectionToggle = (sectionId: string) => {
    setExpandedSections({
      ...expandedSections,
      [sectionId]: !expandedSections[sectionId]
    });
  };

  // Helper function to get material icon based on type
  const getMaterialIcon = (type: string) => {
    switch (type.toLowerCase()) {
      case 'video':
        return <Video className="h-4 w-4 text-red-500" />;
      case 'document':
        return <FileText className="h-4 w-4 text-blue-500" />;
      case 'quiz':
        return <HelpCircle className="h-4 w-4 text-yellow-500" />;
      case 'assignment':
        return <Edit className="h-4 w-4 text-green-500" />;
      case 'reading':
        return <BookOpen className="h-4 w-4 text-purple-500" />;
      case 'exercise':
        return <Activity className="h-4 w-4 text-orange-500" />;
      default:
        return <File className="h-4 w-4 text-gray-500" />;
    }
  };

  // Handle video material click
  const handleVideoClick = (material: Material) => {
    if (!material.url) {
      toast.error('Video URL not available');
      return;
    }

    let videoUrl = material.url;
    let videoType = material.type.toLowerCase();

    // Always check if it's a YouTube URL, regardless of the material type
    // This handles cases where 'video' type is used with a YouTube URL
    if (isYoutubeUrl(material.url) || 
        material.url.includes('youtube.com') || 
        material.url.includes('youtu.be')) {
      videoUrl = getYoutubeEmbedUrl(material.url) || material.url;
      videoType = 'youtube';
      console.log('Detected YouTube URL, forcing type to youtube');
    }

    console.log('Opening video modal with:', { url: videoUrl, type: videoType, originalType: material.type });

    setSelectedVideo({
      url: videoUrl,
      title: material.title,
      type: videoType
    });
    setVideoModalOpen(true);
  };

  // Handle material click
  const handleMaterialClick = (material: Material) => {
    if (material.type.toLowerCase() === 'video') {
      handleVideoClick(material);
    } else if (material.url) {
      window.open(material.url, '_blank', 'noopener,noreferrer');
    } else {
      toast.error('Material URL not available');
    }
  };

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
              <h1 className="text-3xl font-bold text-gray-900 mb-4">{course.title}</h1>
              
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
            {/* Course Information Tabs */}
            <Tabs defaultValue="overview" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="curriculum">Curriculum</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Course Image */}
                  {course.image_url && (
                    <div className="bg-gray-200 rounded-lg overflow-hidden">
                      <img
                        src={course.image_url}
                        alt={course.title}
                        className="w-full h-full object-cover max-h-96"
                      />
                    </div>
                  )}
                  
                  {/* Course Overview Card */}
                  <Card className="h-fit">
                    <CardHeader>
                      <CardTitle>Course Overview</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <h4 className="font-semibold mb-2">Description</h4>
                        <p className="text-gray-600 whitespace-pre-line">
                          {formatDescription(course.description) || 'No description available.'}
                        </p>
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
                </div>
              </TabsContent>

              <TabsContent value="curriculum" className="space-y-6">
                {!curriculumId ? (
                  <div className="text-center py-12 border border-dashed rounded-lg">
                    <div className="bg-gray-100 p-3 rounded-full mb-3 mx-auto w-fit">
                      <BookOpen className="h-6 w-6 text-gray-500" />
                    </div>
                    <h3 className="font-medium mb-1">No curriculum found</h3>
                    <p className="text-sm text-gray-500">
                      This course doesn't have a curriculum assigned yet.
                    </p>
                  </div>
                ) : sectionsLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-6 w-1/2" />
                    <Skeleton className="h-24 w-full" />
                    <Skeleton className="h-6 w-2/3" />
                  </div>
                ) : filteredSections && filteredSections.length > 0 ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 mb-4">
                      <BookOpen className="h-5 w-5 text-blue-600" />
                      <div>
                        <h2 className="text-xl font-semibold">Curriculum</h2>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="secondary" className="text-xs">
                            <Users className="h-3 w-3 mr-1" />
                            {filteredSections.length} sections
                          </Badge>
                          <Badge variant="outline" className="text-xs">
                            <Clock className="h-3 w-3 mr-1" />
                            {filteredSections.reduce((total, section) => total + section.materials.length, 0)} materials
                          </Badge>
                        </div>
                      </div>
                    </div>

                    {/* Sections with Materials - Dropdown/Stairs structure */}
                    {filteredSections.map((section) => (
                      <Collapsible
                        key={section.id}
                        open={expandedSections[section.id]}
                        onOpenChange={() => handleSectionToggle(section.id)}
                      >
                        <CollapsibleTrigger asChild>
                          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 cursor-pointer transition-colors border">
                            <div className="flex items-center gap-3">
                              {expandedSections[section.id] ? (
                                <ChevronDown className="h-4 w-4 text-gray-500" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-gray-500" />
                              )}
                              <div>
                                <h4 className="font-medium text-sm">{section.name}</h4>
                                <p className="text-xs text-gray-500">{section.description || 'No description'}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {section.isPrerequisite && (
                                <Badge variant="destructive" className="text-xs">Prerequisite</Badge>
                              )}
                              <Badge variant="outline" className="text-xs">
                                {section.materials?.length || 0} materials
                              </Badge>
                            </div>
                          </div>
                        </CollapsibleTrigger>
                        
                        <CollapsibleContent>
                          <div className="ml-6 mt-3 space-y-2">
                            {section.materials && section.materials.length > 0 ? (
                              section.materials.map((material) => (
                                <div
                                  key={material.id}
                                  className={`flex items-center gap-3 p-3 bg-white border rounded-lg transition-colors ${
                                    material.url 
                                      ? 'hover:bg-gray-50 cursor-pointer' 
                                      : 'opacity-60 cursor-not-allowed'
                                  }`}
                                  onClick={() => material.url && handleMaterialClick(material)}
                                >
                                  <div className="flex-shrink-0">
                                    {getMaterialIcon(material.type)}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                      <h5 className="font-medium text-sm truncate">{material.title}</h5>
                                      {material.isRequired && (
                                        <Badge variant="secondary" className="text-xs">Required</Badge>
                                      )}
                                    </div>
                                    <p className="text-xs text-gray-500 truncate">{material.description || 'No description'}</p>
                                    {material.url && (
                                      <div className="text-xs text-blue-600 hover:text-blue-800 truncate">
                                        {material.type.toLowerCase() === 'video' ? 'Click to play video' : 'Click to open'}
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex-shrink-0">
                                    <Badge variant="outline" className="text-xs">
                                      {material.type}
                                    </Badge>
                                  </div>
                                </div>
                              ))
                            ) : (
                              <div className="text-center py-4 text-gray-500 text-sm">
                                No materials in this section
                              </div>
                            )}
                          </div>
                        </CollapsibleContent>
                      </Collapsible>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 border border-dashed rounded-lg">
                    <div className="bg-gray-100 p-3 rounded-full mb-3 mx-auto w-fit">
                      <BookOpen className="h-6 w-6 text-gray-500" />
                    </div>
                    <h3 className="font-medium mb-1">No sections available</h3>
                    <p className="text-sm text-gray-500">
                      There are no sections available in this curriculum yet.
                    </p>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </div>

        </div>
      </div>

      {/* Video Player Modal */}
      {selectedVideo && (
        <VideoPlayerModal
          isOpen={videoModalOpen}
          onClose={() => {
            setVideoModalOpen(false);
            setSelectedVideo(null);
          }}
          videoUrl={selectedVideo.url}
          videoTitle={selectedVideo.title}
          videoType={selectedVideo.type}
        />
      )}
    </div>
  );
};

export default TrainerCourseDetail;
