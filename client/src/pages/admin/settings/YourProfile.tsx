
import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

const YourProfile = () => {
  const { user } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [adminProfile, setAdminProfile] = useState<any>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Form state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');

  // Fetch admin profile
  const fetchAdminProfile = async () => {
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

      const response = await fetch('/api/admin/profile', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
      });

      const responseText = await response.text();
      console.log('Admin profile response:', responseText);

      if (!responseText) {
        throw new Error('Empty response from server');
      }

      const data = JSON.parse(responseText);

      if (data.status === 200) {
        setAdminProfile(data.data);
        setFirstName(data.data.first_name || '');
        setLastName(data.data.last_name || '');
        setPhone(data.data.phone || '');
      } else {
        throw new Error(data.message || 'Failed to fetch admin profile');
      }
    } catch (error) {
      console.error('Error fetching admin profile:', error);
      setProfileError(error instanceof Error ? error.message : 'Failed to fetch admin profile');
    } finally {
      setProfileLoading(false);
    }
  };

  // Handle save
  const handleSave = async () => {
    if (!firstName || !lastName || !phone) {
      toast({
        title: "Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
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

      const response = await fetch('/api/admin/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
        body: JSON.stringify({
          first_name: firstName,
          last_name: lastName,
          phone: phone,
        }),
      });

      const responseText = await response.text();
      console.log('Update admin profile response:', responseText);

      if (!responseText) {
        throw new Error('Empty response from server');
      }

      const data = JSON.parse(responseText);

      if (data.status === 200) {
        toast({
          title: "Success",
          description: "Profile updated successfully!",
        });
        setAdminProfile(data.data);
        setIsEditing(false);
      } else {
        throw new Error(data.message || 'Failed to update profile');
      }
    } catch (error) {
      console.error('Error updating admin profile:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : 'Failed to update profile',
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Fetch profile when component mounts
  useEffect(() => {
    fetchAdminProfile();
  }, []);

  if (profileLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="text-lg">Loading profile...</div>
      </div>
    );
  }

  if (profileError) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="text-lg text-red-600">Error: {profileError}</div>
      </div>
    );
  }

  return (
    <>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Your Profile</h1>
        <Button 
          onClick={isEditing ? handleSave : () => setIsEditing(true)}
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Saving...' : isEditing ? 'Save' : 'Edit'}
        </Button>
      </div>

      <Card>
        <CardContent className="p-6">
          <div className="grid md:grid-cols-6 gap-8">
            {/* Left column with avatar */}
            <div className="md:col-span-1 flex flex-col items-center">
              <Avatar className="h-32 w-32 mb-4">
                <AvatarFallback className="text-4xl">
                  {adminProfile?.first_name?.[0]?.toUpperCase() || 'A'}
                </AvatarFallback>
              </Avatar>
              <Button variant="outline" disabled>Change Picture</Button>
            </div>

            {/* Right column with profile info */}
            <div className="md:col-span-5">
              {/* Personal Information */}
              <div className="mb-8">
                <h2 className="text-xl font-semibold text-gray-800 mb-4">Personal Information</h2>
                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">First Name *</p>
                      {isEditing ? (
                        <Input
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="Enter first name"
                        />
                      ) : (
                        <p className="text-base">{adminProfile?.first_name || 'N/A'}</p>
                      )}
                    </div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Role</p>
                      <p className="text-base">{adminProfile?.role || 'Admin'}</p>
                    </div>
                  </div>
                  <div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Last Name *</p>
                      {isEditing ? (
                        <Input
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="Enter last name"
                        />
                      ) : (
                        <p className="text-base">{adminProfile?.last_name || 'N/A'}</p>
                      )}
                    </div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Member Since</p>
                      <p className="text-base">
                        {adminProfile?.createdAt ? new Date(adminProfile.createdAt).toLocaleDateString() : 'N/A'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <Separator className="my-6" />

              {/* Contact Information */}
              <div className="mb-8">
                <h2 className="text-xl font-semibold text-gray-800 mb-4">Contact Information</h2>
                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Phone Number *</p>
                      {isEditing ? (
                        <Input
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="Enter phone number"
                        />
                      ) : (
                        <p className="text-base">{adminProfile?.phone || 'N/A'}</p>
                      )}
                    </div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Email</p>
                      <p className="text-base">{adminProfile?.email || 'N/A'}</p>
                    </div>
                  </div>
                  <div>
                    <div className="mb-4">
                      <p className="text-sm font-medium text-gray-500">Last Updated</p>
                      <p className="text-base">
                        {adminProfile?.updatedAt ? new Date(adminProfile.updatedAt).toLocaleDateString() : 'N/A'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </>
  );
};

export default YourProfile;
