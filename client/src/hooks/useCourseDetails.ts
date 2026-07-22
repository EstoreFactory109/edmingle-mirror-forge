
import { useState, useEffect } from "react";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api-config";
import { useAppSelector } from "@/store/hooks";
import { toast } from "sonner";

interface Course {
  _id: string;
  id: string;
  title: string;
  description: string;
  image_url: string | null;
  is_published: boolean;
  duration_hours: number | null;
  types: 'live' | 'video' | 'webinar';
  trainers: Array<{
    _id: string;
    first_name: string;
    last_name: string;
  }>;
  created_at: string;
  updated_at: string;
  created_by: string;
  category: string;
}

export const useCourseDetails = (courseId: string | undefined) => {
  const [course, setCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);
  const user = useAppSelector(state => state.user.user);

  const fetchCourseData = async () => {
    if (!courseId) {
      setLoading(false);
      return;
    }
    
    if (!user?.accessToken) {
      console.log("No access token available for course details");
      setLoading(false);
      return;
    }
    
    setLoading(true);
    try {
      console.log("Fetching course details for ID:", courseId);
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.course.getById}/${courseId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.accessToken}`
        },
        credentials: 'include'
      });

      const responseData = await response.json();
      console.log("Course details response:", responseData);

      if (!response.ok) {
        toast.error(responseData.message || "Error loading course");
        console.error("Course details error:", responseData);
        return;
      }

      const courseData = responseData.data?.course;
      if (courseData) {
        // Ensure both _id and id fields are available
        const mappedCourseData = {
          ...courseData,
          id: courseData._id || courseData.id
        };
        setCourse(mappedCourseData);
      } else {
        toast.error("Course not found");
      }
    } catch (error) {
      console.error("Error fetching course:", error);
      toast.error("Error loading course data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.accessToken) {
      fetchCourseData();
    }
  }, [courseId, user?.accessToken]);

  return {
    course,
    loading,
    refetchCourse: fetchCourseData
  };
};
