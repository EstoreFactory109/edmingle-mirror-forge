import React, { useEffect, useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchCoursesPage, fetchAllCourses, clearCourses } from '@/store/slices/coursesSlice';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { ChevronDown, Loader2, Search } from 'lucide-react';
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
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCourse, setSelectedCourse] = useState<{ id: string; name: string } | null>(null);

  // Filter courses based on search query and remove duplicates
  const filteredCourses = courses
    .filter((course, index, self) => 
      // Remove duplicates by _id
      index === self.findIndex(c => c._id === course._id)
    )
    .filter(course =>
      course.title.toLowerCase().includes(searchQuery.toLowerCase())
    );

  // Load initial courses
  useEffect(() => {
    if (courses.length === 0) {
      dispatch(fetchCoursesPage({ page: 1, reset: true }));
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
    // If searching and no courses match, try to fetch all courses
    if (query && filteredCourses.length === 0 && courses.length < 50) {
      dispatch(fetchAllCourses());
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
        <Command>
          <div className="flex items-center border-b px-3 py-2">
            <Search className="mr-2 h-4 w-4 shrink-0 opacity-50 text-gray-400" />
            <Input
              placeholder="Search courses..."
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="flex h-8 w-full rounded-md bg-transparent py-2 text-sm outline-none placeholder:text-gray-400 disabled:cursor-not-allowed disabled:opacity-50 border-0 focus:ring-0"
            />
          </div>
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

