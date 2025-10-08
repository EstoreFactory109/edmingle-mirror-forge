import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { updateUserCourses } from '@/store/slices/userSlice';
import { toast } from 'sonner';
import { User, Mail, Phone } from 'lucide-react';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';

const TrainerProfile = () => {
  const { user } = useAuth();
  const reduxUser = useAppSelector(state => state.user.user);
  const dispatch = useAppDispatch();
  const [loading, setLoading] = useState(false);
  const [profileData, setProfileData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    role: '',
    verified: false,
    createdAt: '',
    courses: []
  });

  const fetchTrainerProfile = useCallback(async () => {
    try {
      setLoading(true);
      
      if (!reduxUser?.accessToken) {
        toast.error('Please log in to access your profile');
        return;
      }
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.trainer.profile}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${reduxUser.accessToken}`
        },
        credentials: 'include'
      });

      const data = await response.json();
      
      if (response.ok && data.status === 200) {
        const newProfileData = {
          first_name: data.first_name || '',
          last_name: data.last_name || '',
          email: data.email || '',
          phone: data.phone || '1234567890', // Fallback phone number
          role: data.role || '',
          verified: data.verified || false,
          createdAt: data.createdAt || '',
          courses: data.courses || []
        };
        
        console.log('=== FULL PROFILE DATA FROM API ===');
        console.log('Complete API Response:', data);
        console.log('Setting profile data from API:', newProfileData);
        console.log('Courses data:', data.courses);
        console.log('Number of courses:', data.courses ? data.courses.length : 0);
        if (data.courses && data.courses.length > 0) {
          console.log('First course details:', data.courses[0]);
        }
        
        // Store courses data in Redux
        if (data.courses && data.courses.length > 0) {
          console.log('Storing courses in Redux:', data.courses);
          dispatch(updateUserCourses(data.courses));
        }
        
        setProfileData(newProfileData);
        toast.success('Profile loaded successfully');
      } else {
        if (response.status === 401) {
          toast.error('Please log in again to access your profile');
        } else {
          toast.error(data.message || 'Failed to fetch profile');
        }
      }
    } catch (error) {
      console.error('Network error:', error);
      toast.error('Unable to connect to server. Please check your connection.');
    } finally {
      setLoading(false);
    }
  }, [reduxUser]);

  useEffect(() => {
    if (reduxUser) {
      // Always set Redux data first
      setProfileData({
        first_name: reduxUser.first_name || '',
        last_name: reduxUser.last_name || '',
        email: reduxUser.email || '',
        phone: reduxUser.phone || '1234567890', // Fallback phone number
        role: reduxUser.role || '',
        verified: true,
        createdAt: new Date().toISOString(),
        courses: []
      });
      
      // Then try to fetch fresh data from API if token is available
      if (reduxUser.accessToken) {
        fetchTrainerProfile();
      }
    }
  }, [reduxUser, fetchTrainerProfile]);


  // Ensure we have data from Redux if profileData is empty
  const displayData = profileData.email ? profileData : {
    first_name: reduxUser?.first_name || '',
    last_name: reduxUser?.last_name || '',
    email: reduxUser?.email || '',
    phone: reduxUser?.phone || '1234567890', // Fallback phone number
    role: reduxUser?.role || '',
    verified: true,
    createdAt: new Date().toISOString(),
    courses: []
  };

  // Console log the current display data
  console.log('=== CURRENT DISPLAY DATA ===');
  console.log('Profile Data State:', profileData);
  console.log('Display Data (what will be shown):', displayData);
  console.log('Courses in display data:', displayData.courses);
  console.log('Number of courses to display:', displayData.courses ? displayData.courses.length : 0);

  // Show loading spinner only when initially loading and no data
  if (loading && !displayData.email) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-pregnancy101-primary"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">My Profile</h1>
        <p className="text-gray-600 mt-2">Manage your personal information</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profile Information</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="first_name">
                  <User className="w-4 h-4 inline mr-2" />
                  First Name
                </Label>
                <Input
                  id="first_name"
                  name="first_name"
                  value={displayData.first_name}
                  disabled
                  className="bg-gray-50"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="last_name">
                  <User className="w-4 h-4 inline mr-2" />
                  Last Name
                </Label>
                <Input
                  id="last_name"
                  name="last_name"
                  value={displayData.last_name}
                  disabled
                  className="bg-gray-50"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">
                  <Mail className="w-4 h-4 inline mr-2" />
                  Email
                </Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  value={displayData.email}
                  disabled
                  className="bg-gray-50"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">
                  <Phone className="w-4 h-4 inline mr-2" />
                  Phone Number
                </Label>
                <Input
                  id="phone"
                  name="phone"
                  value={displayData.phone}
                  disabled
                  className="bg-gray-50"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label>Role</Label>
                <Input
                  value={displayData.role}
                  disabled
                  className="bg-gray-50 capitalize"
                />
              </div>

              <div className="space-y-2">
                <Label>Member Since</Label>
                <Input
                  value={displayData.createdAt ? new Date(displayData.createdAt).toLocaleDateString() : ''}
                  disabled
                  className="bg-gray-50"
                />
              </div>
            </div>

          </div>
        </CardContent>
      </Card>

      {/* Courses Section */}
      {(() => {
        console.log('=== COURSES RENDERING CHECK ===');
        console.log('displayData.courses exists:', !!displayData.courses);
        console.log('displayData.courses length:', displayData.courses ? displayData.courses.length : 0);
        console.log('Should render courses section:', displayData.courses && displayData.courses.length > 0);
        return null;
      })()}
      {displayData.courses && displayData.courses.length > 0 && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>My Courses</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {displayData.courses.map((course: any, index: number) => {
                console.log(`Rendering course ${index}:`, course);
                return (
                <div key={course._id || index} className="border rounded-lg p-4 bg-gray-50">
                  <h3 className="font-semibold text-lg mb-2">{course.title}</h3>
                  <p className="text-gray-600 text-sm mb-2">{course.description}</p>
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-blue-600 font-medium">₹{course.price}</span>
                    <span className="text-gray-500">{course.duration_hours}h</span>
                  </div>
                  {course.category && (
                    <div className="mt-2">
                      <span className="inline-block bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded">
                        {course.category.name}
                      </span>
                    </div>
                  )}
                </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default TrainerProfile;
