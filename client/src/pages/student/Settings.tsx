
import React, { useState, useCallback } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/AuthContext';
import { useStudentProfile } from '@/hooks/useStudentProfile';
import { toast } from '@/hooks/use-toast';

const Settings = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('profile');
  const { profile, loading, error, updateProfile } = useStudentProfile();
  const [isEditing, setIsEditing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    const formData = new FormData(e.currentTarget);
    const pregnancyStage = formData.get('pregnancy_stage') as string;
    const trimester = formData.get('trimester') as string;
    
    const updateData = {
      first_name: formData.get('first_name') as string,
      last_name: formData.get('last_name') as string,
      phone: formData.get('phone') as string,
      pregnancy_stage: pregnancyStage,
      // Only include trimester if pregnancy stage is "Pregnant" and trimester is not empty
      ...(pregnancyStage === 'Pregnant' && trimester ? { trimester } : {}),
    };
    
    console.log('Sending update data:', updateData);
    
    try {
      const success = await updateProfile(updateData);
      if (success) {
        setIsEditing(false);
        toast({
          title: "Success",
          description: "Profile updated successfully!",
        });
      } else {
        toast({
          title: "Error",
          description: "Failed to update profile. Please try again.",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "An error occurred while updating your profile.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
  };

  // Profile tab content
  const ProfileTab = useCallback(() => {
    if (loading) {
      return (
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-pregnancy101-primary mx-auto mb-4"></div>
            <p className="text-gray-600">Loading profile...</p>
          </div>
        </div>
      );
    }

    if (error) {
      return (
        <div className="text-center py-12">
          <p className="text-red-600 mb-4">Error loading profile: {error}</p>
          <Button onClick={() => window.location.reload()}>Retry</Button>
        </div>
      );
    }

    const getInitials = (firstName: string, lastName: string) => {
      return `${firstName?.charAt(0) || ''}${lastName?.charAt(0) || ''}`.toUpperCase();
    };

    return (
      <div>
        <div className="bg-pregnancy101-primary h-48 rounded-md relative mb-16 overflow-hidden">
          <Button variant="ghost" className="absolute right-4 top-4 text-white bg-black/20 hover:bg-black/30">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 19l-4 1 1-4L17.4 4.6a2 2 0 0 1 2.8 0l.2.2a2 2 0 0 1 0 2.8L9 19Z"></path></svg>
          </Button>
          
          <div className="absolute -bottom-12 left-8">
            <div className="relative">
              <Avatar className="h-24 w-24 ring-4 ring-white bg-gray-300">
                <AvatarFallback className="text-2xl">
                  {getInitials(profile?.first_name || '', profile?.last_name || '')}
                </AvatarFallback>
                <AvatarImage src="" />
              </Avatar>
              <div className="absolute bottom-0 right-0 bg-pregnancy101-primary p-1 rounded-full text-white cursor-pointer">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 4h-5L7 7H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>
              </div>
            </div>
          </div>
        </div>
        
        
        <div className="mb-4 text-sm text-gray-500 flex flex-wrap">
          <div className="mr-6">
            <span className="text-gray-400">Profile Photo Size:</span> 200×200 pixels
          </div>
          <div>
            <span className="text-gray-400">Cover Photo Size:</span> 700×430 pixels
          </div>
        </div>
        
        <form onSubmit={handleSave} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium mb-2">First Name</label>
              <input 
                type="text"
                name="first_name"
                value={profile?.first_name || ''}
                disabled={!isEditing}
                className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${!isEditing ? "bg-gray-50" : ""}`}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Last Name</label>
              <input 
                type="text"
                name="last_name"
                value={profile?.last_name || ''}
                disabled={!isEditing}
                className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${!isEditing ? "bg-gray-50" : ""}`}
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium mb-2">Email</label>
              <input 
                type="email"
                value={profile?.email || ''}
                disabled
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 bg-gray-50"
              />
              <p className="text-xs text-gray-500 mt-1">Email cannot be changed</p>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Phone Number</label>
              <input 
                type="text"
                name="phone"
                value={profile?.phone || ''}
                disabled={!isEditing}
                className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${!isEditing ? "bg-gray-50" : ""}`}
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium mb-2">Pregnancy Stage</label>
              <select 
                name="pregnancy_stage"
                value={profile?.pregnancy_stage || ''}
                disabled={!isEditing}
                className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${!isEditing ? "bg-gray-50" : ""}`}
              >
                <option value="">Select pregnancy stage</option>
                <option value="Pregnant">Pregnant</option>
                <option value="Planning">Planning</option>
                <option value="Postpartum">Postpartum</option>
                <option value="Other">Other</option>
                <option value="Trying to Conceive">Trying to Conceive</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Trimester</label>
              <select 
                name="trimester"
                value={profile?.trimester || ''}
                disabled={!isEditing}
                className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${!isEditing ? "bg-gray-50" : ""}`}
              >
                <option value="">Select trimester</option>
                <option value="1st">First Trimester</option>
                <option value="2nd">Second Trimester</option>
                <option value="3rd">Third Trimester</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end space-x-4">
            {!isEditing ? (
              <Button 
                type="button"
                onClick={() => setIsEditing(true)}
                className="bg-pregnancy101-primary hover:bg-pregnancy101-dark text-white"
              >
                Edit Profile
              </Button>
            ) : (
              <>
                <Button 
                  type="button"
                  variant="outline" 
                  onClick={handleCancel}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button 
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-pregnancy101-primary hover:bg-pregnancy101-dark text-white"
                >
                  {isSubmitting ? 'Saving...' : 'Save Changes'}
                </Button>
              </>
            )}
          </div>
        </form>
      </div>
    );
  }, [loading, error, user, profile, isEditing, isSubmitting, handleSave, handleCancel]);

  // Password tab content
  const PasswordTab = () => {
    return (
      <div className="max-w-lg">
        <div className="mb-6">
          <label className="block text-sm font-medium mb-2">Current Password</label>
          <Input type="password" placeholder="Current Password" />
        </div>
        <div className="mb-6">
          <label className="block text-sm font-medium mb-2">New Password</label>
          <Input type="password" placeholder="Type Password" />
        </div>
        <div className="mb-6">
          <label className="block text-sm font-medium mb-2">Re-type New Password</label>
          <Input type="password" placeholder="Type Password" />
        </div>
        <Button className="bg-red-500 hover:bg-red-600">RESET PASSWORD</Button>
      </div>
    );
  };

  // Billing tab content
  const BillingTab = () => {
    return (
      <div>
        <h3 className="text-lg font-medium mb-4">Billing Address</h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <div>
            <label className="block text-sm font-medium mb-2">First Name</label>
            <div className="relative">
              <Input defaultValue="Parth" className="pr-10" />
              <div className="absolute right-3 top-2.5 bg-gray-200 p-1 rounded">
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
              </div>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">Last Name</label>
            <Input defaultValue="Trivedi" />
          </div>
          
          <div>
            <label className="block text-sm font-medium mb-2">Email Address</label>
            <Input defaultValue="parthtrivedi93@gmail.com" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">Country</label>
            <Select defaultValue="india">
              <SelectTrigger>
                <SelectValue placeholder="Select country" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="india">India</SelectItem>
                <SelectItem value="usa">USA</SelectItem>
                <SelectItem value="uk">UK</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div>
            <label className="block text-sm font-medium mb-2">State</label>
            <Select defaultValue="gujarat">
              <SelectTrigger>
                <SelectValue placeholder="Select state" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="gujarat">Gujarat</SelectItem>
                <SelectItem value="maharashtra">Maharashtra</SelectItem>
                <SelectItem value="delhi">Delhi</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">City</label>
            <Input defaultValue="Ahmedabad" />
          </div>
          
          <div>
            <label className="block text-sm font-medium mb-2">Postcode / ZIP</label>
            <Input defaultValue="380015" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">Phone</label>
            <Input defaultValue="8220041595" />
          </div>
          
          <div className="col-span-2">
            <label className="block text-sm font-medium mb-2">Address</label>
            <Input defaultValue="102 prelude" />
          </div>
        </div>
        
        <Button className="bg-red-500 hover:bg-red-600">SAVE ADDRESS</Button>
      </div>
    );
  };

  // Login Sessions tab content
  const LoginSessionsTab = () => {
    return (
      <div>
        <div className="bg-white rounded-md shadow-sm border border-gray-100 p-4 mb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-3"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" x2="16" y1="21" y2="21"></line><line x1="12" x2="12" y1="17" y2="21"></line></svg>
              <span>Laptop, Mac, Google Chrome</span>
              <span className="ml-2 text-green-500">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-green-500"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
              </span>
            </div>
            <Button variant="outline" className="text-red-500 border-red-500 hover:bg-red-50">SIGN OUT</Button>
          </div>
          
          <div className="mt-3 text-sm text-gray-500 grid grid-cols-1 md:grid-cols-2 gap-2">
            <div className="flex items-center">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
              <span>Last Active May 9, 2025 12:50 pm</span>
            </div>
            <div className="flex items-center">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"></path><circle cx="12" cy="10" r="3"></circle></svg>
              <span>Ahmedabad, IN</span>
            </div>
          </div>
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
          <TabsTrigger 
            value="social" 
            className={`px-4 py-2 border-b-2 data-[state=active]:border-pregnancy101-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none`}
          >
            Social Profile
          </TabsTrigger>
          <TabsTrigger 
            value="billing" 
            className={`px-4 py-2 border-b-2 data-[state=active]:border-pregnancy101-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none`}
          >
            Billing
          </TabsTrigger>
          <TabsTrigger 
            value="login" 
            className={`px-4 py-2 border-b-2 data-[state=active]:border-pregnancy101-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none`}
          >
            Manage Login Sessions
          </TabsTrigger>
          <TabsTrigger 
            value="notification"
            className={`px-4 py-2 border-b-2 data-[state=active]:border-pregnancy101-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none`}
          >
            Notification
          </TabsTrigger>
        </TabsList>
        
        <TabsContent value="profile">
          <ProfileTab />
        </TabsContent>
        
        <TabsContent value="password">
          <PasswordTab />
        </TabsContent>
        
        <TabsContent value="social">
          <div className="p-4 text-center text-gray-500">
            Social profile settings will go here
          </div>
        </TabsContent>
        
        <TabsContent value="billing">
          <BillingTab />
        </TabsContent>
        
        <TabsContent value="login">
          <LoginSessionsTab />
        </TabsContent>
        
        <TabsContent value="notification">
          <div className="p-4 text-center text-gray-500">
            Notification settings will go here
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Settings;
