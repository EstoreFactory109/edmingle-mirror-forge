import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { User, Phone, Baby } from 'lucide-react';

const MandatoryInfoPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    contactNumber: '',
    pregnancyStage: ''
  });
  const [errors, setErrors] = useState({
    contactNumber: '',
    pregnancyStage: ''
  });

  // Check if user already has mandatory info
  useEffect(() => {
    const storedInfo = localStorage.getItem('mandatoryInfo');
    if (storedInfo) {
      const parsedInfo = JSON.parse(storedInfo);
      if (parsedInfo.userId === user?.id && parsedInfo.contactNumber && parsedInfo.pregnancyStage) {
        navigate('/student/dashboard');
      }
    }
  }, [user, navigate]);

  const pregnancyStageOptions = [
    { value: 'trying_to_conceive', label: 'Trying to Conceive' },
    { value: 'pregnant', label: 'Pregnant' },
    { value: 'first_trimester', label: '1st Trimester' },
    { value: 'second_trimester', label: '2nd Trimester' },
    { value: 'third_trimester', label: '3rd Trimester' },
    { value: 'after_birth', label: 'After birth' }
  ];

  const validateForm = () => {
    let isValid = true;
    const newErrors = { contactNumber: '', pregnancyStage: '' };

    // Validate contact number
    if (!formData.contactNumber.trim()) {
      newErrors.contactNumber = 'Contact number is required';
      isValid = false;
    } else if (!/^[0-9+\-\s()]+$/.test(formData.contactNumber)) {
      newErrors.contactNumber = 'Please enter a valid contact number';
      isValid = false;
    } else if (formData.contactNumber.replace(/[^0-9]/g, '').length < 10) {
      newErrors.contactNumber = 'Contact number must be at least 10 digits';
      isValid = false;
    }

    // Validate pregnancy stage
    if (!formData.pregnancyStage) {
      newErrors.pregnancyStage = 'Please select your pregnancy stage';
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

    try {
      setLoading(true);
      
      // Store the mandatory info in localStorage
      const mandatoryInfo = {
        userId: user?.id,
        contactNumber: formData.contactNumber,
        pregnancyStage: formData.pregnancyStage,
        completedAt: new Date().toISOString()
      };
      
      localStorage.setItem('mandatoryInfo', JSON.stringify(mandatoryInfo));
      
      toast.success('Information saved successfully!');
      navigate('/student/dashboard');
    } catch (error) {
      console.error('Error saving mandatory info:', error);
      toast.error('Failed to save information. Please try again.');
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
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 bg-edmingle-primary rounded-full flex items-center justify-center">
              <User className="w-8 h-8 text-white" />
            </div>
          </div>
          <h1 className="text-3xl font-bold text-gray-800 mb-2">Complete Your Profile</h1>
          <p className="text-gray-600">Please provide the following information to continue</p>
        </div>

        <Card className="shadow-lg border-0">
          <CardHeader>
            <CardTitle className="text-xl">Required Information</CardTitle>
            <CardDescription>
              This information helps us personalize your learning experience
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Contact Number Field */}
              <div className="space-y-2">
                <Label htmlFor="contactNumber" className="flex items-center gap-2">
                  <Phone className="w-4 h-4" />
                  Contact Number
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

              {/* Submit Button */}
              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-edmingle-primary hover:bg-edmingle-dark"
              >
                {loading ? 'Saving...' : 'Continue to Dashboard'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-gray-500 mt-6">
          This information is required to access your dashboard and personalized content
        </p>
      </div>
    </div>
  );
};

export default MandatoryInfoPage;
