import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/lib/api-config';
import { ChevronDown, ChevronRight, BookOpen, Calendar, Clock, Users, ExternalLink, CheckCircle, AlertCircle, User, CreditCard, MapPin, Video, FileText, HelpCircle, Edit, Activity, File } from 'lucide-react';
import { useCurriculumSections } from '@/hooks/useCurriculumSections';
import { Material } from '@/types/curriculum';
import { useZoomMeetings } from '@/hooks/useZoomMeetings';
import ZoomMeetingCard from '@/components/student/ZoomMeetingCard';
import RecordingsTab from '@/components/student/RecordingsTab';
import { useBatchesData } from '@/hooks/useBatchesData';
import VideoPlayerModal from '@/components/ui/VideoPlayerModal';
import { isYoutubeUrl, getYoutubeEmbedUrl } from '@/utils/videoUtils';

const CourseContent = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [course, setCourse] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState('details');
  const [enrollmentVerified, setEnrollmentVerified] = useState(false);
  const [curriculums, setCurriculums] = useState<any[]>([]);
  const [activeCurriculumId, setActiveCurriculumId] = useState<string | null>(null);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [enrollmentDetails, setEnrollmentDetails] = useState<any>(null);
  const [batchDetails, setBatchDetails] = useState<any>(null);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<{url: string, title: string, type: string} | null>(null);
  
  // Use the improved curriculum sections hook
  const { sections, isLoading: sectionsLoading } = useCurriculumSections(activeCurriculumId || undefined);
  
  // Get zoom meetings for this course directly by course ID
  const { meetings, loading: meetingsLoading } = useZoomMeetings(
    id ? { courseId: id } : undefined
  );

  // Fetch batch data for this course
  const { batches, loading: batchesLoading } = useBatchesData(id, true);

  useEffect(() => {
    if (id && user) {
      verifyEnrollmentAndFetchCourse();
    }
  }, [id, user]);

  // Console log batch data when it's fetched
  useEffect(() => {
    if (batches && batches.length > 0) {
      console.log('=== BATCH DATA FOR COURSE ===');
      console.log('Course ID:', id);
      console.log('Number of batches:', batches.length);
      console.log('Batch data:', batches);
      
      // Log each batch individually for better readability
      batches.forEach((batch, index) => {
        console.log(`Batch ${index + 1}:`, {
          id: batch.id,
          title: batch.title,
          start_date: batch.start_date,
          end_date: batch.end_date,
          max_students: batch.max_students,
          schedule: batch.schedule,
          trainer: batch.trainer,
          course: batch.courses
        });
      });
      console.log('=== END BATCH DATA ===');
    }
  }, [batches, id]);

  const verifyEnrollmentAndFetchCourse = async () => {
    try {
      setLoading(true);
      
      if (!user || !id) {
        toast.error('Authentication required');
        navigate('/auth/login');
        return;
      }
      
      console.log('Checking enrollment for course:', id);
      console.log('User ID:', user.id);
      
      // Fetch enrollment data from server API using student enrolled courses endpoint
      const response = await fetch(`${API_BASE_URL}/student/enrolled-courses`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('API Error Response:', errorText);
        toast.error('Failed to load course data');
        setLoading(false);
        return;
      }

      const result = await response.json();
      console.log('Enrollment API response:', result);

      if (result.status !== 200 || !result.data) {
        toast.error('Failed to load enrollment data');
        setLoading(false);
        return;
      }

      const enrollments = result.data.enrollments || [];
      console.log('Found enrollments:', enrollments.length);

      // Find enrollment for this specific course
      const enrollment = enrollments.find((e: any) => 
        e.course_id && (e.course_id._id === id || e.course_id.id === id)
      );

      console.log('Found enrollment for course:', enrollment);

      if (!enrollment) {
        toast.error('You are not enrolled in this course');
        navigate('/student/courses');
        setLoading(false);
        return;
      }

      setEnrollmentVerified(true);
      const courseData = enrollment.course_id;
      setBatchId(enrollment.batch_id?._id || enrollment.batch_id?.id);
      
      // Store detailed enrollment and batch information
      setEnrollmentDetails(enrollment);
      setBatchDetails(enrollment.batch_id);
      
      // Set course data
      setCourse(courseData);
      
      // Parse schedule information if available
      if (enrollment.batch_id?.schedule) {
        try {
          const scheduleData = typeof enrollment.batch_id.schedule === 'string' 
            ? JSON.parse(enrollment.batch_id.schedule) 
            : enrollment.batch_id.schedule;
          setSchedules(Array.isArray(scheduleData) ? scheduleData : []);
        } catch (error) {
          console.error('Error parsing schedule data:', error);
          setSchedules([]);
        }
      }
      
      // Fetch curriculum data from server API
      try {
        const curriculumResponse = await fetch(`${API_BASE_URL}/curriculum/curriculum-by-course/${id}`, {
          method: 'GET',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
        });

        if (curriculumResponse.ok) {
          const curriculumResult = await curriculumResponse.json();
          if (curriculumResult.status === 200 && curriculumResult.data) {
            const curriculumData = curriculumResult.data || [];
            setCurriculums(curriculumData);
            if (curriculumData.length > 0) {
              setActiveCurriculumId(curriculumData[0]._id || curriculumData[0].id);
            }
            console.log('Found curriculums:', curriculumData.length);
          }
        } else {
          console.log('No curriculums found for this course');
          setCurriculums([]);
        }
      } catch (curriculumError) {
        console.error('Error fetching curriculum:', curriculumError);
        setCurriculums([]);
      }
      
      // Format the course data
      const formattedCourse = {
        id: courseData._id || courseData.id,
        title: courseData.title,
        description: courseData.description,
        imageUrl: courseData.image_url,
        progress: 0, // Will implement progress tracking later
        instructor: courseData.instructor || "Course Instructor",
        duration_hours: courseData.duration_hours
      };
      
      setCourse(formattedCourse);
      
    } catch (error) {
      console.error('Error:', error);
      toast.error('An error occurred while loading course data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Initialize expanded sections state when sections load
    if (sections.length > 0) {
      const initialExpandedState: Record<string, boolean> = {};
      sections.forEach((section) => {
        initialExpandedState[section.id] = false;
      });
      
      setExpandedSections(initialExpandedState);
    }
  }, [sections]);

  const handleSectionToggle = (sectionId: string) => {
    setExpandedSections({
      ...expandedSections,
      [sectionId]: !expandedSections[sectionId]
    });
  };


  const handleCurriculumChange = (curriculumId: string) => {
    setActiveCurriculumId(curriculumId);
  };


  // Helper function to format dates
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  // Helper function to get status color
  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'active':
      case 'completed':
      case 'paid':
        return 'bg-green-100 text-green-800';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'failed':
      case 'cancelled':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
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

    // Handle YouTube URLs
    if (isYoutubeUrl(material.url)) {
      videoUrl = getYoutubeEmbedUrl(material.url) || material.url;
      videoType = 'youtube';
    }

    setSelectedVideo({
      url: videoUrl,
      title: material.title,
      type: videoType
    });
    setVideoModalOpen(true);
  };

  // Handle non-video material click (open in new tab)
  const handleMaterialClick = (material: Material) => {
    if (material.type.toLowerCase() === 'video') {
      handleVideoClick(material);
    } else if (material.url) {
      window.open(material.url, '_blank', 'noopener,noreferrer');
    } else {
      toast.error('Material URL not available');
    }
  };

  // Helper function to get day name from day number
  const getDayName = (dayNumber: number) => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[dayNumber] || 'Unknown';
  };


  if (loading || sectionsLoading) {
    return (
      <div className="container max-w-7xl p-6">
        <div className="flex flex-col space-y-4">
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-6">
            <div className="col-span-2">
              <Skeleton className="h-[400px] w-full" />
            </div>
            <div>
              <Skeleton className="h-[600px] w-full" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!course || !enrollmentVerified) {
    return (
      <div className="container max-w-7xl p-6">
        <div className="text-center py-12">
          <p className="text-lg text-gray-500">Course not found or you are not enrolled</p>
          <Button
            onClick={() => navigate('/student/courses')}
            className="mt-4 bg-edmingle-primary hover:bg-edmingle-dark"
          >
            View Your Courses
          </Button>
        </div>
      </div>
    );
  }

  // Find active curriculum name
  const activeCurriculumName = curriculums.find(c => (c._id || c.id) === activeCurriculumId)?.name || 'Curriculum';

  return (
    <div className="container max-w-7xl p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">{course?.title}</h1>
        <div className="text-sm text-gray-500 mt-1">
          <span>Instructor: {course?.instructor}</span>
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        {/* Main Content Area */}
        <div className="flex-grow w-full">
          <Tabs defaultValue={activeTab} onValueChange={setActiveTab}>
            <TabsList className="border-b w-full justify-start rounded-none p-0 h-auto">
              <TabsTrigger 
                value="details" 
                className="px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                Course Details
              </TabsTrigger>
              <TabsTrigger 
                value="curriculum" 
                className="px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                Curriculum
              </TabsTrigger>
              <TabsTrigger 
                value="overview" 
                className="px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                Overview
              </TabsTrigger>
              <TabsTrigger 
                value="zoom" 
                className="px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                Live Classes
              </TabsTrigger>
              <TabsTrigger 
                value="recordings" 
                className="px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                Recordings
              </TabsTrigger>
            </TabsList>

            <TabsContent value="details" className="pt-6">
              <div className="space-y-6">
                {/* Course Information */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <BookOpen className="h-5 w-5" />
                      Course Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-medium text-gray-500">Course Title</label>
                        <p className="text-lg font-semibold">{course?.title}</p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-500">Instructor</label>
                        <p className="text-lg">{course?.instructor || 'Not specified'}</p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-500">Duration</label>
                        <p className="text-lg">{course?.duration_hours ? `${course.duration_hours} hours` : 'Not specified'}</p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-500">Course ID</label>
                        <p className="font-mono text-sm">{course?.id}</p>
                      </div>
                    </div>
                    {course?.description && (
                      <div>
                        <label className="text-sm font-medium text-gray-500">Description</label>
                        <p className="text-gray-700 mt-1">{course.description}</p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Enrollment Information */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <User className="h-5 w-5" />
                      Your Enrollment
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-medium text-gray-500">Enrollment Status</label>
                        <div className="mt-1">
                          <Badge className={getStatusColor(enrollmentDetails?.status || '')}>
                            {enrollmentDetails?.status || 'Unknown'}
                          </Badge>
                        </div>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-500">Payment Status</label>
                        <div className="mt-1">
                          <Badge className={getStatusColor(enrollmentDetails?.payment_status || '')}>
                            {enrollmentDetails?.payment_status || 'Unknown'}
                          </Badge>
                        </div>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-500">Enrolled Date</label>
                        <p className="text-lg">{enrollmentDetails?.created_at ? formatDate(enrollmentDetails.created_at) : 'Not available'}</p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-500">Enrollment ID</label>
                        <p className="font-mono text-sm">{enrollmentDetails?.id}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Batch Information */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="h-5 w-5" />
                      Batch Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-medium text-gray-500">Batch Name</label>
                        <p className="text-lg font-semibold">{batchDetails?.title || 'Not specified'}</p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-500">Max Students</label>
                        <p className="text-lg">{batchDetails?.max_students || 'Not specified'}</p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-500">Start Date</label>
                        <p className="text-lg">{batchDetails?.start_date ? formatDate(batchDetails.start_date) : 'Not specified'}</p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-500">End Date</label>
                        <p className="text-lg">{batchDetails?.end_date ? formatDate(batchDetails.end_date) : 'Not specified'}</p>
                      </div>
                    </div>
                    {batchDetails?.zoom_join_url && (
                      <div>
                        <label className="text-sm font-medium text-gray-500">Join Meeting Link</label>
                        <div className="mt-2">
                          <Button 
                            onClick={() => window.open(batchDetails.zoom_join_url, '_blank')}
                            className="bg-blue-600 hover:bg-blue-700 text-white"
                          >
                            <ExternalLink className="h-4 w-4 mr-2" />
                            Join Live Class
                          </Button>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Class Schedule */}
                {schedules.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Calendar className="h-5 w-5" />
                        Class Schedule
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {schedules.map((schedule, index) => (
                          <div key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                            <div className="flex items-center gap-4">
                              <div className="flex items-center gap-2">
                                <Calendar className="h-4 w-4 text-gray-500" />
                                <span className="font-medium">{getDayName(schedule.day_of_week)}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <Clock className="h-4 w-4 text-gray-500" />
                                <span>{schedule.start_time} - {schedule.end_time}</span>
                              </div>
                            </div>
                            {schedule.zoom_join_url && (
                              <Button 
                                size="sm"
                                onClick={() => window.open(schedule.zoom_join_url, '_blank')}
                                className="bg-blue-600 hover:bg-blue-700 text-white"
                              >
                                <ExternalLink className="h-3 w-3 mr-1" />
                                Join
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}

              </div>
            </TabsContent>

            <TabsContent value="curriculum" className="pt-6">
              <div className="space-y-6">
                {/* Curriculum Selector */}
                {curriculums.length > 0 && (
                  <div className="bg-gray-50 p-4 rounded-lg border">
                    <h4 className="text-sm font-medium text-gray-700 mb-3">Select Curriculum</h4>
                    <div className="flex flex-wrap gap-2">
                      {curriculums.map((curriculum) => (
                        <Button
                          key={curriculum._id || curriculum.id}
                          variant={activeCurriculumId === (curriculum._id || curriculum.id) ? "default" : "outline"}
                          size="sm"
                          onClick={() => handleCurriculumChange(curriculum._id || curriculum.id)}
                          className="text-sm"
                        >
                          {curriculum.name}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Active Curriculum Display */}
                {activeCurriculumId && sections.length > 0 ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3 mb-4">
                      <BookOpen className="h-5 w-5 text-blue-600" />
                      <div>
                        <h2 className="text-xl font-semibold">{activeCurriculumName}</h2>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="secondary" className="text-xs">
                            <Users className="h-3 w-3 mr-1" />
                            {sections.length} sections
                          </Badge>
                          <Badge variant="outline" className="text-xs">
                            <Clock className="h-3 w-3 mr-1" />
                            {sections.reduce((total, section) => total + section.materials.length, 0)} materials
                          </Badge>
                        </div>
                      </div>
                    </div>

                    {/* Sections with Materials */}
                    <div className="space-y-3">
                      {sections.map((section) => (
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
                  </div>
                ) : (
                  <div className="text-center py-12 border border-dashed rounded-lg">
                    <div className="bg-gray-100 p-3 rounded-full mb-3 mx-auto w-fit">
                      <BookOpen className="h-6 w-6 text-gray-500" />
                    </div>
                    <h3 className="font-medium mb-1">No curriculum available</h3>
                    <p className="text-sm text-gray-500">
                      The curriculum for this course is not available yet.
                    </p>
                  </div>
                )}

              </div>
            </TabsContent>

            <TabsContent value="overview" className="pt-6">
              <div className="space-y-4">
                <h2 className="text-xl font-bold">Course Description</h2>
                <p className="text-gray-700">{course.description}</p>
                
                {course.imageUrl && (
                  <div className="mt-4">
                    <div className="w-full">
                      <img 
                        src={course.imageUrl} 
                        alt={course.title} 
                        className="rounded-lg object-cover w-full h-auto max-h-96" 
                      />
                    </div>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="zoom" className="pt-6">
              <div className="space-y-4">
                <h2 className="text-lg font-medium mb-4">Live Classes for this Course</h2>
                
                {meetingsLoading ? (
                  <div className="space-y-6">
                    {[...Array(2)].map((_, i) => (
                      <Skeleton key={i} className="h-40 w-full" />
                    ))}
                  </div>
                ) : meetings.length > 0 ? (
                  <div className="space-y-4">
                    {meetings.map(meeting => (
                      <ZoomMeetingCard key={meeting.id} meeting={meeting} />
                    ))}
                  </div>
                ) : (
                  <div className="bg-gray-50 p-8 rounded-lg text-center">
                    <p className="text-gray-500">No live classes have been scheduled for this course yet.</p>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="recordings" className="pt-6">
              <RecordingsTab courseId={id} batchId={batchId} />
            </TabsContent>

          </Tabs>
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
          title={selectedVideo.title}
          type={selectedVideo.type}
        />
      )}
    </div>
  );
};

export default CourseContent;
