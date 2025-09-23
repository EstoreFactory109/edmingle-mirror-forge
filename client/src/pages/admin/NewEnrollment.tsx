
import * as React from 'react';
import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Trash2, Plus } from 'lucide-react';

interface Course {
  id: string;
  title: string;
}

interface Batch {
  id: string;
  title: string;
  course_id: string;
}

interface LearnerFormData {
  name: string;
  email: string;
  mobile: string;
  password: string;
  regNo: string;
}

interface PricingPlan {
  id: string;
  name: string;
  price: number;
  course_id: string;
}

const NewEnrollment: React.FC = () => {
  const [activeTab, setActiveTab] = useState('bulk');
  const [registrationMode, setRegistrationMode] = useState<'upload' | 'manual'>('upload');
  const [learners, setLearners] = useState([
    { name: '', email: '', mobile: '', password: '', regNo: '' }
  ]);
  
  const [selectedBulkFile, setSelectedBulkFile] = useState<File | null>(null);
  const bulkFileInputRef = useRef<HTMLInputElement>(null);

  // Form state for enrollment
  const [courses, setCourses] = useState<Course[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [pricingPlans, setPricingPlans] = useState<PricingPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [selectedCurrency, setSelectedCurrency] = useState('INR');
  const [placeOfSupply, setPlaceOfSupply] = useState('');
  
  // State for single enrollment
  const [contactType, setContactType] = useState<'mobile' | 'email'>('mobile');
  const [contactValue, setContactValue] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  
  // Loading states
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [batchesLoading, setBatchesLoading] = useState(false);
  const [plansLoading, setPlansLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Fetch courses on component mount
  useEffect(() => {
    fetchCourses();
  }, []);

  // Fetch batches when course is selected
  useEffect(() => {
    if (selectedCourseId) {
      fetchBatches(selectedCourseId);
      fetchPricingPlans(selectedCourseId);
    } else {
      setBatches([]);
      setPricingPlans([]);
      setSelectedBatchId('');
      setSelectedPlanId('');
    }
  }, [selectedCourseId]);

  const fetchCourses = async () => {
    try {
      setCoursesLoading(true);
      const { data, error } = await supabase
        .from('courses')
        .select('id, title')
        .order('title');

      if (error) {
        console.error('Error fetching courses:', error);
        toast('Failed to load courses');
        return;
      }

      setCourses(data || []);
    } catch (error) {
      console.error('Unexpected error:', error);
    } finally {
      setCoursesLoading(false);
    }
  };

  const fetchBatches = async (courseId: string) => {
    try {
      setBatchesLoading(true);
      const { data, error } = await supabase
        .from('batches')
        .select('id, title, course_id')
        .eq('course_id', courseId)
        .order('title');

      if (error) {
        console.error('Error fetching batches:', error);
        toast('Failed to load batches');
        return;
      }

      setBatches(data || []);
    } catch (error) {
      console.error('Unexpected error:', error);
    } finally {
      setBatchesLoading(false);
    }
  };

  const fetchPricingPlans = async (courseId: string) => {
    try {
      setPlansLoading(true);
      const { data, error } = await supabase
        .from('pricing_plans')
        .select('id, name, price, course_id')
        .eq('course_id', courseId)
        .eq('is_active', true)
        .order('price');

      if (error) {
        console.error('Error fetching pricing plans:', error);
        toast('Failed to load pricing plans');
        return;
      }

      setPricingPlans(data || []);
      if (data && data.length > 0) {
        setSelectedPlanId(data[0].id);
      }
    } catch (error) {
      console.error('Unexpected error:', error);
    } finally {
      setPlansLoading(false);
    }
  };

  const addLearner = () => {
    setLearners([...learners, { name: '', email: '', mobile: '', password: '', regNo: '' }]);
  };

  const updateLearner = (idx: number, field: string, value: string) => {
    setLearners(learners.map((l, i) => i === idx ? { ...l, [field]: value } : l));
  };

  const removeLearner = (idx: number) => {
    setLearners(learners.filter((_, i) => i !== idx));
  };

  const handleBulkFileClick = () => {
    bulkFileInputRef.current?.click();
  };

  const handleBulkFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedBulkFile(e.target.files[0]);
    }
  };

  // Process bulk enrollment
  const handleBulkEnrollment = async () => {
    if (!selectedBulkFile) {
      toast('Please select a CSV file to upload');
      return;
    }

    if (!selectedCourseId || !selectedBatchId || !selectedPlanId) {
      toast('Please select course, batch, and pricing plan');
      return;
    }

    setSubmitting(true);
    try {
      toast('Bulk enrollment processing started. This might take a moment.');
      // In a real-world scenario, we would process the CSV file
      // and create users and enrollments based on the data
      
      // For this demo, we'll simulate a successful upload after a short delay
      setTimeout(() => {
        toast('Bulk enrollment processed successfully');
        setSelectedBulkFile(null);
        if (bulkFileInputRef.current) {
          bulkFileInputRef.current.value = '';
        }
      }, 2000);
    } catch (error) {
      console.error('Error processing bulk enrollment:', error);
      toast('Failed to process bulk enrollment');
    } finally {
      setSubmitting(false);
    }
  };

  // Create learner profiles manually
  const handleManualRegistration = async () => {
    if (!selectedCourseId || !selectedBatchId || !selectedPlanId) {
      toast('Please select course, batch, and pricing plan');
      return;
    }

    if (learners.some(l => !l.name || !l.email || !l.mobile)) {
      toast('Please fill in all required fields for all learners');
      return;
    }

    setSubmitting(true);
    try {
      toast('Processing manual registration. This might take a moment.');
      
      // Process each learner in the array
      for (const learner of learners) {
        // In a real implementation, we would:
        // 1. Create auth user
        // 2. Create enrollment with the selected batch and pricing plan

        // For now, we'll just simulate success
        console.log(`Registering learner: ${learner.name}`);
      }
      
      toast('Learners registered successfully');
      // Reset form
      setLearners([{ name: '', email: '', mobile: '', password: '', regNo: '' }]);
    } catch (error) {
      console.error('Error processing manual registration:', error);
      toast('Failed to register learners');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle single enrollment
  const handleSingleEnrollment = async () => {
    if (!selectedCourseId || !selectedBatchId || !selectedPlanId) {
      toast('Please select course, batch, and pricing plan');
      return;
    }

    if (!contactValue) {
      toast('Please enter a mobile number or email');
      return;
    }

    setSubmitting(true);
    try {
      const fullContact = contactType === 'mobile' ? `${countryCode}${contactValue}` : contactValue;
      toast(`Processing enrollment for ${fullContact}. This might take a moment.`);
      
      // In a real implementation, we would:
      // 1. Look up user by contact info
      // 2. Create enrollment with the selected batch and pricing plan
      
      // For now, we'll just simulate success
      setTimeout(() => {
        toast('Enrollment processed successfully');
        setContactValue('');
      }, 1500);
    } catch (error) {
      console.error('Error processing single enrollment:', error);
      toast('Failed to process enrollment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      {/* Header */}
      <div className="mb-2">
        <h1 className="text-2xl font-bold text-gray-900">New Enrollment</h1>
        <p className="text-gray-500 mt-1 text-base">
          Add and enroll learners manually or Import in Bulk with CSVs.
        </p>
      </div>
      
      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-6">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="bulk">Bulk Enrollment</TabsTrigger>
          <TabsTrigger value="single">Single Enrollment</TabsTrigger>
          <TabsTrigger value="registration">Learner Registration</TabsTrigger>
        </TabsList>
        
        {/* Common Course Selection Section */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 my-6">
          <div>
            <Label className="block text-sm font-medium text-gray-700 mb-1">Course <span className="text-red-500">*</span></Label>
            <Select 
              value={selectedCourseId} 
              onValueChange={setSelectedCourseId}
              disabled={coursesLoading}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select course" />
              </SelectTrigger>
              <SelectContent>
                {courses.map(course => (
                  <SelectItem key={course.id} value={course.id}>{course.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          
          <div>
            <Label className="block text-sm font-medium text-gray-700 mb-1">Batch</Label>
            <Select 
              value={selectedBatchId} 
              onValueChange={setSelectedBatchId}
              disabled={!selectedCourseId || batchesLoading}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select batch" />
              </SelectTrigger>
              <SelectContent>
                {batches.map(batch => (
                  <SelectItem key={batch.id} value={batch.id}>{batch.title}</SelectItem>
                ))}
                {batches.length === 0 && !batchesLoading && <SelectItem value="none" disabled>No batches available</SelectItem>}
              </SelectContent>
            </Select>
          </div>
          
          <div>
            <Label className="block text-sm font-medium text-gray-700 mb-1">Place of Supply</Label>
            <Select value={placeOfSupply} onValueChange={setPlaceOfSupply}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select place of supply" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="delhi">Delhi</SelectItem>
                <SelectItem value="mumbai">Mumbai</SelectItem>
                <SelectItem value="bangalore">Bangalore</SelectItem>
                <SelectItem value="hyderabad">Hyderabad</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div>
            <Label className="block text-sm font-medium text-gray-700 mb-1">Currency <span className="text-red-500">*</span></Label>
            <Select value={selectedCurrency} onValueChange={setSelectedCurrency}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select currency" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="INR">INR - Indian Rupee</SelectItem>
                <SelectItem value="USD">USD - US Dollar</SelectItem>
                <SelectItem value="EUR">EUR - Euro</SelectItem>
                <SelectItem value="GBP">GBP - British Pound</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div>
            <Label className="block text-sm font-medium text-gray-700 mb-1">Pricing Plan <span className="text-red-500">*</span></Label>
            <Select 
              value={selectedPlanId} 
              onValueChange={setSelectedPlanId}
              disabled={!selectedCourseId || plansLoading}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select template" />
              </SelectTrigger>
              <SelectContent>
                {pricingPlans.map(plan => (
                  <SelectItem key={plan.id} value={plan.id}>
                    {plan.name} - {selectedCurrency} {plan.price}
                  </SelectItem>
                ))}
                {pricingPlans.length === 0 && !plansLoading && <SelectItem value="none" disabled>No pricing plans available</SelectItem>}
              </SelectContent>
            </Select>
          </div>
        </div>
        
        {/* Bulk Enrollment Tab Content */}
        <TabsContent value="bulk" className="mt-6">
          {/* File Upload */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-gray-700">Upload file</label>
              <a href="#" className="text-blue-600 text-sm font-medium hover:underline">Download Sample File</a>
            </div>
            <input
              type="file"
              accept=".csv"
              ref={bulkFileInputRef}
              className="hidden"
              onChange={handleBulkFileChange}
            />
            <div
              className="border-2 border-dashed border-gray-200 rounded-lg flex flex-col items-center justify-center py-10 bg-gray-50 text-gray-400 text-center cursor-pointer hover:border-blue-400 transition"
              style={{ minHeight: 120 }}
              onClick={handleBulkFileClick}
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4a1 1 0 011-1h8a1 1 0 011 1v12m-4 4h-4a1 1 0 01-1-1v-4h6v4a1 1 0 01-1 1z" /></svg>
              <div className="font-medium">{selectedBulkFile ? selectedBulkFile.name : 'Upload a CSV file (.csv)'}</div>
              <div className="text-xs mt-1">Max. file size supported is 2MB</div>
            </div>
          </div>
          
          <Button 
            className="bg-blue-600 text-white px-6 py-2 rounded-md font-medium shadow hover:bg-blue-700 transition mb-8"
            onClick={handleBulkEnrollment}
            disabled={!selectedBulkFile || !selectedCourseId || !selectedBatchId || !selectedPlanId || submitting}
          >
            Add learners
          </Button>
          
          {/* Guidelines */}
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 text-sm text-gray-700">
            <div className="font-semibold mb-2">Guidelines to upload CSV files</div>
            <ul className="list-disc pl-5 space-y-1">
              <li><b>For Passwords</b><br />Minimum 4 characters required. Passwords can also be left blank. If so, an 8-character alphanumeric password will be auto-generated. (Users will be prompted to reset password after their first login)</li>
              <li><b>For Date Fields</b><br />Date should be in a format of dd-mm-yyyy</li>
              <li><b>For Dropdowns</b><br />Dropdowns are case sensitive. John Smith ≠ john smith</li>
              <li><b>For Custom Fields</b><br />Custom fields are the columns which are having #custom_ as a prefix to the custom field column name.<br />For eg. #custom_native language</li>
            </ul>
          </div>
        </TabsContent>
        
        {/* Single Enrollment Tab Content */}
        <TabsContent value="single" className="mt-6">
          <div className="mb-6">
            <div className="font-semibold text-lg text-gray-900 mb-4">Enter details</div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div>
                <Label className="block text-sm font-medium text-gray-700 mb-1">
                  Select email or mobile number <span className="text-red-500">*</span>
                </Label>
                <Select value={contactType} onValueChange={(value) => setContactType(value as 'mobile' | 'email')}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select contact type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mobile">Mobile</SelectItem>
                    <SelectItem value="email">Email</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              {contactType === 'mobile' ? (
                <div>
                  <Label className="block text-sm font-medium text-gray-700 mb-1">
                    Enter mobile number <span className="text-red-500">*</span>
                  </Label>
                  <div className="flex">
                    <Select value={countryCode} onValueChange={setCountryCode}>
                      <SelectTrigger className="w-16 flex-shrink-0 rounded-r-none">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="+91">+91</SelectItem>
                        <SelectItem value="+1">+1</SelectItem>
                        <SelectItem value="+44">+44</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input 
                      value={contactValue}
                      onChange={e => setContactValue(e.target.value)}
                      type="tel" 
                      className="flex-1 rounded-l-none" 
                      placeholder="Enter mobile number" 
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <Label className="block text-sm font-medium text-gray-700 mb-1">
                    Enter email <span className="text-red-500">*</span>
                  </Label>
                  <Input 
                    value={contactValue}
                    onChange={e => setContactValue(e.target.value)}
                    type="email" 
                    placeholder="Enter email address" 
                  />
                </div>
              )}
            </div>
            
            <Button 
              className="bg-blue-600 text-white px-6 py-2 rounded-md font-medium shadow hover:bg-blue-700 transition mt-6"
              onClick={handleSingleEnrollment}
              disabled={!contactValue || !selectedCourseId || !selectedBatchId || !selectedPlanId || submitting}
            >
              Enroll Learner
            </Button>
          </div>
        </TabsContent>
        
        {/* Learner Registration Tab Content */}
        <TabsContent value="registration" className="mt-6">
          <div className="mb-6">
            <div className="flex items-center justify-between mb-4">
              <div className="font-semibold text-lg text-gray-900">Learner Registration</div>
              
              <div className="flex items-center space-x-4">
                <div className="flex items-center space-x-2">
                  <input 
                    type="radio" 
                    id="mode-upload" 
                    name="reg-mode"
                    className="h-4 w-4 text-blue-600"
                    checked={registrationMode === 'upload'}
                    onChange={() => setRegistrationMode('upload')} 
                  />
                  <label htmlFor="mode-upload" className="text-sm text-gray-700">Upload CSV</label>
                </div>
                
                <div className="flex items-center space-x-2">
                  <input 
                    type="radio" 
                    id="mode-manual" 
                    name="reg-mode"
                    className="h-4 w-4 text-blue-600"
                    checked={registrationMode === 'manual'}
                    onChange={() => setRegistrationMode('manual')} 
                  />
                  <label htmlFor="mode-manual" className="text-sm text-gray-700">Add Manually</label>
                </div>
              </div>
            </div>
            
            {registrationMode === 'upload' ? (
              <div className="mb-6">
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">Upload file</label>
                  <a href="#" className="text-blue-600 text-sm font-medium hover:underline">Download Sample File</a>
                </div>
                <input
                  type="file"
                  accept=".csv"
                  ref={bulkFileInputRef}
                  className="hidden"
                  onChange={handleBulkFileChange}
                />
                <div
                  className="border-2 border-dashed border-gray-200 rounded-lg flex flex-col items-center justify-center py-10 bg-gray-50 text-gray-400 text-center cursor-pointer hover:border-blue-400 transition"
                  style={{ minHeight: 120 }}
                  onClick={handleBulkFileClick}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4a1 1 0 011-1h8a1 1 0 011 1v12m-4 4h-4a1 1 0 01-1-1v-4h6v4a1 1 0 01-1 1z" /></svg>
                  <div className="font-medium">{selectedBulkFile ? selectedBulkFile.name : 'Upload a CSV file (.csv)'}</div>
                  <div className="text-xs mt-1">Max. file size supported is 2MB</div>
                </div>
                
                <Button 
                  className="bg-blue-600 text-white px-6 py-2 rounded-md font-medium shadow hover:bg-blue-700 transition mt-6"
                  onClick={handleBulkEnrollment}
                  disabled={!selectedBulkFile || !selectedCourseId || !selectedBatchId || !selectedPlanId || submitting}
                >
                  Register Learners
                </Button>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <p className="text-sm text-gray-600 mb-4">You can add multiple learners at once. All learners will be enrolled in the selected course and batch.</p>
                  
                  {learners.map((learner, idx) => (
                    <div key={idx} className="border border-gray-200 rounded-md p-4 mb-4 bg-white">
                      <div className="flex justify-between items-center mb-4">
                        <h3 className="font-medium text-gray-900">Learner #{idx + 1}</h3>
                        {idx > 0 && (
                          <button 
                            onClick={() => removeLearner(idx)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor={`name-${idx}`} className="text-sm font-medium text-gray-700">Full Name <span className="text-red-500">*</span></Label>
                          <Input 
                            id={`name-${idx}`}
                            value={learner.name}
                            onChange={e => updateLearner(idx, 'name', e.target.value)}
                            placeholder="Enter full name"
                            required
                          />
                        </div>
                        
                        <div>
                          <Label htmlFor={`email-${idx}`} className="text-sm font-medium text-gray-700">Email <span className="text-red-500">*</span></Label>
                          <Input 
                            id={`email-${idx}`}
                            type="email"
                            value={learner.email}
                            onChange={e => updateLearner(idx, 'email', e.target.value)}
                            placeholder="Enter email address"
                            required
                          />
                        </div>
                        
                        <div>
                          <Label htmlFor={`mobile-${idx}`} className="text-sm font-medium text-gray-700">Mobile Number <span className="text-red-500">*</span></Label>
                          <Input 
                            id={`mobile-${idx}`}
                            value={learner.mobile}
                            onChange={e => updateLearner(idx, 'mobile', e.target.value)}
                            placeholder="Enter mobile number"
                            required
                          />
                        </div>
                        
                        <div>
                          <Label htmlFor={`password-${idx}`} className="text-sm font-medium text-gray-700">Password</Label>
                          <Input 
                            id={`password-${idx}`}
                            type="password"
                            value={learner.password}
                            onChange={e => updateLearner(idx, 'password', e.target.value)}
                            placeholder="Leave blank for auto-generation"
                          />
                        </div>
                        
                        <div>
                          <Label htmlFor={`regNo-${idx}`} className="text-sm font-medium text-gray-700">Registration Number</Label>
                          <Input 
                            id={`regNo-${idx}`}
                            value={learner.regNo}
                            onChange={e => updateLearner(idx, 'regNo', e.target.value)}
                            placeholder="Optional"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                  
                  <Button 
                    variant="outline" 
                    onClick={addLearner}
                    className="w-full flex items-center justify-center mt-2"
                  >
                    <Plus className="h-4 w-4 mr-2" /> Add Another Learner
                  </Button>
                  
                  <Button 
                    className="bg-blue-600 text-white px-6 py-2 rounded-md font-medium shadow hover:bg-blue-700 transition mt-6 w-full"
                    onClick={handleManualRegistration}
                    disabled={!selectedCourseId || !selectedBatchId || !selectedPlanId || submitting}
                  >
                    Register & Enroll Learners
                  </Button>
                </div>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default NewEnrollment;
