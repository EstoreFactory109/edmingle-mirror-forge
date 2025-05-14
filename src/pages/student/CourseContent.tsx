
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

interface CourseMaterial {
  id: string;
  title: string;
  description: string | null;
  type: string;
  url: string | null;
  content: string | null;
  is_required: boolean;
  material_order: number;
}

interface Section {
  id: string;
  name: string;
  description: string | null;
  section_order: number;
  is_expanded: boolean;
  materials: CourseMaterial[];
}

interface CourseData {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  progress: number;
  instructor: string;
  sections: Section[];
}

const CourseContent = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [course, setCourse] = useState<CourseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState('curriculum');
  const [activeMaterialId, setActiveMaterialId] = useState<string | null>(null);
  const [activeMaterial, setActiveMaterial] = useState<CourseMaterial | null>(null);
  const [enrollmentVerified, setEnrollmentVerified] = useState(false);

  useEffect(() => {
    if (id && user) {
      verifyEnrollmentAndFetchCourse();
    }
  }, [id, user]);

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
      const { data: enrollment, error: enrollmentError } = await supabase
        .from('enrollments')
        .select(`
          id,
          status,
          batches(
            id,
            title,
            courses(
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
      
      // Fetch curriculum data for the course
      const { data: curriculumData, error: curriculumError } = await supabase
        .from('curriculum')
        .select('id, name')
        .eq('course_id', id)
        .maybeSingle();
        
      if (curriculumError || !curriculumData) {
        console.error('Error fetching curriculum:', curriculumError);
        toast.error('Failed to load course curriculum');
        setLoading(false);
        return;
      }
      
      console.log('Curriculum data:', curriculumData);
      
      // Fetch curriculum sections
      const { data: sectionsData, error: sectionsError } = await supabase
        .from('curriculum_sections')
        .select('id, name, description, section_order, is_prerequisite')
        .eq('curriculum_id', curriculumData.id)
        .order('section_order', { ascending: true });
      
      if (sectionsError || !sectionsData) {
        console.error('Error fetching sections:', sectionsError);
        toast.error('Failed to load course sections');
        setLoading(false);
        return;
      }
      
      console.log('Sections data:', sectionsData);
      
      // Create expanded sections state
      const initialExpandedState: Record<string, boolean> = {};
      sectionsData.forEach((section) => {
        initialExpandedState[section.id] = false;
      });
      setExpandedSections(initialExpandedState);
      
      // Fetch materials for each section
      const sectionsWithMaterials = await Promise.all(
        sectionsData.map(async (section) => {
          const { data: materialsData, error: materialsError } = await supabase
            .from('curriculum_materials')
            .select('id, title, description, type, url, content, is_required, material_order')
            .eq('section_id', section.id)
            .order('material_order', { ascending: true });
            
          if (materialsError || !materialsData) {
            console.error(`Error fetching materials for section ${section.id}:`, materialsError);
            return {
              ...section,
              is_expanded: false,
              materials: []
            };
          }
          
          console.log(`Materials for section ${section.id}:`, materialsData);
          
          return {
            ...section,
            is_expanded: false,
            materials: materialsData || []
          };
        })
      );
      
      // Format the course data
      const formattedCourse: CourseData = {
        id: courseData.id,
        title: courseData.title,
        description: courseData.description,
        imageUrl: courseData.image_url,
        progress: 0, // Will implement progress tracking later
        instructor: "Course Instructor",
        sections: sectionsWithMaterials
      };
      
      setCourse(formattedCourse);
      
      // Set the first material as active if available
      if (sectionsWithMaterials.length > 0 && sectionsWithMaterials[0].materials.length > 0) {
        const firstMaterial = sectionsWithMaterials[0].materials[0];
        setActiveMaterialId(firstMaterial.id);
        setActiveMaterial(firstMaterial);
        // Expand the first section
        setExpandedSections({
          ...initialExpandedState,
          [sectionsWithMaterials[0].id]: true
        });
      }
      
    } catch (error) {
      console.error('Error:', error);
      toast.error('An error occurred while loading course data');
    } finally {
      setLoading(false);
    }
  };

  const handleSectionToggle = (sectionId: string) => {
    setExpandedSections({
      ...expandedSections,
      [sectionId]: !expandedSections[sectionId]
    });
  };

  const handleMaterialSelect = (material: CourseMaterial) => {
    setActiveMaterialId(material.id);
    setActiveMaterial(material);
  };

  const renderMaterialContent = () => {
    if (!activeMaterial) {
      return (
        <div className="flex items-center justify-center h-64">
          <p className="text-gray-500">Select a lesson to start learning</p>
        </div>
      );
    }

    switch (activeMaterial.type) {
      case 'video':
        return (
          <div className="mb-4">
            <h3 className="text-xl font-bold mb-2">{activeMaterial.title}</h3>
            {activeMaterial.url ? (
              <div className="relative w-full pt-[56.25%]">
                <iframe 
                  src={activeMaterial.url}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                  allowFullScreen
                  className="absolute top-0 left-0 w-full h-full rounded-md"
                ></iframe>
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

  if (loading) {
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

  return (
    <div className="container max-w-7xl p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">{course.title}</h1>
        <div className="text-sm text-gray-500 mt-1">
          <span>Instructor: {course.instructor}</span>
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
                <span>{course.sections.length} sections</span>
                <span>
                  {course.sections.reduce((acc, section) => acc + section.materials.length, 0)} lessons
                </span>
              </div>
            </div>
            
            <div className="p-2">
              <Progress value={course.progress} className="h-2 my-2" />
              <div className="text-right text-xs text-gray-500">
                {course.progress}% complete
              </div>
            </div>

            <div className="divide-y">
              {course.sections.map((section) => (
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
