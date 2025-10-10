import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Skeleton } from '@/components/ui/skeleton';
import { AspectRatio } from '@/components/ui/aspect-ratio';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { ChevronDown, BookOpen } from 'lucide-react';
import { useCurriculumSections } from '@/hooks/useCurriculumSections';
import { Material } from '@/types/curriculum';
import { useZoomMeetings } from '@/hooks/useZoomMeetings';
import ZoomMeetingCard from '@/components/student/ZoomMeetingCard';
import YouTubeVideoDisplay from '@/components/student/YouTubeVideoDisplay';
import RecordingsTab from '@/components/student/RecordingsTab';
import { useBatchesData } from '@/hooks/useBatchesData';

const CourseContent = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [course, setCourse] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState('curriculum');
  const [activeMaterialId, setActiveMaterialId] = useState<string | null>(null);
  const [activeMaterial, setActiveMaterial] = useState<Material | null>(null);
  const [enrollmentVerified, setEnrollmentVerified] = useState(false);
  const [curriculums, setCurriculums] = useState<any[]>([]);
  const [activeCurriculumId, setActiveCurriculumId] = useState<string | null>(null);
  const [batchId, setBatchId] = useState<string | null>(null);
  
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
      
      // First, validate the course and ensure the user is enrolled
      // Updated to use .maybeSingle() instead of .single() to handle multiple results
      const { data: enrollment, error: enrollmentError } = await supabase
        .from('enrollments')
        .select(`
          id,
          status,
          batches!inner(
            id,
            title,
            courses!inner(
              id,
              title,
              description,
              image_url
            )
          )
        `)
        .eq('student_id', user.id)
        .eq('batches.courses.id', id)
        .maybeSingle();
      
      if (enrollmentError) {
        console.error('Error fetching enrollment:', enrollmentError);
        toast.error('Failed to load course data');
        setLoading(false);
        return;
      }
      
      console.log('Enrollment data:', enrollment);
      
      if (!enrollment) {
        toast.error('You are not enrolled in this course');
        navigate('/student/courses');
        setLoading(false);
        return;
      }
      
      setEnrollmentVerified(true);
      const courseData = enrollment.batches.courses;
      setBatchId(enrollment.batches.id);
      
      // Fetch ALL curriculum data for the course
      const { data: curriculumData, error: curriculumError } = await supabase
        .from('curriculum')
        .select('id, name, created_at')
        .eq('course_id', id)
        .order('created_at', { ascending: false });
        
      if (curriculumError) {
        console.error('Error fetching curriculum:', curriculumError);
        toast.error('Failed to load course curriculum');
        setLoading(false);
        return;
      }
      
      if (!curriculumData || curriculumData.length === 0) {
        console.error('No curriculum found for course:', id);
        setCurriculums([]);
      } else {
        // Set all available curriculums
        console.log('Curriculum data found:', curriculumData.length, 'curricula');
        setCurriculums(curriculumData);
        
        // Set the first curriculum as active
        setActiveCurriculumId(curriculumData[0].id);
      }
      
      // Format the course data
      const formattedCourse = {
        id: courseData.id,
        title: courseData.title,
        description: courseData.description,
        imageUrl: courseData.image_url,
        progress: 0, // Will implement progress tracking later
        instructor: "Course Instructor"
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
    // Set the first material as active if available when sections load
    if (sections.length > 0) {
      // Initialize expanded sections state
      const initialExpandedState: Record<string, boolean> = {};
      sections.forEach((section) => {
        initialExpandedState[section.id] = false;
      });
      
      // Expand the first section if it has materials
      if (sections[0].materials && sections[0].materials.length > 0) {
        initialExpandedState[sections[0].id] = true;
        setActiveMaterialId(sections[0].materials[0].id);
        setActiveMaterial(sections[0].materials[0]);
      }
      
      setExpandedSections(initialExpandedState);
    }
  }, [sections]);

  const handleSectionToggle = (sectionId: string) => {
    setExpandedSections({
      ...expandedSections,
      [sectionId]: !expandedSections[sectionId]
    });
  };

  const handleMaterialSelect = (material: Material) => {
    setActiveMaterialId(material.id);
    setActiveMaterial(material);
  };

  const handleCurriculumChange = (curriculumId: string) => {
    setActiveCurriculumId(curriculumId);
    // Reset active material when changing curriculum
    setActiveMaterial(null);
    setActiveMaterialId(null);
  };

  // Helper function to extract YouTube video ID
  const getYoutubeVideoId = (url: string): string | null => {
    if (!url) return null;
    
    // Try to match various YouTube URL formats
    const regExp = /^(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:embed\/|watch\?v=|v\/)|youtu\.be\/)([\w-]{11})(?:\S+)?$/;
    const match = url.match(regExp);
    
    return match ? match[1] : null;
  };

  // Helper function to get full YouTube embed URL
  const getYoutubeEmbedUrl = (url: string): string | null => {
    const videoId = getYoutubeVideoId(url);
    return videoId ? `https://www.youtube.com/embed/${videoId}` : null;
  };

  // Helper function to check if URL is a YouTube URL
  const isYoutubeUrl = (url: string): boolean => {
    return !!getYoutubeVideoId(url);
  };

  const renderMaterialContent = () => {
    if (!activeMaterial) {
      return (
        <div className="flex items-center justify-center h-64">
          <p className="text-gray-500">Select a lesson to start learning</p>
        </div>
      );
    }

    switch (activeMaterial.type.toLowerCase()) {
      case 'youtube':
        return (
          <div className="mb-4">
            <h3 className="text-xl font-bold mb-2">{activeMaterial.title}</h3>
            {activeMaterial.url ? (
              <div className="relative w-full rounded-lg overflow-hidden">
                <YouTubeVideoDisplay videoId={getYoutubeVideoId(activeMaterial.url) || ''} />
              </div>
            ) : (
              <div className="bg-gray-200 p-8 text-center rounded-md">
                <p>YouTube video URL not available</p>
              </div>
            )}
            {activeMaterial.description && (
              <div className="mt-4">
                <h4 className="font-semibold mb-2">Description</h4>
                <p className="text-gray-700">{activeMaterial.description}</p>
              </div>
            )}
          </div>
        );
      
      case 'video':
        return (
          <div className="mb-4">
            <h3 className="text-xl font-bold mb-2">{activeMaterial.title}</h3>
            {activeMaterial.url ? (
              <div>
                {isYoutubeUrl(activeMaterial.url) ? (
                  // Use our custom component for YouTube videos
                  <div className="relative w-full rounded-lg overflow-hidden">
                    <YouTubeVideoDisplay videoId={getYoutubeVideoId(activeMaterial.url) || ''} />
                  </div>
                ) : (
                  // Regular video player for non-YouTube videos
                  <div className="relative w-full rounded-lg overflow-hidden">
                    <AspectRatio ratio={16 / 9}>
                      <video 
                        controls 
                        className="absolute top-0 left-0 w-full h-full"
                      >
                        <source src={activeMaterial.url} type="video/mp4" />
                        Your browser does not support the video tag.
                      </video>
                    </AspectRatio>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-gray-200 p-8 text-center rounded-md">
                <p>Video URL not available</p>
              </div>
            )}
            {activeMaterial.description && (
              <div className="mt-4">
                <h4 className="font-semibold mb-2">Description</h4>
                <p className="text-gray-700">{activeMaterial.description}</p>
              </div>
            )}
          </div>
        );
      
      case 'document':
      case 'pdf':
        return (
          <div className="mb-4">
            <h3 className="text-xl font-bold mb-4">{activeMaterial.title}</h3>
            {activeMaterial.url ? (
              <div className="border rounded-lg overflow-hidden">
                <iframe 
                  src={`${activeMaterial.url}#toolbar=0&navpanes=0`}
                  className="w-full h-[600px]"
                ></iframe>
              </div>
            ) : (
              <div className="bg-gray-200 p-8 text-center rounded-md">
                <p>Document not available</p>
              </div>
            )}
            {activeMaterial.description && (
              <div className="mt-4">
                <h4 className="font-semibold mb-2">Description</h4>
                <p className="text-gray-700">{activeMaterial.description}</p>
              </div>
            )}
          </div>
        );
      
      case 'text':
        return (
          <div className="mb-4">
            <h3 className="text-xl font-bold mb-4">{activeMaterial.title}</h3>
            <div className="prose max-w-none">
              {activeMaterial.content ? (
                <div dangerouslySetInnerHTML={{ __html: activeMaterial.content }} />
              ) : (
                <p className="text-gray-500">No content available for this document</p>
              )}
            </div>
          </div>
        );
      
      case 'quiz':
        return (
          <div className="mb-4">
            <h3 className="text-xl font-bold mb-4">{activeMaterial.title}</h3>
            <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-md">
              <p>This quiz will be available soon. Stay tuned!</p>
            </div>
          </div>
        );
      
      default:
        return (
          <div className="mb-4">
            <h3 className="text-xl font-bold mb-4">{activeMaterial.title}</h3>
            {activeMaterial.description && (
              <p className="text-gray-700">{activeMaterial.description}</p>
            )}
          </div>
        );
    }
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
  const activeCurriculumName = curriculums.find(c => c.id === activeCurriculumId)?.name || 'Curriculum';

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
        <div className="flex-grow md:w-3/4">
          <Tabs defaultValue={activeTab} onValueChange={setActiveTab}>
            <TabsList className="border-b w-full justify-start rounded-none p-0 h-auto">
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
              <TabsTrigger 
                value="qa" 
                className="px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                Q&A
              </TabsTrigger>
            </TabsList>

            <TabsContent value="curriculum" className="pt-6">
              {renderMaterialContent()}
            </TabsContent>

            <TabsContent value="overview" className="pt-6">
              <div className="space-y-4">
                <h2 className="text-xl font-bold">Course Description</h2>
                <p className="text-gray-700">{course.description}</p>
                
                {course.imageUrl && (
                  <div className="mt-4">
                    <div className="w-full">
                      <AspectRatio ratio={16 / 9}>
                        <img 
                          src={course.imageUrl} 
                          alt={course.title} 
                          className="rounded-lg object-cover w-full h-full" 
                        />
                      </AspectRatio>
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

            <TabsContent value="qa" className="pt-6">
              <div className="bg-gray-50 p-8 rounded-lg text-center">
                <h3 className="text-lg font-semibold mb-2">Have a question?</h3>
                <p className="text-gray-600 mb-4">Ask your instructor anything about the course content.</p>
                <Button className="bg-edmingle-primary hover:bg-edmingle-dark">
                  Ask a Question
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </div>

        {/* Curriculum Sidebar */}
        <div className="md:w-1/4">
          <div className="bg-white rounded-lg border shadow-sm">
            <div className="p-4 border-b">
              <h3 className="font-bold">Course Content</h3>
              <div className="flex justify-between text-sm mt-1">
                <span>{sections.length} sections</span>
                <span>
                  {sections.reduce((acc, section) => acc + section.materials.length, 0)} lessons
                </span>
              </div>
            </div>
            
            <div className="p-2">
              <Progress value={course.progress} className="h-2 my-2" />
              <div className="text-right text-xs text-gray-500">
                {course.progress}% complete
              </div>
            </div>

            {/* Curriculum Selector - Moved here from top of page */}
            {curriculums.length > 0 && (
              <div className="px-4 py-3 bg-gray-50 border-t border-b">
                <h4 className="text-xs font-medium text-gray-500 uppercase mb-2">Select Curriculum</h4>
                <div className="flex flex-wrap gap-2">
                  {curriculums.map((curriculum) => (
                    <Button
                      key={curriculum.id}
                      variant={activeCurriculumId === curriculum.id ? "default" : "outline"}
                      size="sm"
                      onClick={() => handleCurriculumChange(curriculum.id)}
                      className="text-xs"
                    >
                      {curriculum.name}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {/* Active Curriculum Name Display */}
            {activeCurriculumId && (
              <div className="px-4 py-2 bg-edmingle-light">
                <h3 className="font-medium text-edmingle-primary text-sm">
                  {activeCurriculumName}
                </h3>
              </div>
            )}

            <div className="divide-y">
              {sections.map((section) => (
                <Collapsible 
                  key={section.id} 
                  open={expandedSections[section.id]} 
                  onOpenChange={() => handleSectionToggle(section.id)}
                >
                  <CollapsibleTrigger className="w-full p-4 flex items-center justify-between hover:bg-gray-50 cursor-pointer">
                    <div className="flex flex-col items-start text-left">
                      <span className="font-medium">{section.name}</span>
                      <span className="text-xs text-gray-500">
                        {section.materials.length} lessons
                      </span>
                    </div>
                    <ChevronDown 
                      className={`h-5 w-5 transition-transform ${
                        expandedSections[section.id] ? "transform rotate-180" : ""
                      }`} 
                    />
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="py-1 px-2 bg-gray-50">
                      {section.materials.map((material) => (
                        <button
                          key={material.id}
                          className={`flex items-center w-full px-4 py-3 text-left text-sm rounded-md ${
                            activeMaterialId === material.id 
                              ? "bg-edmingle-light text-edmingle-primary" 
                              : "hover:bg-gray-100"
                          }`}
                          onClick={() => handleMaterialSelect(material)}
                        >
                          <BookOpen className="h-4 w-4 mr-2 flex-shrink-0" />
                          <span className="line-clamp-1">{material.title}</span>
                        </button>
                      ))}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CourseContent;
