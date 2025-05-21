
import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';

export const useCourseEnrollment = (courseId: string | undefined, userId: string | undefined) => {
  const [course, setCourse] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [enrollmentVerified, setEnrollmentVerified] = useState(false);
  const [curriculumId, setCurriculumId] = useState<string | null>(null);
  const [batchId, setBatchId] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (courseId && userId) {
      verifyEnrollmentAndFetchCourse();
    }
  }, [courseId, userId]);

  const verifyEnrollmentAndFetchCourse = async () => {
    try {
      setLoading(true);
      
      if (!userId || !courseId) {
        toast.error('Authentication required');
        navigate('/auth/login');
        return;
      }
      
      console.log('Checking enrollment for course:', courseId);
      console.log('User ID:', userId);
      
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
        .eq('student_id', userId)
        .eq('batches.courses.id', courseId)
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
      
      // Fetch curriculum data for the course
      const { data: curriculumData, error: curriculumError } = await supabase
        .from('curriculum')
        .select('id, name')
        .eq('course_id', courseId)
        .maybeSingle();
        
      if (curriculumError) {
        console.error('Error fetching curriculum:', curriculumError);
        toast.error('Failed to load course curriculum');
        setLoading(false);
        return;
      }
      
      if (!curriculumData) {
        console.error('No curriculum found for course:', courseId);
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

  return {
    course,
    loading,
    enrollmentVerified,
    curriculumId,
    batchId
  };
};
