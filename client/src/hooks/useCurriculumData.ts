
import { useState, useEffect } from "react";

interface Curriculum {
  _id: string;
  id: string;
  name: string;
  sections_count: number;
  course_id: string;
  sections: any[];
}

export const useCurriculumData = (courseId: string | undefined, courseData: any) => {
  const [curriculum, setCurriculum] = useState<Curriculum[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    console.log("useCurriculumData - Full course data:", courseData);
    console.log("useCurriculumData - Course curriculums field:", courseData?.curriculums);
    console.log("useCurriculumData - Course data keys:", courseData ? Object.keys(courseData) : "No course data");
    
    if (courseData?.curriculums && Array.isArray(courseData.curriculums)) {
      console.log("Using curriculum data from course:", courseData.curriculums);
      const formattedCurriculum = courseData.curriculums.map((item: any) => {
        console.log("Processing curriculum item:", item);
        return {
          _id: item._id,
          id: item._id,
          name: item.name,
          sections_count: item.sections_count || 0,
          course_id: item.course_id,
          sections: item.sections || []
        };
      });
      console.log("Formatted curriculum data:", formattedCurriculum);
      setCurriculum(formattedCurriculum);
      setLoading(false);
    } else {
      console.log("No curriculum data found in course. Available fields:", courseData ? Object.keys(courseData) : "No course data");
      setCurriculum([]);
      setLoading(false);
    }
  }, [courseData]);

  return {
    curriculum,
    loading,
    refetchCurriculum: () => {
      // No need to refetch since data comes from course data
      console.log("Curriculum data is automatically updated when course data changes");
    }
  };
};
