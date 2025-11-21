import React, { useEffect, useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchCoursesPage, fetchAllCourses, clearCourses } from '@/store/slices/coursesSlice';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { ChevronDown, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CourseSelectProps {
  value?: string;
  onValueChange: (courseId: string, courseName: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

export const CourseSelect: React.FC<CourseSelectProps> = ({
  value,
  onValueChange,
  placeholder = "Select a course...",
  disabled = false,
}) => {
  const dispatch = useAppDispatch();
  const { courses, loading, hasMore, currentPage } = useAppSelector((state) => state.courses);
  const user = useAppSelector((state) => state.user.user);
  const isAdmin = user?.role === 'admin';
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCourse, setSelectedCourse] = useState<{ id: string; name: string } | null>(null);

  // Filter courses based on search query and remove duplicates
  const filteredCourses = React.useMemo(() => {
    return courses
      .filter((course, index, self) => 
        // Remove duplicates by _id
        index === self.findIndex(c => c._id === course._id)
      )
      .filter(course => {
        if (!searchQuery.trim()) return true;
        const query = searchQuery.toLowerCase().trim();
        return course.title.toLowerCase().includes(query) ||
               (course.description && course.description.toLowerCase().includes(query));
      });
  }, [courses, searchQuery]);

  // Load all courses when dropdown opens (for admins) or on mount
  useEffect(() => {
    if (open && isAdmin && courses.length > 0 && courses.length < 20) {
      // If dropdown is opened and we have few courses, ensure we have all courses
      dispatch(fetchAllCourses());
    }
  }, [open, isAdmin, dispatch, courses.length]);

  // Load initial courses - use fetchAllCourses to get all courses for admins
  useEffect(() => {
    if (courses.length === 0) {
      dispatch(fetchAllCourses());
    }
  }, [dispatch, courses.length]);

  // Cleanup courses when component unmounts
  useEffect(() => {
    return () => {
      // Don't clear courses on unmount as they might be needed by other components
      // dispatch(clearCourses());
    };
  }, []);

  // Set selected course when value changes
  useEffect(() => {
    if (value && courses.length > 0) {
      const course = courses.find(c => c._id === value);
      if (course) {
        setSelectedCourse({ id: course._id, name: course.title });
      }
    }
  }, [value, courses]);

  const handleLoadMore = () => {
    if (hasMore && !loading) {
      dispatch(fetchCoursesPage({ page: currentPage + 1, reset: false }));
    }
  };

  const handleCourseSelect = (courseId: string, courseName: string) => {
    setSelectedCourse({ id: courseId, name: courseName });
    onValueChange(courseId, courseName);
    setOpen(false);
  };

  const handleSearchChange = (query: string) => {
    setSearchQuery(query);
    // If searching and we're an admin, ensure we have all courses loaded
    if (query && isAdmin && !loading) {
      // For admins, make sure we have all courses when searching
      // This handles the case where courses might not be fully loaded yet
      if (courses.length < 20) {
        dispatch(fetchAllCourses());
      }
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between h-10 px-3 py-2 text-sm"
          disabled={disabled}
        >
          <span className="truncate">
            {selectedCourse ? selectedCourse.name : placeholder}
          </span>
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent 
        className="w-[var(--radix-popover-trigger-width)] p-0 max-h-[300px] overflow-hidden shadow-lg border border-gray-200 bg-white rounded-md" 
        align="start" 
        side="bottom" 
        sideOffset={4}
        style={{ zIndex: 9999 }}
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Search courses..."
            value={searchQuery}
            onValueChange={handleSearchChange}
          />
          <CommandList>
            <CommandEmpty>
              {loading ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Loading courses...
                </div>
              ) : (
                <div className="py-6 text-center text-sm text-muted-foreground">
                  No courses found.
                </div>
              )}
            </CommandEmpty>
            <CommandGroup>
              {filteredCourses.map((course) => (
                <CommandItem
                  key={course._id}
                  value={course._id}
                  onSelect={() => handleCourseSelect(course._id, course.title)}
                  className="flex items-center space-x-3 px-3 py-2 cursor-pointer hover:bg-gray-50 focus:bg-gray-50"
                >
                  <Checkbox
                    checked={selectedCourse?.id === course._id}
                    onChange={() => handleCourseSelect(course._id, course.title)}
                    className="flex-shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-gray-900 truncate">{course.title}</div>
                    {course.description && (
                      <div className="text-sm text-gray-500 truncate">
                        {course.description}
                      </div>
                    )}
                  </div>
                </CommandItem>
              ))}
              
              {/* Load More Button */}
              {hasMore && (
                <CommandItem
                  onSelect={handleLoadMore}
                  className="flex items-center justify-center py-3 border-t border-gray-100"
                >
                  {loading ? (
                    <div className="flex items-center text-sm text-gray-500">
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Loading more...
                    </div>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleLoadMore}
                      className="w-full text-sm text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                    >
                      View More ({courses.length} loaded)
                    </Button>
                  )}
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

