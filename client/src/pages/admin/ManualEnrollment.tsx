import React, { useState, useEffect } from 'react';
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
  
  // Loading states
  const [usersLoading, setUsersLoading] = useState(false);
  const [coursesLoading, setCoursesLoading] = useState(false);

  // Search results
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);

  // Fetch courses on mount
  useEffect(() => {
    fetchCourses();
  }, []);

  const fetchCourses = async () => {
    if (!user?.accessToken) return;
    
    setCoursesLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.course.getAll}`, {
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
      setCourses(data.data?.courses || []);
    } catch (error) {
      console.error('Error fetching courses:', error);
      toast.error('Failed to load courses');
    } finally {
      setCoursesLoading(false);
    }
  };


  const searchUsers = async () => {
    if (!searchQuery.trim() || !user?.accessToken) return;
    
    setUsersLoading(true);
    try {
      // Search for users - this endpoint might need to be adjusted based on your API
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.student.getAll}?search=${searchQuery}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${user.accessToken}`,
          'Content-Type': 'application/json'
        },
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error('Failed to search users');
      }

      const data = await response.json();
      const students = data.data?.students || [];
      setSearchResults(students);
      setShowSearchResults(true);
    } catch (error) {
      console.error('Error searching users:', error);
      toast.error('Failed to search users');
    } finally {
      setUsersLoading(false);
    }
  };

  const handleUserSelect = (user: User) => {
    setSelectedUser(user);
    setSearchQuery(`${user.first_name} ${user.last_name} (${user.email})`);
    setShowSearchResults(false);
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
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && searchUsers()}
                  placeholder="Search by name, email, or phone"
                  className="flex-1"
                />
                <Button
                  onClick={searchUsers}
                  disabled={!searchQuery.trim() || usersLoading}
                  variant="secondary"
                >
                  <Search className="h-4 w-4 mr-2" />
                  Search
                </Button>
              </div>
              
              {/* Search Results Dropdown */}
              {showSearchResults && searchResults.length > 0 && (
                <div className="absolute z-10 w-full mt-2 bg-white border rounded-md shadow-lg max-h-60 overflow-auto">
                  {searchResults.map((user) => (
                    <div
                      key={user._id}
                      className="p-3 hover:bg-gray-100 cursor-pointer"
                      onClick={() => handleUserSelect(user)}
                    >
                      <div className="font-medium">{user.first_name} {user.last_name}</div>
                      <div className="text-sm text-gray-600">{user.email}</div>
                      {user.phone && <div className="text-sm text-gray-500">{user.phone}</div>}
                    </div>
                  ))}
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
            <Label htmlFor="course">Select Course *</Label>
            <Select
              value={selectedCourse?._id || undefined}
              onValueChange={(value) => {
                const course = courses.find(c => c._id === value);
                setSelectedCourse(course || null);
              }}
              disabled={coursesLoading}
            >
              <SelectTrigger id="course">
                <SelectValue placeholder="Select a course" />
              </SelectTrigger>
              <SelectContent>
                {courses.map(course => (
                  <SelectItem key={course._id} value={course._id}>
                    {course.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
