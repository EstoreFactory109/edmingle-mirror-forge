import React, { useState, useEffect, useRef } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/hooks/use-toast';
import { API_BASE_URL } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';

const TrainerSettings = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('profile');
  const [isEditing, setIsEditing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  
  // Refs for uncontrolled inputs
  const currentPasswordRef = useRef<HTMLInputElement>(null);
  const newPasswordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);
  
  // Trainer profile state
  const [trainerProfile, setTrainerProfile] = useState<any>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  

  // Fetch trainer profile
  const fetchTrainerProfile = async () => {
    setProfileLoading(true);
    setProfileError(null);
    
    try {
      // Get token from localStorage
      const storedUser = localStorage.getItem('user');
      let token = null;
      
      if (storedUser) {
        try {
          const userData = JSON.parse(storedUser);
          token = userData.accessToken;
        } catch (error) {
          console.error('Error parsing stored user data:', error);
        }
      }

      const response = await fetch(`${API_BASE_URL}/trainer/profile`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      const responseText = await response.text();
      
      if (!responseText) {
        throw new Error('Empty response from server');
      }

      const data = JSON.parse(responseText);

      if (data.status === 200 && data.data) {
        setTrainerProfile(data.data);
      } else {
        throw new Error(data.message || 'Failed to fetch trainer profile');
      }
    } catch (error) {
      console.error('Error fetching trainer profile:', error);
      setProfileError(error instanceof Error ? error.message : 'Failed to fetch trainer profile');
    } finally {
      setProfileLoading(false);
    }
  };

  // Update trainer profile
  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    const formData = new FormData(e.currentTarget);
    const first_name = formData.get('firstName') as string;
    const last_name = formData.get('lastName') as string;
    const phone = formData.get('phone') as string;

    try {
      // Get token from localStorage
      const storedUser = localStorage.getItem('user');
      let token = null;
      
      if (storedUser) {
        try {
          const userData = JSON.parse(storedUser);
          token = userData.accessToken;
        } catch (error) {
          console.error('Error parsing stored user data:', error);
        }
      }

      const response = await fetch(`${API_BASE_URL}/trainer/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
        body: JSON.stringify({
          first_name,
          last_name,
          phone
        })
      });

      const responseText = await response.text();
      
      if (!responseText) {
        throw new Error('Empty response from server');
      }

      const data = JSON.parse(responseText);

      if (data.status === 200) {
        toast({
          title: "Success",
          description: data.message || "Profile updated successfully!",
        });
        setIsEditing(false);
        // Refresh profile data
        await fetchTrainerProfile();
      } else {
        throw new Error(data.message || 'Failed to update profile');
      }
    } catch (error) {
      console.error('Error updating profile:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update profile. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Fetch profile when component mounts
  useEffect(() => {
    if (activeTab === 'profile') {
      fetchTrainerProfile();
    }
  }, [activeTab]);

  // Test server connection function
  const testServerConnection = async () => {
    try {
      console.log('Testing server connection...');
      const response = await fetch('/api/trainer/test', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        credentials: 'include',
      });

      const responseText = await response.text();
      console.log('Server test response:', responseText);

      if (response.ok) {
        toast({
          title: "Server Test",
          description: "Server connection successful!",
        });
      } else {
        toast({
          title: "Server Test",
          description: `Server responded with status: ${response.status}`,
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Server test error:', error);
      toast({
        title: "Server Test",
        description: "Failed to connect to server",
        variant: "destructive",
      });
    }
  };

  // Password verification function
  const handleVerifyPassword = async () => {
    const currentPasswordValue = currentPasswordRef.current?.value || '';
    if (!currentPasswordValue) {
      toast({
        title: "Error",
        description: "Please enter your current password",
        variant: "destructive",
      });
      return;
    }

    setIsVerifying(true);
    try {
      console.log('Verifying password...');

      // Get token from localStorage
      const storedUser = localStorage.getItem('user');
      let token = null;

      if (storedUser) {
        try {
          const userData = JSON.parse(storedUser);
          token = userData.accessToken;
        } catch (error) {
          console.error('Error parsing stored user data:', error);
        }
      }

      const response = await fetch('/api/trainer/verify-current-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
        body: JSON.stringify({
          currentPassword: currentPasswordValue
        })
      });

      const responseText = await response.text();
      console.log('Password verification response:', responseText);

      if (!responseText) {
        throw new Error('Empty response from server');
      }

      const data = JSON.parse(responseText);

      if (data.status === 200) {
        toast({
          title: "Success",
          description: data.message || "Password verified successfully!",
        });
        setIsVerified(true);
      } else {
        toast({
          title: "Error",
          description: data.message || "Password verification failed",
          variant: "destructive",
        });
        setIsVerified(false);
      }
    } catch (error) {
      console.error('Password verification error:', error);
      let errorMessage = "An error occurred while verifying your password";

      if (error instanceof Error) {
        if (error.message.includes('HTTP 404')) {
          errorMessage = "Server endpoint not found. Please check if the server is running.";
        } else if (error.message.includes('HTTP 500')) {
          errorMessage = "Server error occurred. Please try again later.";
        } else if (error.message.includes('Empty response')) {
          errorMessage = "Server returned empty response. Please check server logs.";
        } else {
          errorMessage = error.message;
        }
      }

      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
      setIsVerified(false);
    } finally {
      setIsVerifying(false);
    }
  };

  // Password change function
  const handleChangePassword = async () => {
    const newPasswordValue = newPasswordRef.current?.value || '';
    const confirmPasswordValue = confirmPasswordRef.current?.value || '';
    
    console.log('=== RESET PASSWORD DEBUG ===');
    console.log('New Password Value:', newPasswordValue);
    console.log('Confirm Password Value:', confirmPasswordValue);
    console.log('Is Verified:', isVerified);
    console.log('Is Changing Password:', isChangingPassword);
    
    if (!newPasswordValue || !confirmPasswordValue) {
      toast({
        title: "Error",
        description: "Please fill in both password fields",
        variant: "destructive",
      });
      return;
    }

    if (newPasswordValue !== confirmPasswordValue) {
      toast({
        title: "Error",
        description: "New passwords do not match",
        variant: "destructive",
      });
      return;
    }

    if (newPasswordValue.length < 8) {
      toast({
        title: "Error",
        description: "Password must be at least 8 characters long",
        variant: "destructive",
      });
      return;
    }

    setIsChangingPassword(true);
    try {
      console.log('Changing password...');

      // Get token from localStorage
      const storedUser = localStorage.getItem('user');
      let token = null;

      if (storedUser) {
        try {
          const userData = JSON.parse(storedUser);
          token = userData.accessToken;
        } catch (error) {
          console.error('Error parsing stored user data:', error);
        }
      }

      console.log('Making API call to change password...');
      console.log('Token available:', !!token);
      console.log('Request body:', { newPassword: newPasswordValue });

      const response = await fetch('/api/trainer/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
        body: JSON.stringify({
          newPassword: newPasswordValue
        })
      });

      console.log('Response status:', response.status);
      console.log('Response headers:', response.headers);
      
      const responseText = await response.text();
      console.log('Password change response:', responseText);

      if (!responseText) {
        throw new Error('Empty response from server');
      }

      const data = JSON.parse(responseText);

      if (data.status === 200) {
        toast({
          title: "Success",
          description: data.message || "Password changed successfully!",
        });

        // Reset form
        if (currentPasswordRef.current) currentPasswordRef.current.value = '';
        if (newPasswordRef.current) newPasswordRef.current.value = '';
        if (confirmPasswordRef.current) confirmPasswordRef.current.value = '';
        setIsVerified(false);
      } else {
        toast({
          title: "Error",
          description: data.message || "Failed to change password",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Password change error:', error);
      let errorMessage = "An error occurred while changing your password";

      if (error instanceof Error) {
        if (error.message.includes('HTTP 404')) {
          errorMessage = "Server endpoint not found. Please check if the server is running.";
        } else if (error.message.includes('HTTP 500')) {
          errorMessage = "Server error occurred. Please try again later.";
        } else if (error.message.includes('Empty response')) {
          errorMessage = "Server returned empty response. Please check server logs.";
        } else {
          errorMessage = error.message;
        }
      }

      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setIsChangingPassword(false);
    }
  };


  // Profile tab content
  const ProfileTab = () => {
    if (profileLoading) {
      return (
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-pregnancy101-primary mx-auto mb-4"></div>
            <p className="text-gray-600">Loading trainer profile...</p>
          </div>
        </div>
      );
    }

    if (profileError) {
      return (
        <div className="text-center py-12">
          <p className="text-red-600 mb-4">Error loading profile: {profileError}</p>
          <Button onClick={fetchTrainerProfile}>Retry</Button>
        </div>
      );
    }

    if (!trainerProfile) {
      return (
        <div className="text-center py-12">
          <p className="text-gray-600">No profile data available</p>
        </div>
      );
    }

  return (
      <div className="max-w-4xl">
        <form onSubmit={handleSave} className="space-y-8">
          {/* Profile Header */}
          <div className="flex items-center space-x-6 p-6 bg-gray-50 rounded-lg">
            <Avatar className="h-24 w-24">
              <AvatarImage src={trainerProfile.avatar || ''} alt={`${trainerProfile.first_name} ${trainerProfile.last_name}`} />
              <AvatarFallback className="text-xl">
                {trainerProfile.first_name?.charAt(0)?.toUpperCase()}{trainerProfile.last_name?.charAt(0)?.toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <h2 className="text-2xl font-bold text-gray-900">
                {trainerProfile.first_name} {trainerProfile.last_name}
              </h2>
              <p className="text-gray-600">{trainerProfile.email}</p>
              <div className="flex items-center gap-2 mt-2">
                <Badge variant="outline" className="text-pregnancy101-primary border-pregnancy101-primary">
                  {trainerProfile.role?.charAt(0).toUpperCase() + trainerProfile.role?.slice(1)}
                </Badge>
              </div>
              <Button type="button" variant="outline" size="sm" className="mt-3">
                Change Photo
              </Button>
      </div>
      </div>

          {/* Personal Information */}
        <Card>
          <CardHeader>
              <CardTitle>Personal Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
                  <label className="block text-sm font-medium mb-2">First Name *</label>
                  <Input 
                    name="firstName" 
                    defaultValue={trainerProfile.first_name || ''} 
                    disabled={!isEditing}
                    className={!isEditing ? "bg-gray-50" : ""}
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Last Name *</label>
                  <Input 
                    name="lastName" 
                    defaultValue={trainerProfile.last_name || ''} 
                    disabled={!isEditing}
                    className={!isEditing ? "bg-gray-50" : ""}
                    required
                  />
              </div>
            </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
                  <label className="block text-sm font-medium mb-2">Email</label>
                  <Input 
                    name="email" 
                    type="email" 
                    defaultValue={trainerProfile.email || ''} 
                    disabled={true}
                    className="bg-gray-50"
                  />
                  <p className="text-xs text-gray-500 mt-1">Email cannot be changed</p>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Phone *</label>
                  <Input 
                    name="phone" 
                    type="tel" 
                    defaultValue={trainerProfile.phone || ''} 
                    disabled={!isEditing}
                    className={!isEditing ? "bg-gray-50" : ""}
                    required
                  />
                </div>
              </div>
          </CardContent>
        </Card>

          {/* Account Information */}
        <Card>
          <CardHeader>
              <CardTitle>Account Information</CardTitle>
          </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium mb-2">Role</label>
                  <Input 
                    value={trainerProfile.role || ''} 
                    disabled={true}
                    className="bg-gray-50"
                />
              </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Member Since</label>
                  <Input 
                    value={trainerProfile.createdAt ? new Date(trainerProfile.createdAt).toLocaleDateString() : 'N/A'} 
                    disabled={true}
                    className="bg-gray-50"
                />
              </div>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium mb-2">Last Updated</label>
                  <Input 
                    value={trainerProfile.updatedAt ? new Date(trainerProfile.updatedAt).toLocaleDateString() : 'N/A'} 
                    disabled={true}
                    className="bg-gray-50"
                />
              </div>
            </div>
          </CardContent>
        </Card>

          {/* Courses Information */}
          {trainerProfile.courses && trainerProfile.courses.length > 0 && (
        <Card>
          <CardHeader>
                <CardTitle>Assigned Courses ({trainerProfile.courses.length})</CardTitle>
          </CardHeader>
          <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {trainerProfile.courses.map((course: any, index: number) => (
                    <div key={course._id || index} className="p-4 border rounded-lg">
                      <h4 className="font-medium text-lg">{course.title}</h4>
                      {course.category && (
                        <p className="text-sm text-gray-600">{course.category.name}</p>
                      )}
                      <div className="flex items-center gap-2 mt-2">
                        <Badge variant="outline" className="text-xs">
                          {course.duration_hours || 0} hours
                        </Badge>
                        <Badge variant={course.is_published ? "default" : "secondary"} className="text-xs">
                          {course.is_published ? 'Published' : 'Draft'}
                        </Badge>
              </div>
              </div>
                  ))}
              </div>
          </CardContent>
        </Card>
      )}

          {/* Action Buttons */}
          <div className="flex gap-4 pt-6">
            {isEditing ? (
              <>
                <Button type="submit" disabled={isSubmitting} className="bg-pregnancy101-primary hover:bg-pregnancy101-primary/90">
                  {isSubmitting ? 'Saving...' : 'Save Changes'}
                </Button>
                <Button type="button" variant="outline" onClick={() => setIsEditing(false)}>
                  Cancel
                </Button>
              </>
            ) : (
              <Button type="button" onClick={() => setIsEditing(true)} className="bg-pregnancy101-primary hover:bg-pregnancy101-primary/90">
                Edit Profile
              </Button>
            )}
            <Button type="button" variant="outline" onClick={fetchTrainerProfile}>
              Refresh
            </Button>
          </div>
        </form>
              </div>
    );
  };

  // Password tab content
  const PasswordTab = () => {
    return (
      <div className="max-w-lg">
        <div className="mb-6">
          <label className="block text-sm font-medium mb-2">Current Password</label>
          <div className="flex gap-2">
            <input
              ref={currentPasswordRef}
              type="password"
              placeholder="Enter Current Password"
              className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              autoComplete="current-password"
            />
            <Button
              type="button"
              onClick={handleVerifyPassword}
              disabled={isVerifying}
              className="px-4"
            >
              {isVerifying ? 'Verifying...' : 'Verify'}
            </Button>
          </div>
          {isVerified && (
            <p className="text-green-600 text-sm mt-1 flex items-center">
              ✓ Password verified successfully
            </p>
          )}
        </div>

        <div className="mb-6">
          <label className="block text-sm font-medium mb-2">
            New Password
            {isVerified && (
              <span className="ml-2 text-green-600 text-xs">✓ Ready to change</span>
            )}
          </label>
          <input
            ref={newPasswordRef}
            type="password"
            placeholder={isVerified ? "Type New Password" : "Verify current password first"}
            disabled={!isVerified}
            className={`w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent ${!isVerified ? "bg-gray-50" : ""}`}
            autoComplete="new-password"
          />
          {!isVerified && (
            <p className="text-xs text-gray-500 mt-1">Please verify your current password first</p>
          )}
        </div>

        <div className="mb-6">
          <label className="block text-sm font-medium mb-2">
            Re-type New Password
            {isVerified && (
              <span className="ml-2 text-green-600 text-xs">✓ Ready to change</span>
            )}
          </label>
          <input
            ref={confirmPasswordRef}
            type="password"
            placeholder={isVerified ? "Confirm New Password" : "Verify current password first"}
            disabled={!isVerified}
            className={`w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent ${!isVerified ? "bg-gray-50" : ""}`}
            autoComplete="new-password"
          />
          {!isVerified && (
            <p className="text-xs text-gray-500 mt-1">Please verify your current password first</p>
          )}
        </div>

        <div className="flex gap-2">
          <Button
            className="bg-red-500 hover:bg-red-600"
            onClick={handleChangePassword}
            disabled={!isVerified || isChangingPassword}
          >
            {isChangingPassword ? 'Changing...' : 'RESET PASSWORD'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={testServerConnection}
            className="px-4"
          >
            Test Server
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              try {
                const response = await fetch('/api/trainer/test');
                const data = await response.json();
                console.log('Trainer test response:', data);
                toast({
                  title: "Trainer Routes Test",
                  description: data.message || "Trainer routes are working",
                });
              } catch (error) {
                console.error('Trainer test error:', error);
                toast({
                  title: "Error",
                  description: "Failed to test trainer routes",
                  variant: "destructive",
                });
              }
            }}
            className="px-4"
          >
            Test Trainer Routes
          </Button>
        </div>
      </div>
    );
  };


  return (
    <div className="container p-6 max-w-6xl">
      <h1 className="text-2xl font-bold mb-6">Settings</h1>

      <Tabs defaultValue="profile" value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-6 border-b w-full justify-start rounded-none p-0 h-auto">
          <TabsTrigger 
            value="profile" 
            className={`px-4 py-2 border-b-2 data-[state=active]:border-pregnancy101-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none`}
          >
            Profile
          </TabsTrigger>
          <TabsTrigger 
            value="password" 
            className={`px-4 py-2 border-b-2 data-[state=active]:border-pregnancy101-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none`}
          >
            Password
          </TabsTrigger>
        </TabsList>
        
        <TabsContent value="profile">
          <ProfileTab />
        </TabsContent>
        
        <TabsContent value="password">
          <PasswordTab />
        </TabsContent>
        
      </Tabs>
    </div>
  );
};

export default TrainerSettings;
