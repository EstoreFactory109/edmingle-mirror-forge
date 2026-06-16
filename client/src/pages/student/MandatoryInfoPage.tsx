import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { User, Phone, Baby } from 'lucide-react';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';

const MandatoryInfoPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    contactNumber: '',
    pregnancyStage: ''
  });
  const [errors, setErrors] = useState({
    contactNumber: '',
    pregnancyStage: '',
    address: '',
    pincode: ''
  });
  const [trimester, setTrimester] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [medicalConditions, setMedicalConditions] = useState('');
  const [workProfession, setWorkProfession] = useState('');
  const [currentPregnancyWeek, setCurrentPregnancyWeek] = useState('');
  
  // Signup data is passed via router navigation state, but that state is wiped on
  // a full page refresh. For Google sign-ups the email lives only in this state
  // (user?.email isn't populated yet), so a reload would leave email empty and
  // wrongly trigger the "Email is required" alert. To stay refresh-safe, we
  // mirror the navigation state into sessionStorage and fall back to it when the
  // live state is gone. When state IS present, behaviour is unchanged.
  const SIGNUP_CTX_KEY = 'mandatoryInfoCtx';
  const ctx = useMemo(() => {
    if (location.state && Object.keys(location.state).length > 0) {
      return location.state as Record<string, any>;
    }
    try {
      return JSON.parse(sessionStorage.getItem(SIGNUP_CTX_KEY) || '{}');
    } catch {
      return {};
    }
  }, [location.state]);

  useEffect(() => {
    if (location.state && Object.keys(location.state).length > 0) {
      try {
        sessionStorage.setItem(SIGNUP_CTX_KEY, JSON.stringify(location.state));
      } catch {
        /* sessionStorage unavailable (private mode) - non-fatal, falls back to state */
      }
    }
  }, [location.state]);

  // Get user data from signup context (with refresh-safe fallback above)
  const email = ctx.email || user?.email || '';
  const firstName = ctx.firstName || '';
  const lastName = ctx.lastName || '';
  const fromGoogleSignup = ctx.fromGoogleSignup || false;
  const fromOTPVerification = ctx.fromOTPVerification || false;
  const preFilledPregnancyStage = ctx.pregnancyStage || '';
  const preFilledTrimester = ctx.trimester || '';
  const preFilledDueDate = ctx.dueDate || '';
  const phone = ctx.phone || user?.user_metadata?.phone || '';

  // Check if user already has mandatory info or if coming from signup
  useEffect(() => {
    // If coming from signup flow, we'll have user data but no mandatory info yet
    const isFromSignup = location.state?.fromSignup;
    const isFromGoogleSignup = location.state?.fromGoogleSignup;
    const isFromOTPVerification = location.state?.fromOTPVerification;
    
    if (!isFromSignup && !isFromGoogleSignup && !isFromOTPVerification) {
      const storedInfo = localStorage.getItem('mandatoryInfo');
      if (storedInfo && user?.id) {
        const parsedInfo = JSON.parse(storedInfo);
        if (parsedInfo.userId === user?.id && parsedInfo.pregnancyStage) {
          navigate('/student/dashboard');
        }
      }
    }
  }, [user, navigate, location]);

  // Pre-fill pregnancy data if coming from OTP verification
  useEffect(() => {
    if (preFilledPregnancyStage) {
      setFormData(prev => ({ ...prev, pregnancyStage: preFilledPregnancyStage }));
    }
    if (preFilledTrimester) {
      setTrimester(preFilledTrimester);
    }
    if (preFilledDueDate) {
      setDueDate(preFilledDueDate);
    }
    // Pre-fill phone if available
    if (phone && !formData.contactNumber) {
      setFormData(prev => ({ ...prev, contactNumber: phone }));
    }
  }, [preFilledPregnancyStage, preFilledTrimester, preFilledDueDate, phone]);

  const pregnancyStageOptions = [
    { value: 'Trying to Conceive', label: 'Trying to Conceive' },
    { value: 'Pregnant', label: 'Pregnant' },
    { value: 'After Birth', label: 'After Birth' }
  ];

  const trimesterOptions = [
    { value: '1st', label: '1st Trimester' },
    { value: '2nd', label: '2nd Trimester' },
    { value: '3rd', label: '3rd Trimester' }
  ];

  const validateForm = () => {
    let isValid = true;
    const newErrors = { contactNumber: '', pregnancyStage: '', address: '', pincode: '' };

    // Validate contact number (only for Google signup users not coming from OTP verification)
    if (fromGoogleSignup && !fromOTPVerification && !formData.contactNumber.trim()) {
      newErrors.contactNumber = 'Contact number is required';
      isValid = false;
    } else if (fromGoogleSignup && !fromOTPVerification && !/^[0-9+\-\s()]+$/.test(formData.contactNumber)) {
      newErrors.contactNumber = 'Please enter a valid contact number';
      isValid = false;
    } else if (fromGoogleSignup && !fromOTPVerification && formData.contactNumber.replace(/[^0-9]/g, '').length < 10) {
      newErrors.contactNumber = 'Contact number must be at least 10 digits';
      isValid = false;
    }

    // Validate pregnancy stage
    if (!formData.pregnancyStage) {
      newErrors.pregnancyStage = 'Please select your pregnancy stage';
      isValid = false;
    }

    // Validate trimester if pregnant
    if (formData.pregnancyStage === 'Pregnant' && !trimester) {
      newErrors.pregnancyStage = 'Please select your trimester';
      isValid = false;
    }

    // Validate due date if pregnant
    if (formData.pregnancyStage === 'Pregnant' && !dueDate) {
      newErrors.pregnancyStage = 'Please select your expected due date';
      isValid = false;
    }

    // Address and pincode are required
    if (!address.trim()) {
      newErrors.address = 'Please enter your address';
      isValid = false;
    }
    if (!pincode.trim()) {
      newErrors.pincode = 'Please enter your pincode';
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) {
      toast.error('Please fill in all required fields correctly');
      return;
    }
    
    if (!email) {
      toast.error('Email is required. Please try signing up again.');
      navigate('/auth/signup');
      return;
    }

    try {
      setLoading(true);
      
      // For Google signup users (not coming from OTP verification), update phone number and pregnancy info, then send OTP
      if (fromGoogleSignup && !fromOTPVerification) {
        // Update phone number and pregnancy info.
        // credentials:'include' sends the accessToken cookie set during Google
        // signup so the now-authenticated /mandatory-info/update accepts it.
        const updateResponse = await fetch(`${API_BASE_URL}${API_ENDPOINTS.mandatoryInfo.update}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
          },
          credentials: 'include',
          body: JSON.stringify({
            email,
            phone: formData.contactNumber,
            pregnancy_stage: formData.pregnancyStage,
            trimester: formData.pregnancyStage === 'Pregnant' ? trimester : undefined,
            due_date: formData.pregnancyStage === 'Pregnant' ? dueDate : undefined,
            address: address || undefined,
            pincode: pincode || undefined,
            medical_conditions: medicalConditions || undefined,
            work_profession: workProfession || undefined,
            current_pregnancy_week: formData.pregnancyStage === 'Pregnant' && currentPregnancyWeek ? Number(currentPregnancyWeek) : undefined
          }),
        });

        const updateData = await updateResponse.json();

        if (!updateResponse.ok) {
          throw new Error(updateData.message || 'Failed to update profile information');
        }

        // Send OTP to WhatsApp
        const otpResponse = await fetch(`${API_BASE_URL}/student/resend-otp`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email,
            phone: formData.contactNumber,
          }),
        });

        const otpData = await otpResponse.json();

        if (!otpResponse.ok) {
          throw new Error(otpData.message || 'Failed to send OTP');
        }

        toast.success('Profile updated! Please verify your phone number.');
        navigate('/auth/otp-verification', {
          state: {
            email,
            phone: formData.contactNumber,
            fromGoogleSignup: true
          }
        });
        return;
      }

      // For users coming from OTP verification (both regular and Google signup), update pregnancy info with phone
      const requestBody = {
        email: email,
        phone: phone || formData.contactNumber || '', // Use phone from location state or the form field
        pregnancy_stage: formData.pregnancyStage,
        trimester: formData.pregnancyStage === 'Pregnant' ? trimester : undefined,
        due_date: formData.pregnancyStage === 'Pregnant' ? dueDate : undefined,
        address: address || undefined,
        pincode: pincode || undefined,
        medical_conditions: medicalConditions || undefined,
        work_profession: workProfession || undefined,
        current_pregnancy_week: formData.pregnancyStage === 'Pregnant' && currentPregnancyWeek ? Number(currentPregnancyWeek) : undefined
      };

      console.log('Sending mandatory info update:', requestBody);
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.mandatoryInfo.update}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify(requestBody)
      });

      const data = await response.json();

      if (!response.ok) {
        console.error('Mandatory info update failed:', data);
        throw new Error(data.message || 'Failed to update profile');
      }
      
      // Store the mandatory info in localStorage
      const mandatoryInfo = {
        userId: user?.id || localStorage.getItem('tempUserId'),
        pregnancyStage: formData.pregnancyStage,
        trimester: formData.pregnancyStage === 'Pregnant' ? trimester : undefined,
        dueDate: formData.pregnancyStage === 'Pregnant' ? dueDate : undefined,
        completedAt: new Date().toISOString()
      };
      
      localStorage.setItem('mandatoryInfo', JSON.stringify(mandatoryInfo));

      // Profile is now complete — clear the signup-flow marker so the user is
      // never bounced back to this page on future logins. (Google sign-ups set
      // tempUserId but skip OTP verification, which was the only place it used
      // to be removed, so without this it lingered forever.)
      localStorage.removeItem('tempUserId');
      // Drop the refresh-safe signup context now that the flow is finished.
      try { sessionStorage.removeItem(SIGNUP_CTX_KEY); } catch { /* non-fatal */ }

      toast.success('Profile completed successfully! Please login to continue.');
      navigate('/auth/login');
    } catch (error) {
      console.error('Error saving mandatory info:', error);
      toast.error(error.message || 'Failed to save information. Please try again.');
    } finally {
      setLoading(false);
    }
  };


  const handleContactNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setFormData({ ...formData, contactNumber: value });
    
    // Clear error when user starts typing
    if (errors.contactNumber) {
      setErrors({ ...errors, contactNumber: '' });
    }
  };

  const handlePregnancyStageChange = (value: string) => {
    setFormData({ ...formData, pregnancyStage: value });
    
    // Clear error when user selects an option
    if (errors.pregnancyStage) {
      setErrors({ ...errors, pregnancyStage: '' });
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center overflow-x-hidden bg-gray-50 p-4 sm:p-6">
      <div className="w-full min-w-0 max-w-md">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 bg-edmingle-primary rounded-full flex items-center justify-center">
              <User className="w-8 h-8 text-white" />
            </div>
          </div>
          <h1 className="text-2xl font-bold text-gray-800 mb-2 sm:text-3xl">Complete Your Profile</h1>
          <p className="text-gray-600">
            {fromGoogleSignup && !fromOTPVerification
              ? 'Please provide your phone number and pregnancy information to continue'
              : 'Please provide your pregnancy information to continue'
            }
          </p>
          {email && (
            <p className="text-sm text-gray-500 mt-2">
              Logged in as: <span className="font-medium">{email}</span>
            </p>
          )}
        </div>

        <Card className="shadow-lg border-0">
          <CardHeader>
            <CardTitle className="text-xl">Required Information</CardTitle>
            <CardDescription>
              {fromGoogleSignup 
                ? `Welcome ${firstName}! Just a few more details to complete your profile.`
                : 'This information helps us personalize your learning experience'
              }
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Contact Number Field - Only for Google signup users not coming from OTP verification */}
              {fromGoogleSignup && !fromOTPVerification && (
                <div className="space-y-2">
                  <Label htmlFor="contactNumber" className="flex items-center gap-2">
                    <Phone className="w-4 h-4" />
                    WhatsApp Number
                    <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="contactNumber"
                    type="tel"
                    placeholder="Enter your contact number"
                    value={formData.contactNumber}
                    onChange={handleContactNumberChange}
                    className={errors.contactNumber ? 'border-red-500' : ''}
                    required
                  />
                  {errors.contactNumber && (
                    <p className="text-sm text-red-500">{errors.contactNumber}</p>
                  )}
                </div>
              )}

              {/* Pregnancy Stage Field */}
              <div className="space-y-2">
                <Label htmlFor="pregnancyStage" className="flex items-center gap-2">
                  <Baby className="w-4 h-4" />
                  Pregnancy Stage
                  <span className="text-red-500">*</span>
                </Label>
                <Select 
                  value={formData.pregnancyStage} 
                  onValueChange={handlePregnancyStageChange}
                  required
                >
                  <SelectTrigger className={errors.pregnancyStage ? 'border-red-500' : ''}>
                    <SelectValue placeholder="Select your pregnancy stage" />
                  </SelectTrigger>
                  <SelectContent>
                    {pregnancyStageOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.pregnancyStage && (
                  <p className="text-sm text-red-500">{errors.pregnancyStage}</p>
                )}
              </div>

              {/* Trimester Field - Only shown when Pregnant is selected */}
              {formData.pregnancyStage === 'Pregnant' && (
                <div className="space-y-2">
                  <Label htmlFor="trimester" className="flex items-center gap-2">
                    <Baby className="w-4 h-4" />
                    Trimester
                    <span className="text-red-500">*</span>
                  </Label>
                  <Select 
                    value={trimester} 
                    onValueChange={setTrimester}
                    required
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select your trimester" />
                    </SelectTrigger>
                    <SelectContent>
                      {trimesterOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Due Date Field - Only shown when Pregnant is selected */}
              {formData.pregnancyStage === 'Pregnant' && (
                <div className="space-y-2">
                  <Label htmlFor="dueDate" className="flex items-center gap-2">
                    <Baby className="w-4 h-4" />
                    Expected due date
                    <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="dueDate"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    required
                  />
                </div>
              )}

              {/* Current Pregnancy Week - Only shown when Pregnant (optional) */}
              {formData.pregnancyStage === 'Pregnant' && (
                <div className="space-y-2">
                  <Label htmlFor="currentPregnancyWeek" className="flex items-center gap-2">
                    <Baby className="w-4 h-4" />
                    Current pregnancy week <span className="text-gray-400">(optional)</span>
                  </Label>
                  <Input
                    id="currentPregnancyWeek"
                    type="number"
                    min={1}
                    max={42}
                    placeholder="e.g. 24"
                    value={currentPregnancyWeek}
                    onChange={(e) => setCurrentPregnancyWeek(e.target.value)}
                  />
                </div>
              )}

              {/* Address */}
              <div className="space-y-2">
                <Label htmlFor="address" className="flex items-center gap-2">
                  Address <span className="text-red-500">*</span>
                </Label>
                <Textarea
                  id="address"
                  rows={2}
                  placeholder="House / street / city / state"
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    if (errors.address) setErrors({ ...errors, address: '' });
                  }}
                  required
                  className={`min-h-[64px] resize-none ${errors.address ? 'border-red-500' : ''}`}
                />
                {errors.address && (
                  <p className="text-sm text-red-500">{errors.address}</p>
                )}
              </div>

              {/* Pincode */}
              <div className="space-y-2">
                <Label htmlFor="pincode" className="flex items-center gap-2">
                  Pincode <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="pincode"
                  type="text"
                  inputMode="numeric"
                  placeholder="e.g. 560001"
                  value={pincode}
                  onChange={(e) => {
                    setPincode(e.target.value);
                    if (errors.pincode) setErrors({ ...errors, pincode: '' });
                  }}
                  required
                  className={errors.pincode ? 'border-red-500' : ''}
                />
                {errors.pincode && (
                  <p className="text-sm text-red-500">{errors.pincode}</p>
                )}
              </div>

              {/* Medical conditions (optional) */}
              <div className="space-y-2">
                <Label htmlFor="medicalConditions" className="flex items-center gap-2">
                  Medical conditions <span className="text-gray-400">(if any)</span>
                </Label>
                <Textarea
                  id="medicalConditions"
                  rows={2}
                  placeholder="Any medical conditions we should know about"
                  value={medicalConditions}
                  onChange={(e) => setMedicalConditions(e.target.value)}
                  className="min-h-[64px] resize-none"
                />
              </div>

              {/* Work profession (optional) */}
              <div className="space-y-2">
                <Label htmlFor="workProfession" className="flex items-center gap-2">
                  Work profession <span className="text-gray-400">(optional)</span>
                </Label>
                <Input
                  id="workProfession"
                  type="text"
                  placeholder="e.g. Software Engineer"
                  value={workProfession}
                  onChange={(e) => setWorkProfession(e.target.value)}
                />
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-edmingle-primary hover:bg-edmingle-dark"
              >
                {loading ? 'Saving...' : 'Complete Profile'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-gray-500 mt-6">
          {fromGoogleSignup
            ? 'This information is required to access your dashboard and personalized content.'
            : 'This information helps us personalize your learning experience. You\'ll need to login after completing this step.'
          }
        </p>
      </div>
    </div>
  );
};

export default MandatoryInfoPage;
