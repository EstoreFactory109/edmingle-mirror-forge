/**
 * Utility functions for filtering courses based on user role and publication status
 * This provides an additional layer of security on the frontend
 */

export interface Course {
  _id: string;
  title: string;
  description: string;
  image_url?: string;
  is_published: boolean;
  hidden?: boolean;
  duration_hours?: number;
  category?: string | {
    _id: string;
    name: string;
  };
  price?: Array<{
    _id?: string;
    duration: number;
    amount: number;
  }>;
  who_is_suitable_for?: string;
  program_structure?: string;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Filters courses based on user role and publication status
 * @param courses - Array of courses to filter
 * @param userRole - User's role (admin, trainer, student, etc.)
 * @returns Filtered array of courses
 */
export const filterCoursesByRole = (courses: Course[], userRole?: string): Course[] => {
  // If user is admin, show all courses (including drafts and hidden)
  if (userRole === 'admin') {
    return courses;
  }
  
  // For non-admin users, only show published courses that are not hidden
  return courses.filter(course => course.is_published === true && !course.hidden);
};

/**
 * Filters courses for public display (non-authenticated users)
 * @param courses - Array of courses to filter
 * @returns Filtered array of published, non-hidden courses only
 */
export const filterCoursesForPublic = (courses: Course[]): Course[] => {
  return courses.filter(course => course.is_published === true && !course.hidden);
};

/**
 * Checks if a course should be visible to a user
 * @param course - Course to check
 * @param userRole - User's role
 * @returns True if course should be visible
 */
export const isCourseVisible = (course: Course, userRole?: string): boolean => {
  // Admin can see all courses
  if (userRole === 'admin') {
    return true;
  }
  
  // Non-admin users can only see published, non-hidden courses
  return course.is_published === true && !course.hidden;
};
