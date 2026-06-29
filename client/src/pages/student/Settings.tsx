
import React, { useState, useCallback, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { getAccessToken } from '@/lib/utils';
import { isPlaceholderPhone } from '@/lib/profileCompletion';
import { useStudentProfile } from '@/hooks/useStudentProfile';
import { toast } from '@/hooks/use-toast';
import { FileText } from 'lucide-react';

// Payment data types
interface PaymentData {
  _id: string;
  amount: number;
  currency: string;
  payment_method: string;
  status: 'pending' | 'completed' | 'failed' | 'refunded';
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  createdAt: string;
  updatedAt: string;
  enrollment_id?: {
    _id: string;
    course_id?: {
      _id: string;
      title: string;
      description: string;
      image_url?: string;
      category?: {
        name: string;
      };
    };
    pricing_plan_id?: {
      _id: string;
      name: string;
      price: number;
      currency: string;
    };
    status: string;
    payment_status: string;
  };
}

const Settings = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('profile');
  const { profile, loading, error, updateProfile } = useStudentProfile();
  const [isEditing, setIsEditing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Controlled form state for the profile tab. Initialised from the loaded
  // profile and kept in sync whenever the profile changes (and on Cancel).
  const emptyForm = {
    first_name: '', last_name: '', phone: '', pregnancy_stage: '',
    trimester: '', due_date: '', current_pregnancy_week: '',
    address: '', pincode: '', medical_conditions: '', work_profession: '',
  };
  const [form, setForm] = useState<Record<string, string>>(emptyForm);

  const syncFormFromProfile = useCallback(() => {
    if (!profile) return;
    setForm({
      first_name: profile.first_name || '',
      last_name: profile.last_name || '',
      // Hide the Google placeholder UUID so the student enters a real number.
      phone: isPlaceholderPhone(profile.phone) ? '' : (profile.phone || ''),
      pregnancy_stage: profile.pregnancy_stage || '',
      trimester: profile.trimester || '',
      due_date: profile.due_date ? String(profile.due_date).slice(0, 10) : '',
      current_pregnancy_week:
        profile.current_pregnancy_week != null ? String(profile.current_pregnancy_week) : '',
      address: profile.address || '',
      pincode: profile.pincode || '',
      medical_conditions: profile.medical_conditions || '',
      work_profession: profile.work_profession || '',
    });
  }, [profile]);

  useEffect(() => {
    syncFormFromProfile();
  }, [syncFormFromProfile]);

  const setField = (name: string, value: string) =>
    setForm((prev) => ({ ...prev, [name]: value }));

  // Payment state
  const [payments, setPayments] = useState<PaymentData[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [paymentsError, setPaymentsError] = useState<string | null>(null);

  // Fetch payment data
  const fetchPayments = async () => {
    setPaymentsLoading(true);
    setPaymentsError(null);
    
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

      const response = await fetch('/api/student/payment-history', {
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

      if (data.status === 200 && data.data?.payments) {
        setPayments(data.data.payments);
      } else {
        throw new Error(data.message || 'Failed to fetch payment history');
      }
    } catch (error) {
      console.error('Error fetching payments:', error);
      setPaymentsError(error instanceof Error ? error.message : 'Failed to fetch payment history');
    } finally {
      setPaymentsLoading(false);
    }
  };

  // Fetch payments when payments tab is activated
  useEffect(() => {
    if (activeTab === 'payments') {
      fetchPayments();
    }
  }, [activeTab]);

  // Handle invoice button click
  const handleInvoiceClick = (payment: PaymentData) => {
    // TODO: Implement invoice generation and download
    console.log('Invoice requested for payment:', payment._id);
    toast({
      title: "Invoice Feature Coming Soon",
      description: "Invoice generation will be available soon. Payment ID: " + (payment.razorpay_payment_id || payment._id),
    });
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    const pregnancyStage = form.pregnancy_stage;
    const isPregnant = pregnancyStage === 'Pregnant';
    const trimester = form.trimester || '';
    const dueDate = form.due_date || '';
    const week = form.current_pregnancy_week || '';

    const updateData: Record<string, unknown> = {
      first_name: form.first_name,
      last_name: form.last_name,
      pregnancy_stage: pregnancyStage,
      address: form.address || '',
      pincode: form.pincode || '',
      medical_conditions: form.medical_conditions || '',
      work_profession: form.work_profession || '',
    };

    // Phone is required + unique in the schema, so never send it empty (that would
    // fail validation). Only include it when the user actually entered a number —
    // omitting it leaves the existing value (incl. the Google placeholder) untouched.
    if (form.phone.trim()) {
      updateData.phone = form.phone.trim();
    }

    // Pregnancy-specific fields: only meaningful when "Pregnant". When the user
    // is not pregnant, clear them (null) so stale values don't linger. The
    // trimester enum only accepts 1st/2nd/3rd or null — never an empty string.
    if (isPregnant) {
      if (trimester) updateData.trimester = trimester;
      if (dueDate) updateData.due_date = dueDate;
      if (week) updateData.current_pregnancy_week = Number(week);
    } else {
      updateData.trimester = null;
      updateData.due_date = null;
      updateData.current_pregnancy_week = null;
    }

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
    // Discard unsaved edits by resetting the form back to the saved profile.
    syncFormFromProfile();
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
        <div className="relative mb-20 h-32 overflow-hidden rounded-md bg-pregnancy101-primary sm:mb-16 sm:h-48">
          <Button variant="ghost" className="absolute right-2 top-2 text-white bg-black/20 hover:bg-black/30 sm:right-4 sm:top-4">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 19l-4 1 1-4L17.4 4.6a2 2 0 0 1 2.8 0l.2.2a2 2 0 0 1 0 2.8L9 19Z"></path></svg>
          </Button>
          
          <div className="absolute -bottom-12 left-4 sm:left-8">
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
                value={form.first_name}
                onChange={(e) => setField('first_name', e.target.value)}
                disabled={!isEditing}
                className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${!isEditing ? "bg-gray-50" : ""}`}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Last Name</label>
              <input 
                type="text"
                name="last_name"
                value={form.last_name}
                onChange={(e) => setField('last_name', e.target.value)}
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
                value={form.phone}
                onChange={(e) => setField('phone', e.target.value)}
                disabled={!isEditing}
                className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${!isEditing ? "bg-gray-50" : ""}`}
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium mb-2">Pregnancy Stage</label>
              <select
                name="pregnancy_stage"
                value={form.pregnancy_stage}
                onChange={(e) => setField('pregnancy_stage', e.target.value)}
                disabled={!isEditing}
                className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${!isEditing ? "bg-gray-50" : ""}`}
              >
                <option value="">Select pregnancy stage</option>
                <option value="Trying to Conceive">Trying to Conceive</option>
                <option value="Pregnant">Pregnant</option>
                <option value="After Birth">After Birth</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Trimester <span className="text-gray-400 font-normal">(if pregnant)</span></label>
              <select
                name="trimester"
                value={form.trimester}
                onChange={(e) => setField('trimester', e.target.value)}
                disabled={!isEditing}
                className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${!isEditing ? "bg-gray-50" : ""}`}
              >
                <option value="">Select trimester</option>
                <option value="1st">First Trimester</option>
                <option value="2nd">Second Trimester</option>
                <option value="3rd">Third Trimester</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Expected Due Date <span className="text-gray-400 font-normal">(if pregnant)</span></label>
              <input
                type="date"
                name="due_date"
                value={form.due_date}
                onChange={(e) => setField('due_date', e.target.value)}
                disabled={!isEditing}
                className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${!isEditing ? "bg-gray-50" : ""}`}
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Current Pregnancy Week <span className="text-gray-400 font-normal">(if pregnant)</span></label>
              <input
                type="number"
                name="current_pregnancy_week"
                min={1}
                max={42}
                placeholder="e.g. 24"
                value={form.current_pregnancy_week}
                onChange={(e) => setField('current_pregnancy_week', e.target.value)}
                disabled={!isEditing}
                className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${!isEditing ? "bg-gray-50" : ""}`}
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Pincode</label>
              <input
                type="text"
                name="pincode"
                inputMode="numeric"
                placeholder="e.g. 560001"
                value={form.pincode}
                onChange={(e) => setField('pincode', e.target.value)}
                disabled={!isEditing}
                className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${!isEditing ? "bg-gray-50" : ""}`}
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-2">Address</label>
              <textarea
                name="address"
                rows={2}
                placeholder="House / street / city / state"
                value={form.address}
                onChange={(e) => setField('address', e.target.value)}
                disabled={!isEditing}
                className={`flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 min-h-[64px] resize-none ${!isEditing ? "bg-gray-50" : ""}`}
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-2">Medical Conditions <span className="text-gray-400 font-normal">(optional)</span></label>
              <textarea
                name="medical_conditions"
                rows={2}
                placeholder="Any medical conditions we should know about"
                value={form.medical_conditions}
                onChange={(e) => setField('medical_conditions', e.target.value)}
                disabled={!isEditing}
                className={`flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 min-h-[64px] resize-none ${!isEditing ? "bg-gray-50" : ""}`}
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-2">Work / Profession <span className="text-gray-400 font-normal">(optional)</span></label>
              <input
                type="text"
                name="work_profession"
                placeholder="e.g. Software Engineer"
                value={form.work_profession}
                onChange={(e) => setField('work_profession', e.target.value)}
                disabled={!isEditing}
                className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${!isEditing ? "bg-gray-50" : ""}`}
              />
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
  }, [loading, error, user, profile, isEditing, isSubmitting, form, handleSave, handleCancel]);

  // Password tab content
  const PasswordTab = () => {
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [isVerifying, setIsVerifying] = useState(false);
    const [isVerified, setIsVerified] = useState(false);
    const [isChangingPassword, setIsChangingPassword] = useState(false);

    const testServerConnection = async () => {
      try {
        console.log('Testing server connection...');
        const response = await fetch('/api/student/test', {
          method: 'GET',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
          },
        });
        
        const data = await response.json();
        console.log('Server test response:', data);
        
        toast({
          title: "Server Test",
          description: data.message || "Server connection successful",
        });
      } catch (error) {
        console.error('Server test error:', error);
        toast({
          title: "Server Test Failed",
          description: "Cannot connect to server",
          variant: "destructive",
        });
      }
    };

    const handleVerifyPassword = async () => {
      if (!currentPassword) {
        toast({
          title: "Error",
          description: "Please enter your current password",
          variant: "destructive",
        });
        return;
      }

      setIsVerifying(true);
      try {
        console.log('Sending password verification request...');
        
        // Get token from localStorage (stored as accessToken in user object)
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

        const response = await fetch('/api/student/verify-current-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token && { 'Authorization': `Bearer ${token}` }),
          },
          credentials: 'include',
          body: JSON.stringify({
            currentPassword: currentPassword
          })
        });

        console.log('Response status:', response.status);
        console.log('Response headers:', response.headers);
        
        // Check if response is ok and has content
        if (!response.ok) {
          const errorText = await response.text();
          console.error('Error response:', errorText);
          throw new Error(`HTTP ${response.status}: ${errorText}`);
        }

        const responseText = await response.text();
        console.log('Response text:', responseText);
        
        if (!responseText) {
          throw new Error('Empty response from server');
        }

        const data = JSON.parse(responseText);

        if (data.status === 200 && data.data?.verified === true) {
          setIsVerified(true);
          toast({
            title: "Success",
            description: data.message || "Current password verified successfully!",
          });
        } else {
          toast({
            title: "Error",
            description: data.message || "Current password is incorrect",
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

    const handleChangePassword = async () => {
      if (!newPassword || !confirmPassword) {
        toast({
          title: "Error",
          description: "Please fill in both password fields",
          variant: "destructive",
        });
        return;
      }

      if (newPassword !== confirmPassword) {
        toast({
          title: "Error",
          description: "New passwords do not match",
          variant: "destructive",
        });
        return;
      }

      if (newPassword.length < 8) {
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

        const response = await fetch('/api/student/change-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token && { 'Authorization': `Bearer ${token}` }),
          },
          credentials: 'include',
          body: JSON.stringify({
            newPassword: newPassword
          })
        });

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
          setCurrentPassword('');
          setNewPassword('');
          setConfirmPassword('');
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

    return (
      <div className="max-w-lg">
        <div className="mb-6">
          <label className="block text-sm font-medium mb-2">Current Password</label>
          <div className="flex gap-2">
            <Input 
              type="password" 
              placeholder="Current Password" 
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="flex-1"
            />
            <Button 
              type="button"
              variant="outline"
              onClick={handleVerifyPassword}
              disabled={isVerifying || !currentPassword}
              className="px-4"
            >
              {isVerifying ? 'Verifying...' : 'Verify'}
            </Button>
          </div>
          {isVerified && (
            <p className="text-sm text-green-600 mt-1 flex items-center">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                <polyline points="22 4 12 14.01 9 11.01"></polyline>
              </svg>
              Password verified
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
          <Input 
            type="password" 
            placeholder={isVerified ? "Type New Password" : "Verify current password first"} 
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            disabled={!isVerified}
            className={!isVerified ? "bg-gray-50" : ""}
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
          <Input 
            type="password" 
            placeholder={isVerified ? "Confirm New Password" : "Verify current password first"} 
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={!isVerified}
            className={!isVerified ? "bg-gray-50" : ""}
          />
          {!isVerified && (
            <p className="text-xs text-gray-500 mt-1">Please verify your current password first</p>
          )}
        </div>
        <div className="flex gap-2">
          <Button 
            className="bg-red-500 hover:bg-red-600"
            disabled={!isVerified || !newPassword || !confirmPassword || isChangingPassword}
            onClick={handleChangePassword}
          >
            {isChangingPassword ? 'Changing Password...' : 'RESET PASSWORD'}
          </Button>
          <Button 
            type="button"
            variant="outline"
            onClick={testServerConnection}
            className="px-4"
          >
            Test Server
          </Button>
        </div>
      </div>
    );
  };

  // Payments tab content
  const PaymentsTab = () => {
    const getStatusColor = (status: string) => {
      switch (status) {
        case 'completed':
          return 'bg-green-100 text-green-800';
        case 'pending':
          return 'bg-yellow-100 text-yellow-800';
        case 'failed':
          return 'bg-red-100 text-red-800';
        case 'refunded':
          return 'bg-blue-100 text-blue-800';
        default:
          return 'bg-gray-100 text-gray-800';
      }
    };

    const formatDate = (dateString: string) => {
      return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    };

    const formatAmount = (amount: number, currency: string) => {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: currency || 'INR'
      }).format(amount);
    };

    if (paymentsLoading) {
      return (
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-pregnancy101-primary mx-auto mb-4"></div>
            <p className="text-gray-600">Loading payment history...</p>
          </div>
        </div>
      );
    }

    if (paymentsError) {
      return (
        <div className="text-center py-12">
          <p className="text-red-600 mb-4">Error loading payment history: {paymentsError}</p>
          <Button onClick={fetchPayments}>Retry</Button>
        </div>
      );
    }

    return (
      <div>
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-lg font-medium">Payment History</h3>
          <Button variant="outline" onClick={fetchPayments} size="sm" className="w-full sm:w-auto">
            Refresh
          </Button>
        </div>
        
        {payments.length === 0 ? (
          <div className="text-center py-12">
            <div className="text-gray-400 mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mx-auto">
                <rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect>
                <line x1="1" x2="23" y1="10" y2="10"></line>
              </svg>
            </div>
            <h4 className="text-lg font-medium text-gray-900 mb-2">No payments found</h4>
            <p className="text-gray-600">You haven't made any payments yet.</p>
          </div>
        ) : (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Course
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Amount
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Method
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Date
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Payment ID
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {payments.map((payment) => (
                    <tr key={payment._id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div>
                          <div className="text-sm font-medium text-gray-900">
                            {payment.enrollment_id?.course_id?.title || 'Course Payment'}
                          </div>
                          {payment.enrollment_id?.course_id?.category && (
                            <div className="text-sm text-gray-500">
                              {payment.enrollment_id.course_id.category.name}
                            </div>
                          )}
                          {payment.enrollment_id?.pricing_plan_id && (
                            <div className="text-xs text-gray-400">
                              Plan: {payment.enrollment_id.pricing_plan_id.name}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">
                          {formatAmount(payment.amount, payment.currency)}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <Badge className={getStatusColor(payment.status)}>
                          {payment.status.charAt(0).toUpperCase() + payment.status.slice(1)}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900 capitalize">
                          {payment.payment_method.replace('_', ' ')}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">
                          {formatDate(payment.createdAt)}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-xs font-mono text-gray-500 max-w-32 truncate" title={payment.razorpay_payment_id || payment._id}>
                          {payment.razorpay_payment_id || payment._id}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleInvoiceClick(payment)}
                          className="flex items-center gap-2 text-xs"
                        >
                          <FileText className="h-3 w-3" />
                          Invoice
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  };


  return (
    <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
      <h1 className="text-2xl font-bold mb-6">Settings</h1>

      <Tabs defaultValue="profile" value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-6 h-auto w-full justify-start overflow-x-auto rounded-none border-b p-0 flex-nowrap">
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
            value="payments" 
            className={`px-4 py-2 border-b-2 data-[state=active]:border-pregnancy101-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none`}
          >
            Payments
          </TabsTrigger>
        </TabsList>
        
        <TabsContent value="profile">
          {ProfileTab()}
        </TabsContent>
        
        <TabsContent value="password">
          <PasswordTab />
        </TabsContent>
        
        <TabsContent value="payments">
          <PaymentsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Settings;
