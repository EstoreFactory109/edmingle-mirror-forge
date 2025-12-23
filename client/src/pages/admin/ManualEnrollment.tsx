import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { ArrowLeft, Search } from 'lucide-react';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { useAppSelector } from '@/store/hooks';
import { formatDescription } from '@/utils/formatUtils';

interface User {
  _id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
}

interface Course {
  _id: string;
  title: string;
  description?: string;
  is_published?: boolean;
}


const ManualEnrollment = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAppSelector(state => state.user.user);
  
  // States
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [status, setStatus] = useState('active');
  const [paymentStatus, setPaymentStatus] = useState('paid');
  const [expireDate, setExpireDate] = useState('');
  
  // Data
  const [users, setUsers] = useState<User[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]); // Store all users for client-side search
  const [allCourses, setAllCourses] = useState<Course[]>([]); // Store all courses for client-side search
  
  // Loading states
  const [usersLoading, setUsersLoading] = useState(false);
  const [coursesLoading, setCoursesLoading] = useState(false);

  // Search results
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  
  // Course search
  const [courseSearchQuery, setCourseSearchQuery] = useState('');
  const [courseSearchResults, setCourseSearchResults] = useState<Course[]>([]);
  const [showCourseSearchResults, setShowCourseSearchResults] = useState(false);

  // Fetch courses on mount
  useEffect(() => {
    fetchCourses();
    fetchAllUsers();
  }, []);

  // Fetch all users for client-side search
  const fetchAllUsers = async () => {
    if (!user?.accessToken) return;
    
    setUsersLoading(true);
    try {
      let allStudents: User[] = [];
      let nextToken: string | null = null;
      let hasMore = true;
      const maxIterations = 100; // Safety limit
      let iterations = 0;

      // Fetch all students in batches
      while (hasMore && iterations < maxIterations) {
        const url = nextToken 
          ? `${API_BASE_URL}${API_ENDPOINTS.student.getAll}?nextToken=${nextToken}`
          : `${API_BASE_URL}${API_ENDPOINTS.student.getAll}?reset=true`;
        
        const response = await fetch(url, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${user.accessToken}`,
            'Content-Type': 'application/json'
          },
          credentials: 'include'
        });

        if (!response.ok) {
          throw new Error('Failed to fetch users');
        }

        const data = await response.json();
        const students = data.data?.students || [];
        allStudents = [...allStudents, ...students];
        
        nextToken = data.data?.nextToken || null;
        hasMore = !!nextToken && students.length > 0;
        iterations++;
      }

      setAllUsers(allStudents);
    } catch (error) {
      console.error('Error fetching all users:', error);
      // Don't show error toast, just log it - search will still work with empty array
    } finally {
      setUsersLoading(false);
    }
  };

  const fetchCourses = async () => {
    if (!user?.accessToken) return;
    
    setCoursesLoading(true);
    try {
      let allCoursesData: Course[] = [];
      let nextToken: string | null = null;
      let hasMore = true;
      const maxIterations = 100; // Safety limit
      let iterations = 0;

      // Fetch all courses in batches
      while (hasMore && iterations < maxIterations) {
        const url = nextToken 
          ? `${API_BASE_URL}${API_ENDPOINTS.course.getAll}?nextToken=${nextToken}`
          : `${API_BASE_URL}${API_ENDPOINTS.course.getAll}`;
        
        const response = await fetch(url, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${user.accessToken}`,
            'Content-Type': 'application/json'
          },
          credentials: 'include'
        });

        if (!response.ok) {
          throw new Error('Failed to fetch courses');
        }

        const data = await response.json();
        const coursesData = data.data?.courses || [];
        allCoursesData = [...allCoursesData, ...coursesData];
        
        nextToken = data.data?.nextToken || null;
        hasMore = !!nextToken && coursesData.length > 0;
        iterations++;
      }

      setAllCourses(allCoursesData);
      setCourses(allCoursesData);
    } catch (error) {
      console.error('Error fetching courses:', error);
      toast.error('Failed to load courses');
    } finally {
      setCoursesLoading(false);
    }
  };


  // Intelligent search function with exact match prioritization
  const searchUsers = useCallback(() => {
    const query = searchQuery.trim().toLowerCase();
    
    if (!query) {
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }

    // Filter and score users
    const scoredUsers = allUsers.map(user => {
      const fullName = `${user.first_name} ${user.last_name}`.toLowerCase();
      const email = (user.email || '').toLowerCase();
      const phone = (user.phone || '').toLowerCase();
      
      let score = 0;
      let matchType: 'exact' | 'starts' | 'contains' | 'none' = 'none';
      
      // Exact match checks (highest priority)
      if (email === query || fullName === query || phone === query) {
        score = 1000;
        matchType = 'exact';
      }
      // Starts with checks (high priority)
      else if (email.startsWith(query) || fullName.startsWith(query) || phone.startsWith(query)) {
        score = 500;
        matchType = 'starts';
      }
      // Contains checks (medium priority)
      else if (email.includes(query) || fullName.includes(query) || phone.includes(query)) {
        score = 100;
        matchType = 'contains';
      }
      
      // Boost score for email matches (emails are more unique)
      if (email.includes(query)) {
        score += 50;
      }
      
      // Boost score for exact name matches
      if (fullName === query) {
        score += 100;
      }
      
      // Boost score for exact email matches
      if (email === query) {
        score += 200;
      }
      
      return { user, score, matchType };
    })
    .filter(item => item.score > 0) // Only include matches
    .sort((a, b) => {
      // First sort by score (descending)
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      // If scores are equal, prioritize exact matches
      if (a.matchType === 'exact' && b.matchType !== 'exact') return -1;
      if (b.matchType === 'exact' && a.matchType !== 'exact') return 1;
      // Then by match type priority
      const typePriority = { exact: 3, starts: 2, contains: 1, none: 0 };
      return typePriority[b.matchType] - typePriority[a.matchType];
    })
    .map(item => item.user);

    setSearchResults(scoredUsers);
    setShowSearchResults(scoredUsers.length > 0);
  }, [searchQuery, allUsers]);

  // Debounced search effect
  useEffect(() => {
    if (allUsers.length === 0) return;
    
    const timeoutId = setTimeout(() => {
      searchUsers();
    }, 300); // 300ms debounce

    return () => clearTimeout(timeoutId);
  }, [searchQuery, allUsers, searchUsers]);

  // Course search function
  const searchCourses = useCallback(() => {
    const query = courseSearchQuery.trim().toLowerCase();
    
    if (!query) {
      setCourseSearchResults([]);
      setShowCourseSearchResults(false);
      return;
    }

    // Filter courses by title
    const filteredCourses = allCourses.filter(course => {
      const title = (course.title || '').toLowerCase();
      return title.includes(query);
    });

    // Sort by relevance (exact matches first, then starts with, then contains)
    const scoredCourses = filteredCourses.map(course => {
      const title = (course.title || '').toLowerCase();
      let score = 0;
      
      if (title === query) {
        score = 1000;
      } else if (title.startsWith(query)) {
        score = 500;
      } else if (title.includes(query)) {
        score = 100;
      }
      
      return { course, score };
    })
    .sort((a, b) => b.score - a.score)
    .map(item => item.course);

    setCourseSearchResults(scoredCourses);
    setShowCourseSearchResults(scoredCourses.length > 0);
  }, [courseSearchQuery, allCourses]);

  // Debounced course search effect
  useEffect(() => {
    if (allCourses.length === 0) return;
    
    const timeoutId = setTimeout(() => {
      searchCourses();
    }, 300); // 300ms debounce

    return () => clearTimeout(timeoutId);
  }, [courseSearchQuery, allCourses, searchCourses]);

  const handleUserSelect = (user: User) => {
    setSelectedUser(user);
    setSearchQuery(`${user.first_name} ${user.last_name} (${user.email})`);
    setShowSearchResults(false);
  };

  const handleCourseSelect = (course: Course) => {
    setSelectedCourse(course);
    setCourseSearchQuery(course.title);
    setShowCourseSearchResults(false);
  };

  const handleCreateEnrollment = async () => {
    if (!selectedUser || !selectedCourse) {
      toast.error('Please select a user and course');
      return;
    }

    if (!user?.accessToken) {
      toast.error('Authentication required');
      return;
    }

    setLoading(true);
    try {
      // First, create the enrollment
      const enrollmentData: any = {
        studentId: selectedUser._id,
        courseId: selectedCourse._id,
        status: status,
        payment_status: paymentStatus
      };

      // Add expire_date if provided
      if (expireDate) {
        enrollmentData.expire_date = expireDate;
      }

      const enrollmentResponse = await fetch(`${API_BASE_URL}${API_ENDPOINTS.enrollment.admin.create}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${user.accessToken}`,
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify(enrollmentData)
      });

      if (!enrollmentResponse.ok) {
        const errorData = await enrollmentResponse.json();
        throw new Error(errorData.message || 'Failed to create enrollment');
      }

      // Second, update the user's courses array and status
      const updateUserResponse = await fetch(`${API_BASE_URL}/admin/users/${selectedUser._id}/add-course`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${user.accessToken}`,
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({
          courseId: selectedCourse._id,
          status: 'Enrolled'
        })
      });

      if (!updateUserResponse.ok) {
        console.warn('Failed to update user courses array, but enrollment was created');
      }

      // Invalidate all enrollments queries to refresh the list
      // This will match all queries that start with 'enrollments' or 'enrollmentStats'
      queryClient.invalidateQueries({ queryKey: ['enrollments'], exact: false });
      queryClient.invalidateQueries({ queryKey: ['enrollmentStats'], exact: false });

      toast.success('Enrollment created successfully!');
      navigate('/admin/reports/enrollments');
    } catch (error) {
      console.error('Error creating enrollment:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to create enrollment');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-8">
      <div className="mb-6">
        <Button
          variant="ghost"
          onClick={() => navigate(-1)}
          className="mb-4"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <h1 className="text-3xl font-bold text-gray-900">Create Manual Enrollment</h1>
        <p className="text-gray-500 mt-1">
          Manually enroll a student in a course with optional batch and pricing plan.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Enrollment Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* User Search */}
          <div className="space-y-2">
            <Label htmlFor="user-search">Search Student *</Label>
            <div className="relative">
              <div className="flex gap-2">
                <Input
                  id="user-search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (e.target.value.trim()) {
                      setShowSearchResults(true);
                    } else {
                      setShowSearchResults(false);
                      setSearchResults([]);
                    }
                  }}
                  onFocus={() => {
                    if (searchQuery.trim() && searchResults.length > 0) {
                      setShowSearchResults(true);
                    }
                  }}
                  onBlur={() => {
                    // Delay hiding to allow click on results
                    setTimeout(() => setShowSearchResults(false), 200);
                  }}
                  placeholder="Search by name, email, or phone"
                  className="flex-1"
                />
                {usersLoading && allUsers.length === 0 && (
                  <Button variant="secondary" disabled>
                    <Search className="h-4 w-4 mr-2 animate-spin" />
                    Loading...
                  </Button>
                )}
              </div>
              
              {/* Search Results Dropdown */}
              {showSearchResults && (
                <div className="absolute z-10 w-full mt-2 bg-white border rounded-md shadow-lg max-h-60 overflow-auto">
                  {searchResults.length > 0 ? (
                    <>
                      {searchResults.map((user, index) => {
                        const query = searchQuery.trim().toLowerCase();
                        const fullName = `${user.first_name} ${user.last_name}`;
                        const email = user.email || '';
                        const phone = user.phone || '';
                        
                        // Highlight exact matches
                        const isExactMatch = 
                          email.toLowerCase() === query || 
                          fullName.toLowerCase() === query ||
                          phone.toLowerCase() === query;
                        
                        return (
                          <div
                            key={user._id}
                            className={`p-3 hover:bg-gray-100 cursor-pointer border-b ${
                              isExactMatch ? 'bg-blue-50 border-blue-200' : ''
                            } ${index === 0 && isExactMatch ? 'ring-2 ring-blue-500' : ''}`}
                            onClick={() => handleUserSelect(user)}
                          >
                            <div className="font-medium flex items-center gap-2">
                              {fullName}
                              {isExactMatch && (
                                <span className="text-xs bg-blue-500 text-white px-2 py-0.5 rounded">Exact Match</span>
                              )}
                            </div>
                            <div className="text-sm text-gray-600">{email}</div>
                            {phone && <div className="text-sm text-gray-500">{phone}</div>}
                          </div>
                        );
                      })}
                    </>
                  ) : searchQuery.trim() ? (
                    <div className="p-4 text-center text-gray-500 text-sm">
                      No users found matching "{searchQuery}"
                    </div>
                  ) : null}
                </div>
              )}
            </div>
            {selectedUser && (
              <div className="mt-2 p-3 bg-blue-50 rounded-md">
                <div className="text-sm">
                  <strong>Selected:</strong> {selectedUser.first_name} {selectedUser.last_name}
                </div>
                <div className="text-xs text-gray-600">{selectedUser.email}</div>
                <div className="text-xs text-gray-500">Status: {selectedUser.status}</div>
              </div>
            )}
          </div>

          {/* Course Selection */}
          <div className="space-y-2">
            <Label htmlFor="course-search">Search Course *</Label>
            <div className="relative">
              <div className="flex gap-2">
                <Input
                  id="course-search"
                  value={courseSearchQuery}
                  onChange={(e) => {
                    setCourseSearchQuery(e.target.value);
                    if (e.target.value.trim()) {
                      setShowCourseSearchResults(true);
                    } else {
                      setShowCourseSearchResults(false);
                      setCourseSearchResults([]);
                    }
                  }}
                  onFocus={() => {
                    if (courseSearchQuery.trim() && courseSearchResults.length > 0) {
                      setShowCourseSearchResults(true);
                    }
                  }}
                  onBlur={() => {
                    // Delay hiding to allow click on results
                    setTimeout(() => setShowCourseSearchResults(false), 200);
                  }}
                  placeholder="Search by course name"
                  className="flex-1"
                />
                {coursesLoading && allCourses.length === 0 && (
                  <Button variant="secondary" disabled>
                    <Search className="h-4 w-4 mr-2 animate-spin" />
                    Loading...
                  </Button>
                )}
              </div>
              
              {/* Course Search Results Dropdown */}
              {showCourseSearchResults && (
                <div className="absolute z-10 w-full mt-2 bg-white border rounded-md shadow-lg max-h-60 overflow-auto">
                  {courseSearchResults.length > 0 ? (
                    <>
                      {courseSearchResults.map((course) => {
                        const query = courseSearchQuery.trim().toLowerCase();
                        const title = course.title || '';
                        const isExactMatch = title.toLowerCase() === query;
                        
                        return (
                          <div
                            key={course._id}
                            className={`p-3 hover:bg-gray-100 cursor-pointer border-b ${
                              isExactMatch ? 'bg-blue-50 border-blue-200' : ''
                            }`}
                            onClick={() => handleCourseSelect(course)}
                          >
                            <div className="font-medium flex items-center gap-2">
                              {title}
                              {isExactMatch && (
                                <span className="text-xs bg-blue-500 text-white px-2 py-0.5 rounded">Exact Match</span>
                              )}
                            </div>
                            {course.description && (
                              <div className="text-sm text-gray-600 mt-1 line-clamp-2 whitespace-pre-line">
                                {formatDescription(course.description)}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </>
                  ) : courseSearchQuery.trim() ? (
                    <div className="p-4 text-center text-gray-500 text-sm">
                      No courses found matching "{courseSearchQuery}"
                    </div>
                  ) : null}
                </div>
              )}
            </div>
            {selectedCourse && (
              <div className="mt-2 p-3 bg-blue-50 rounded-md">
                <div className="text-sm">
                  <strong>Selected:</strong> {selectedCourse.title}
                </div>
                {selectedCourse.description && (
                  <div className="text-xs text-gray-600 mt-1 whitespace-pre-line">
                    {formatDescription(selectedCourse.description)}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Status Selection */}
          <div className="space-y-2">
            <Label htmlFor="status">Status *</Label>
            <Select
              value={status}
              onValueChange={setStatus}
            >
              <SelectTrigger id="status">
                <SelectValue placeholder="Select status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
                <SelectItem value="suspended">Suspended</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Payment Status Selection */}
          <div className="space-y-2">
            <Label htmlFor="payment-status">Payment Status *</Label>
            <Select
              value={paymentStatus}
              onValueChange={setPaymentStatus}
            >
              <SelectTrigger id="payment-status">
                <SelectValue placeholder="Select payment status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="refunded">Refunded</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Expire Date */}
          <div className="space-y-2">
            <Label htmlFor="expire-date">Expire Date (Optional)</Label>
            <Input
              id="expire-date"
              type="date"
              value={expireDate}
              onChange={(e) => setExpireDate(e.target.value)}
              min={new Date().toISOString().split('T')[0]}
            />
          </div>

          {/* Submit Button */}
          <div className="flex justify-end space-x-4 pt-4">
            <Button
              variant="outline"
              onClick={() => navigate('/admin/reports/enrollments')}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreateEnrollment}
              disabled={!selectedUser || !selectedCourse || loading}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {loading ? 'Creating...' : 'Create Enrollment'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default ManualEnrollment;
