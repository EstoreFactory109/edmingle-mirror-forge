
import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { API_BASE_URL } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';
import { isPlaceholderPhone } from '@/lib/profileCompletion';

const Profile = () => {
  const { user } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [profileData, setProfileData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    pregnancy_stage: '',
    trimester: '',
    due_date: '',
    current_pregnancy_week: '',
    address: '',
    pincode: '',
    work_profession: '',
    medical_conditions: '',
    verified: false,
    status: '',
    createdAt: '',
  });

  // Fetch profile data from server API
  useEffect(() => {
    const fetchProfileData = async () => {
      if (!user) return;

      try {
        setLoading(true);
        console.log('Fetching student profile from server...');
        
        const response = await fetch(`${API_BASE_URL}/student/profile`, {
          method: 'GET',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
          },
        });

        if (response.ok) {
          const result = await response.json();
          console.log('Student profile API response:', result);
          
          if (result.status === 200 && result.data) {
            const profile = result.data;
            console.log('=== Profile Debug ===');
            console.log('Raw profile data:', profile);
            console.log('pregnancy_stage:', profile.pregnancy_stage);
            console.log('trimester:', profile.trimester);
            console.log('verified:', profile.verified);
            console.log('Type of verified:', typeof profile.verified);
            console.log('=== End Profile Debug ===');
            
            setProfileData({
              first_name: profile.first_name || '',
              last_name: profile.last_name || '',
              email: profile.email || '',
              // Hide the Google placeholder UUID so the student enters a real number.
              phone: isPlaceholderPhone(profile.phone) ? '' : (profile.phone || ''),
              pregnancy_stage: profile.pregnancy_stage || '',
              trimester: profile.trimester || '',
              // Stored as a Date; the date input needs a yyyy-mm-dd string.
              due_date: profile.due_date ? String(profile.due_date).slice(0, 10) : '',
              current_pregnancy_week:
                profile.current_pregnancy_week != null ? String(profile.current_pregnancy_week) : '',
              address: profile.address || '',
              pincode: profile.pincode || '',
              work_profession: profile.work_profession || '',
              medical_conditions: profile.medical_conditions || '',
              verified: profile.verified === true || profile.verified === 'true',
              status: profile.status || '',
              createdAt: profile.createdAt || '',
            });
            console.log('Profile data loaded:', profile);
          }
        } else {
          console.error('Failed to fetch profile:', response.status);
          toast.error('Failed to load profile data');
        }
      } catch (error) {
        console.error('Error fetching profile:', error);
        toast.error('An error occurred while loading profile data');
      } finally {
        setLoading(false);
      }
    };

    fetchProfileData();
  }, [user]);
  
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setProfileData(prev => ({
      ...prev,
      [name]: value
    }));
  };
  
  const handleSave = async () => {
    if (!user) return;
    
    try {
      setLoading(true);
      console.log('Updating student profile via server API...');
      
      const response = await fetch(`${API_BASE_URL}/student/profile`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        body: JSON.stringify({
          first_name: profileData.first_name,
          last_name: profileData.last_name,
          // Phone is required + unique in the schema, so never send it empty (that
          // would fail validation). Only include it when the user entered a number —
          // omitting it leaves the existing value (incl. the Google placeholder) as-is.
          phone: profileData.phone.trim() ? profileData.phone.trim() : undefined,
          pregnancy_stage: profileData.pregnancy_stage,
          // Pregnancy-specific fields only apply when the stage is "Pregnant".
          // Omit (undefined) otherwise so the enum-validated trimester isn't sent
          // an empty value on update.
          trimester:
            profileData.pregnancy_stage === 'Pregnant' && profileData.trimester
              ? profileData.trimester
              : undefined,
          due_date:
            profileData.pregnancy_stage === 'Pregnant' && profileData.due_date
              ? profileData.due_date
              : undefined,
          current_pregnancy_week:
            profileData.pregnancy_stage === 'Pregnant' && profileData.current_pregnancy_week
              ? Number(profileData.current_pregnancy_week)
              : undefined,
          address: profileData.address,
          pincode: profileData.pincode,
          work_profession: profileData.work_profession,
          medical_conditions: profileData.medical_conditions,
        }),
      });

      if (response.ok) {
        const result = await response.json();
        console.log('Profile update response:', result);
        
        if (result.status === 200) {
          toast.success('Profile updated successfully');
          setIsEditing(false);
        } else {
          toast.error(result.message || 'Failed to update profile');
        }
      } else {
        console.error('Failed to update profile:', response.status);
        toast.error('Failed to update profile');
      }
    } catch (error) {
      console.error('Error updating profile:', error);
      toast.error('An error occurred while updating profile');
    } finally {
      setLoading(false);
    }
  };
  
  // Format registration date safely
  const registrationDate = (() => {
    try {
      if (profileData.createdAt) {
        const date = new Date(profileData.createdAt);
        if (!isNaN(date.getTime())) {
          return format(date, 'MMMM dd, yyyy h:mm a');
        }
      }
    } catch (error) {
      console.error('Error formatting registration date:', error);
    }
    return 'N/A';
  })();

  // Show loading state while fetching profile
  if (loading && !profileData.email) {
    return (
      <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
        <div className="flex items-center justify-center h-64">
          <div className="text-gray-500">Loading profile...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-bold sm:text-2xl">My Profile</h1>
        <Button 
          className="w-full sm:w-auto"
          onClick={isEditing ? handleSave : () => setIsEditing(true)} 
          disabled={loading}
        >
          {loading ? 'Saving...' : isEditing ? 'Save' : 'Edit'}
        </Button>
      </div>

      <div className="bg-white rounded-md shadow">
        <div className="p-6">
          <h2 className="text-xl font-semibold mb-4">Personal Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-gray-500 mb-2">Registration Date</label>
              <div className="font-semibold">{registrationDate}</div>
            </div>
            
            <div>
              <label className="block text-gray-500 mb-2">Email</label>
              <div className="font-semibold">{profileData.email}</div>
            </div>
            
            <div>
              <label className="block text-gray-500 mb-2">First Name</label>
              {isEditing ? (
                <Input 
                  name="first_name" 
                  value={profileData.first_name} 
                  onChange={handleInputChange} 
                  placeholder="First name"
                />
              ) : (
                <div className="font-semibold">{profileData.first_name || 'Not set'}</div>
              )}
            </div>
            
            <div>
              <label className="block text-gray-500 mb-2">Last Name</label>
              {isEditing ? (
                <Input 
                  name="last_name" 
                  value={profileData.last_name} 
                  onChange={handleInputChange} 
                  placeholder="Last name"
                />
              ) : (
                <div className="font-semibold">{profileData.last_name || 'Not set'}</div>
              )}
            </div>
          </div>
          
          <Separator className="my-6" />
          
          <h2 className="text-xl font-semibold mb-4">Contact Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-gray-500 mb-2">Phone Number</label>
              {isEditing ? (
                <Input 
                  name="phone" 
                  value={profileData.phone} 
                  onChange={handleInputChange} 
                  placeholder="Phone number"
                />
              ) : (
                <div className="font-semibold">{profileData.phone || 'Not set'}</div>
              )}
            </div>
            
            <div>
              <label className="block text-gray-500 mb-2">Verification Status</label>
              <div className="font-semibold">
                <span className={`px-2 py-1 rounded-full text-xs ${
                  profileData.verified 
                    ? 'bg-green-100 text-green-800' 
                    : 'bg-red-100 text-red-800'
                }`}>
                  {profileData.verified ? 'Verified' : 'Not Verified'}
                </span>
              </div>
            </div>
          </div>
          
          <Separator className="my-6" />
          
          <h2 className="text-xl font-semibold mb-4">Pregnancy Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-gray-500 mb-2">Pregnancy Stage</label>
              {isEditing ? (
                <select 
                  name="pregnancy_stage" 
                  value={profileData.pregnancy_stage} 
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select pregnancy stage</option>
                  <option value="Trying to Conceive">Trying to Conceive</option>
                  <option value="Pregnant">Pregnant</option>
                  <option value="Postpartum">Postpartum</option>
                </select>
              ) : (
                <div className="font-semibold">{profileData.pregnancy_stage || 'Not set'}</div>
              )}
            </div>
            
            <div>
              <label className="block text-gray-500 mb-2">Trimester</label>
              {isEditing && profileData.pregnancy_stage === 'Pregnant' ? (
                <select 
                  name="trimester" 
                  value={profileData.trimester} 
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select trimester</option>
                  <option value="1st">1st Trimester</option>
                  <option value="2nd">2nd Trimester</option>
                  <option value="3rd">3rd Trimester</option>
                </select>
              ) : (
                <div className="font-semibold">
                  {profileData.pregnancy_stage === 'Pregnant'
                    ? (profileData.trimester
                        ? (profileData.trimester.includes('Trimester') ? profileData.trimester : `${profileData.trimester} Trimester`)
                        : 'Not set')
                    : (profileData.pregnancy_stage ? 'N/A' : 'Not set')
                  }
                </div>
              )}
            </div>

            {profileData.pregnancy_stage === 'Pregnant' && (
              <div>
                <label className="block text-gray-500 mb-2">Expected Due Date</label>
                {isEditing ? (
                  <Input
                    type="date"
                    name="due_date"
                    value={profileData.due_date}
                    onChange={handleInputChange}
                  />
                ) : (
                  <div className="font-semibold">{profileData.due_date || 'Not set'}</div>
                )}
              </div>
            )}

            {profileData.pregnancy_stage === 'Pregnant' && (
              <div>
                <label className="block text-gray-500 mb-2">Current Pregnancy Week</label>
                {isEditing ? (
                  <Input
                    type="number"
                    min={1}
                    max={42}
                    name="current_pregnancy_week"
                    value={profileData.current_pregnancy_week}
                    onChange={handleInputChange}
                    placeholder="e.g. 24"
                  />
                ) : (
                  <div className="font-semibold">{profileData.current_pregnancy_week || 'Not set'}</div>
                )}
              </div>
            )}
          </div>

          <Separator className="my-6" />

          <h2 className="text-xl font-semibold mb-4">Additional Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-gray-500 mb-2">Pincode</label>
              {isEditing ? (
                <Input
                  name="pincode"
                  inputMode="numeric"
                  value={profileData.pincode}
                  onChange={handleInputChange}
                  placeholder="e.g. 560001"
                />
              ) : (
                <div className="font-semibold">{profileData.pincode || 'Not set'}</div>
              )}
            </div>

            <div>
              <label className="block text-gray-500 mb-2">Work Profession</label>
              {isEditing ? (
                <Input
                  name="work_profession"
                  value={profileData.work_profession}
                  onChange={handleInputChange}
                  placeholder="e.g. Software Engineer"
                />
              ) : (
                <div className="font-semibold">{profileData.work_profession || 'Not set'}</div>
              )}
            </div>

            <div className="md:col-span-2">
              <label className="block text-gray-500 mb-2">Address</label>
              {isEditing ? (
                <Textarea
                  name="address"
                  value={profileData.address}
                  onChange={handleInputChange}
                  placeholder="House / street / city / state"
                  rows={2}
                />
              ) : (
                <div className="font-semibold whitespace-pre-line">{profileData.address || 'Not set'}</div>
              )}
            </div>

            <div className="md:col-span-2">
              <label className="block text-gray-500 mb-2">Medical Conditions</label>
              {isEditing ? (
                <Textarea
                  name="medical_conditions"
                  value={profileData.medical_conditions}
                  onChange={handleInputChange}
                  placeholder="Any medical conditions we should know about"
                  rows={2}
                />
              ) : (
                <div className="font-semibold whitespace-pre-line">{profileData.medical_conditions || 'Not set'}</div>
              )}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default Profile;
