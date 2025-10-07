
import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';

const Profile = () => {
  const { user } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [profileData, setProfileData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    occupation: '',
    biography: '',
    username: '',
  });

  // Fetch profile data from Supabase
  useEffect(() => {
    const fetchProfileData = async () => {
      if (!user) return;

      try {
        setLoading(true);
        
        // Get profile data from the database
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single();
        
        if (error) {
          console.error('Error fetching profile:', error);
          toast.error('Failed to load profile data');
          return;
        }
        
        // Update profile data from database and user metadata
        if (data) {
          setProfileData({
            firstName: user.user_metadata?.first_name || data.first_name || '',
            lastName: user.user_metadata?.last_name || data.last_name || '',
            email: user.email || data.email || '',
            phone: user.user_metadata?.phone || data.phone || '',
            occupation: user.user_metadata?.occupation || '',
            biography: user.user_metadata?.biography || '',
            username: user.email?.split('@')[0] || '',
          });
        }
      } catch (error) {
        console.error('Error:', error);
        toast.error('An error occurred while loading profile data');
      } finally {
        setLoading(false);
      }
    };

    fetchProfileData();
  }, [user]);
  
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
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
      
      // Update user metadata through Supabase Auth
      const { error: updateError } = await supabase.auth.updateUser({
        data: {
          first_name: profileData.firstName,
          last_name: profileData.lastName,
          phone: profileData.phone,
          occupation: profileData.occupation,
          biography: profileData.biography
        }
      });
      
      if (updateError) {
        console.error('Error updating user metadata:', updateError);
        toast.error('Failed to update profile');
        return;
      }
      
      // Also update the profile in the profiles table
      const { error: profileUpdateError } = await supabase
        .from('profiles')
        .update({
          first_name: profileData.firstName,
          last_name: profileData.lastName,
          phone: profileData.phone
        })
        .eq('id', user.id);
      
      if (profileUpdateError) {
        console.error('Error updating profile in database:', profileUpdateError);
        toast.error('Failed to update profile in database');
        return;
      }
      
      toast.success('Profile updated successfully');
      setIsEditing(false);
    } catch (error) {
      console.error('Error:', error);
      toast.error('An error occurred while updating profile');
    } finally {
      setLoading(false);
    }
  };
  
  // Format registration date safely
  const registrationDate = (() => {
    try {
      if (user && user.created_at) {
        const date = new Date(user.created_at);
        if (!isNaN(date.getTime())) {
          return format(date, 'MMMM dd, yyyy h:mm a');
        }
      }
    } catch (error) {
      console.error('Error formatting registration date:', error);
    }
    return 'N/A';
  })();

  return (
    <div className="container p-6 max-w-6xl">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">My Profile</h1>
        <Button 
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
              <label className="block text-gray-500 mb-2">Username</label>
              <div className="font-semibold">{profileData.username}</div>
            </div>
            
            <div>
              <label className="block text-gray-500 mb-2">First Name</label>
              {isEditing ? (
                <Input 
                  name="firstName" 
                  value={profileData.firstName} 
                  onChange={handleInputChange} 
                  placeholder="First name"
                />
              ) : (
                <div className="font-semibold">{profileData.firstName || 'Not set'}</div>
              )}
            </div>
            
            <div>
              <label className="block text-gray-500 mb-2">Last Name</label>
              {isEditing ? (
                <Input 
                  name="lastName" 
                  value={profileData.lastName} 
                  onChange={handleInputChange} 
                  placeholder="Last name"
                />
              ) : (
                <div className="font-semibold">{profileData.lastName || 'Not set'}</div>
              )}
            </div>
          </div>
          
          <Separator className="my-6" />
          
          <h2 className="text-xl font-semibold mb-4">Contact Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-gray-500 mb-2">Email</label>
              <div className="font-semibold">{profileData.email}</div>
            </div>
            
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
          </div>
          
          <Separator className="my-6" />
          
          <h2 className="text-xl font-semibold mb-4">Additional Information</h2>
          <div className="grid grid-cols-1 gap-6">
            <div>
              <label className="block text-gray-500 mb-2">Skill/Occupation</label>
              {isEditing ? (
                <Input 
                  name="occupation" 
                  value={profileData.occupation} 
                  onChange={handleInputChange} 
                  placeholder="Your occupation or primary skill"
                />
              ) : (
                <div className="font-semibold">{profileData.occupation || 'Not set'}</div>
              )}
            </div>
            
            <div>
              <label className="block text-gray-500 mb-2">Biography</label>
              {isEditing ? (
                <Textarea 
                  name="biography" 
                  value={profileData.biography} 
                  onChange={handleInputChange}
                  placeholder="Tell us about yourself"
                  rows={4}
                />
              ) : (
                <div className="font-semibold">{profileData.biography || 'Not set'}</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;
