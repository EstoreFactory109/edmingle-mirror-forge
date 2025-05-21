
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { Material } from '@/types/curriculum';
import { useCurriculumSections } from '@/hooks/useCurriculumSections';
import { useZoomMeetings } from '@/hooks/useZoomMeetings';

// Imported components
import CourseHeader from '@/components/student/course/CourseHeader';
import CourseContentSkeleton from '@/components/student/course/CourseContentSkeleton';
import CourseSidebar from '@/components/student/course/CourseSidebar';
import MaterialContent from '@/components/student/course/MaterialContent';
import OverviewTab from '@/components/student/course/TabContents/OverviewTab';
import ZoomTab from '@/components/student/course/TabContents/ZoomTab';
import QATab from '@/components/student/course/TabContents/QATab';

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
  const [curriculumId, setCurriculumId] = useState<string | null>(null);
  const [batchId, setBatchId] = useState<string | null>(null);
  
  // Use the curriculum sections hook
  const { sections, isLoading: sectionsLoading } = useCurriculumSections(curriculumId || undefined);
  
  // Get zoom meetings for this course's batch
  const { meetings, loading: meetingsLoading } = useZoomMeetings(batchId || undefined);

  console.log('CourseContent rendered with id:', id);
  console.log('Current user:', user);

  useEffect(() => {
    if (id && user) {
      console.log('CourseContent: Verifying enrollment for course ID:', id);
      verifyEnrollmentAndFetchCourse();
    } else {
      console.log('CourseContent: Missing id or user', { id, userId: user?.id });
    }
  }, [id, user]);

  const verifyEnrollmentAndFetchCourse = async () => {
    try {
      setLoading(true);
      
      if (!user || !id) {
        console.error('Authentication required or missing course ID');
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
        console.error('User not enrolled in this course');
        toast.error('You are not enrolled in this course');
        navigate('/student/courses');
        setLoading(false);
        return;
      }
      
      setEnrollmentVerified(true);
      const courseData = enrollment.batches.courses;
      setBatchId(enrollment.batches.id);
      
      // Fetch curriculum data for the course
      const { data: curriculumData, error: curriculumError } = await supabase
        .from('curriculum')
        .select('id, name')
        .eq('course_id', id)
        .maybeSingle();
        
      if (curriculumError) {
        console.error('Error fetching curriculum:', curriculumError);
        toast.error('Failed to load course curriculum');
        setLoading(false);
        return;
      }
      
      if (!curriculumData) {
        console.error('No curriculum found for course:', id);
        setCurriculumId(null);
      } else {
        console.log('Curriculum data:', curriculumData);
        setCurriculumId(curriculumData.id);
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
    console.log('Sections updated:', sections);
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
        console.log('Setting active material:', sections[0].materials[0]);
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
    console.log('Material selected:', material);
    setActiveMaterialId(material.id);
    setActiveMaterial(material);
  };

  if (loading || sectionsLoading) {
    return <CourseContentSkeleton />;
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
      <CourseHeader 
        course={course} 
        activeTab={activeTab} 
        setActiveTab={setActiveTab} 
      />

      <div className="flex flex-col md:flex-row gap-6">
        {/* Main Content Area */}
        <div className="flex-grow md:w-3/4">
          <TabsContent value="curriculum" className="pt-6">
            <MaterialContent material={activeMaterial} />
          </TabsContent>

          <TabsContent value="overview" className="pt-6">
            <OverviewTab course={course} />
          </TabsContent>

          <TabsContent value="zoom" className="pt-6">
            <ZoomTab meetings={meetings} loading={meetingsLoading} />
          </TabsContent>

          <TabsContent value="qa" className="pt-6">
            <QATab />
          </TabsContent>
        </div>

        {/* Curriculum Sidebar */}
        <CourseSidebar
          sections={sections}
          expandedSections={expandedSections}
          activeMaterialId={activeMaterialId}
          onSectionToggle={handleSectionToggle}
          onMaterialSelect={handleMaterialSelect}
          courseProgress={course.progress}
        />
      </div>
    </div>
  );
};

export default CourseContent;
