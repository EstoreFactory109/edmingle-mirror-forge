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
  hidden_from?: 'all' | 'students' | 'trainers';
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
 * Is a course hidden from a viewer with the given role?
 *
 * Only meaningful when the course is hidden. `hidden_from` targets the audience:
 *   'all'      -> hidden from students & trainers (only admin sees it)
 *   'students' -> hidden from students only (admins & trainers see it)
 *   'trainers' -> hidden from trainers only (admins & students see it)
 * A hidden course with no hidden_from behaves as 'all' (previous behaviour).
 * Admins always see everything; public/unknown viewers are the student audience.
 *
 * Mirrors server/src/utils/courseVisibility.ts — keep them in sync.
 */
export const isCourseHiddenForRole = (course: Course, userRole?: string): boolean => {
  if (!course.hidden) return false;
  if (userRole === 'admin') return false;
  const scope = course.hidden_from || 'all';
  if (scope === 'all') return true;
  if (scope === 'trainers') return userRole === 'trainer';
  // scope === 'students' -> hidden from students and the anonymous student audience
  return userRole !== 'trainer';
};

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

  // For non-admin users, only show published courses not hidden from this role
  return courses.filter(course => course.is_published === true && !isCourseHiddenForRole(course, userRole));
};

/**
 * Filters courses for public display (non-authenticated users)
 * @param courses - Array of courses to filter
 * @returns Filtered array of published courses visible to the student/public audience
 */
export const filterCoursesForPublic = (courses: Course[]): Course[] => {
  return courses.filter(course => course.is_published === true && !isCourseHiddenForRole(course, undefined));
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

  // Non-admin users can only see published courses not hidden from their role
  return course.is_published === true && !isCourseHiddenForRole(course, userRole);
};
