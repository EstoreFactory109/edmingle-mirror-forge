
import React, { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useCurriculumSections } from '@/hooks/useCurriculumSections';
import { useZoomMeetings } from '@/hooks/useZoomMeetings';
import { useCourseEnrollment } from '@/hooks/useCourseEnrollment';
import { useCourseContent } from '@/hooks/useCourseContent';
import CourseContentSidebar from '@/components/student/course-content/CourseContentSidebar';
import CourseContentTabs from '@/components/student/course-content/CourseContentTabs';
import { toast } from 'sonner';

const CourseContent = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  
  useEffect(() => {
    console.log('CourseContent mounted with ID:', id);
  }, [id]);
  
  // Use the custom hooks for data fetching and state management
  const { 
    course, 
    loading, 
    enrollmentVerified, 
    curriculumId, 
    batchId 
  } = useCourseEnrollment(id, user?.id);
  
  // Use the improved curriculum sections hook
  const { sections, isLoading: sectionsLoading } = useCurriculumSections(curriculumId || undefined);
  
  // Use course content hook for UI state management
  const {
    expandedSections,
    activeMaterialId,
    activeMaterial,
    activeTab,
    setActiveTab,
    handleSectionToggle,
    handleMaterialSelect
  } = useCourseContent(sections || []);
  
  // Get zoom meetings for this course's batch
  const { meetings, loading: meetingsLoading } = useZoomMeetings(batchId || undefined);

  useEffect(() => {
    if (!loading && !sectionsLoading && sections.length === 0 && curriculumId) {
      toast.info('No content available for this course yet');
    }
  }, [loading, sectionsLoading, sections, curriculumId]);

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
        <CourseContentTabs 
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          activeMaterial={activeMaterial}
          course={course}
          meetings={meetings || []}
          meetingsLoading={meetingsLoading}
        />

        {/* Curriculum Sidebar */}
        <CourseContentSidebar 
          sections={sections || []}
          expandedSections={expandedSections}
          activeMaterialId={activeMaterialId}
          course={course}
          handleSectionToggle={handleSectionToggle}
          handleMaterialSelect={handleMaterialSelect}
        />
      </div>
    </div>
  );
};

export default CourseContent;
