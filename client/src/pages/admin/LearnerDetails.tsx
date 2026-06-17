import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, User, Mail, Phone, Calendar, BookOpen, CreditCard, AlertCircle, Clock, KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';

interface LearnerDetails {
  _id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  role: string;
  pregnancy_stage: string;
  trimester?: string;
  due_date?: string | null;
  current_pregnancy_week?: number | null;
  address?: string;
  pincode?: string;
  medical_conditions?: string;
  work_profession?: string;
  status: string;
  verified: boolean;
  created_at?: string;
  createdAt?: string;
  updated_at?: string;
  updatedAt?: string;
}

interface BatchSchedule {
  _id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
}

interface Enrollment {
  _id: string;
  course_id: {
    _id: string;
    title: string;
    description: string;
    image_url?: string;
  };
  batch_id?: {
    _id: string;
    title: string;
    start_date?: string;
    end_date?: string;
  };
  pricing_plan_id?: {
    _id: string;
    name: string;
    price: number;
  };
  status: string;
  payment_status: string;
  created_at: string;
  schedules?: BatchSchedule[];
}

interface Payment {
  _id: string;
  amount: number;
  currency: string;
  payment_method: string;
  status: string;
  razorpay_payment_id?: string;
  created_at: string;
}

const LearnerDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [learner, setLearner] = useState<LearnerDetails | null>(null);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedCourses, setExpandedCourses] = useState<Set<string>>(new Set());
  const [expandedBatches, setExpandedBatches] = useState<Set<string>>(new Set());

  // Admin edit state for the learner's personal details.
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const emptyForm = {
    first_name: '', last_name: '', phone: '', pregnancy_stage: '',
    trimester: '', due_date: '', current_pregnancy_week: '',
    address: '', pincode: '', medical_conditions: '', work_profession: '',
  };
  const [form, setForm] = useState<Record<string, string>>(emptyForm);
  const setField = (name: string, value: string) =>
    setForm((prev) => ({ ...prev, [name]: value }));

  const syncFormFromLearner = (l: LearnerDetails | null) => {
    if (!l) return;
    setForm({
      first_name: l.first_name || '',
      last_name: l.last_name || '',
      phone: l.phone || '',
      pregnancy_stage: l.pregnancy_stage || '',
      trimester: l.trimester || '',
      due_date: l.due_date ? String(l.due_date).slice(0, 10) : '',
      current_pregnancy_week: l.current_pregnancy_week != null ? String(l.current_pregnancy_week) : '',
      address: l.address || '',
      pincode: l.pincode || '',
      medical_conditions: l.medical_conditions || '',
      work_profession: l.work_profession || '',
    });
  };

  useEffect(() => {
    if (id) {
      fetchLearnerDetails();
    }
  }, [id]);

  // Keep the edit form in sync whenever the learner data loads/changes.
  useEffect(() => {
    syncFormFromLearner(learner);
  }, [learner]);

  const getToken = () => {
    const storedUser = localStorage.getItem('user');
    if (!storedUser) return null;
    try { return JSON.parse(storedUser).accessToken; } catch { return null; }
  };

  const handleSaveDetails = async () => {
    if (!id) return;
    setIsSaving(true);
    try {
      const isPregnant = form.pregnancy_stage === 'Pregnant';
      const updateData: Record<string, unknown> = {
        first_name: form.first_name,
        last_name: form.last_name,
        phone: form.phone,
        pregnancy_stage: form.pregnancy_stage,
        address: form.address || '',
        pincode: form.pincode || '',
        medical_conditions: form.medical_conditions || '',
        work_profession: form.work_profession || '',
      };
      if (isPregnant) {
        if (form.trimester) updateData.trimester = form.trimester;
        if (form.due_date) updateData.due_date = form.due_date;
        if (form.current_pregnancy_week) updateData.current_pregnancy_week = Number(form.current_pregnancy_week);
      } else {
        updateData.trimester = null;
        updateData.due_date = null;
        updateData.current_pregnancy_week = null;
      }

      const token = getToken();
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.student.updateById}/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        credentials: 'include',
        body: JSON.stringify(updateData),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Failed to update learner details');
      }
      setLearner(data.data);
      setIsEditing(false);
      toast.success('Learner details updated successfully');
    } catch (err) {
      console.error('Error updating learner details:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to update learner details');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelEdit = () => {
    syncFormFromLearner(learner);
    setIsEditing(false);
  };

  // Admin password reset state.
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isPwDialogOpen, setIsPwDialogOpen] = useState(false);
  const [isResettingPw, setIsResettingPw] = useState(false);

  // Called when the admin clicks "Update Password" — validates, then opens the
  // confirmation dialog. The actual update only happens on Confirm.
  const handleRequestPasswordReset = () => {
    if (!newPassword) {
      toast.error('Please enter a new password');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error('Passwords do not match');
      return;
    }
    setIsPwDialogOpen(true);
  };

  const handleConfirmPasswordReset = async () => {
    if (!id) return;
    setIsResettingPw(true);
    try {
      const token = getToken();
      const response = await fetch(`${API_BASE_URL}/student/${id}/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        credentials: 'include',
        body: JSON.stringify({ newPassword }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Failed to update password');
      }
      toast.success("User's password updated successfully");
      setNewPassword('');
      setConfirmNewPassword('');
      setIsPwDialogOpen(false);
    } catch (err) {
      console.error('Error resetting password:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setIsResettingPw(false);
    }
  };

  const fetchLearnerDetails = async () => {
    try {
      setLoading(true);
      setError(null);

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

      // Fetch learner details
      const learnerResponse = await fetch(`${API_BASE_URL}${API_ENDPOINTS.student.getById}/${id}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include'
      });

      if (!learnerResponse.ok) {
        throw new Error('Failed to fetch learner details');
      }

      const learnerData = await learnerResponse.json();
      setLearner(learnerData.data);

      // Fetch learner enrollments
      const enrollmentsResponse = await fetch(`${API_BASE_URL}${API_ENDPOINTS.enrollment.getAll}?studentId=${id}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include'
      });

      if (enrollmentsResponse.ok) {
        const enrollmentsData = await enrollmentsResponse.json();
        console.log('Enrollments API response:', enrollmentsData);
        // Enrollments now come with batch_id and schedules already populated from the backend
        const enrollmentsList = enrollmentsData.data?.enrollments || enrollmentsData.data || [];
        console.log('Enrollments list:', enrollmentsList);
        setEnrollments(enrollmentsList);
      } else {
        console.error('Failed to fetch enrollments:', enrollmentsResponse.status);
      }

      // Fetch learner payments
      const paymentsResponse = await fetch(`${API_BASE_URL}${API_ENDPOINTS.payments.getAll}?studentId=${id}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include'
      });

      if (paymentsResponse.ok) {
        const paymentsData = await paymentsResponse.json();
        setPayments(paymentsData.data?.payments || []);
      }

    } catch (error) {
      console.error('Error fetching learner details:', error);
      setError(error instanceof Error ? error.message : 'Failed to fetch learner details');
      toast.error('Failed to load learner details');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getDayName = (dayOfWeek: number): string => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[dayOfWeek] || 'Unknown';
  };

  const toggleCourse = (enrollmentId: string) => {
    const newExpanded = new Set(expandedCourses);
    if (newExpanded.has(enrollmentId)) {
      newExpanded.delete(enrollmentId);
    } else {
      newExpanded.add(enrollmentId);
    }
    setExpandedCourses(newExpanded);
  };

  const toggleBatch = (enrollmentId: string) => {
    const newExpanded = new Set(expandedBatches);
    if (newExpanded.has(enrollmentId)) {
      newExpanded.delete(enrollmentId);
    } else {
      newExpanded.add(enrollmentId);
    }
    setExpandedBatches(newExpanded);
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'active':
      case 'enrolled':
      case 'completed':
        return 'bg-green-100 text-green-800';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'cancelled':
      case 'failed':
        return 'bg-red-100 text-red-800';
      case 'not-enrolled':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-blue-100 text-blue-800';
    }
  };

  const getPaymentStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'paid':
      case 'completed':
        return 'bg-green-100 text-green-800';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'failed':
      case 'cancelled':
        return 'bg-red-100 text-red-800';
      case 'refunded':
        return 'bg-purple-100 text-purple-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </div>
    );
  }

  if (error || !learner) {
    return (
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="text-center py-12">
          <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Error Loading Learner Details</h2>
          <p className="text-gray-600 mb-4">{error || 'Learner not found'}</p>
          <Button onClick={() => navigate('/admin/learners')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Learners
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      {/* Header */}
      <div className="mb-6">
        <Button
          variant="outline"
          onClick={() => navigate('/admin/learners')}
          className="mb-4"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Learners
        </Button>
        <h1 className="text-3xl font-bold text-gray-900">
          {learner.first_name} {learner.last_name}
        </h1>
        <p className="text-gray-500 mt-1">Learner Details</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Personal Information */}
        <div className="lg:col-span-1">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Personal Information
                </CardTitle>
                {!isEditing && (
                  <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
                    Edit
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {!isEditing ? (
                <>
                  <div>
                    <label className="text-sm font-medium text-gray-500">Full Name</label>
                    <p className="text-lg font-semibold">{learner.first_name} {learner.last_name}</p>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Email</label>
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-gray-400" />
                      <p>{learner.email}</p>
                    </div>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Phone</label>
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-gray-400" />
                      <p>{learner.phone}</p>
                    </div>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Pregnancy Stage</label>
                    <p className="capitalize">{learner.pregnancy_stage || '—'}</p>
                    {learner.trimester && (
                      <p className="text-sm text-gray-600">Trimester: {learner.trimester}</p>
                    )}
                    {learner.due_date && (
                      <p className="text-sm text-gray-600">Due date: {formatDate(String(learner.due_date))}</p>
                    )}
                    {learner.current_pregnancy_week != null && (
                      <p className="text-sm text-gray-600">Current week: {learner.current_pregnancy_week}</p>
                    )}
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Address</label>
                    <p>{learner.address || '—'}</p>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Pincode</label>
                    <p>{learner.pincode || '—'}</p>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Medical Conditions</label>
                    <p>{learner.medical_conditions || '—'}</p>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Work / Profession</label>
                    <p>{learner.work_profession || '—'}</p>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Status</label>
                    <Badge className={getStatusColor(learner.status)}>
                      {learner.status}
                    </Badge>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Verification</label>
                    <Badge className={learner.verified ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}>
                      {learner.verified ? 'Verified' : 'Not Verified'}
                    </Badge>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Member Since</label>
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-gray-400" />
                      <p>{formatDate(learner.createdAt || learner.created_at || new Date().toISOString())}</p>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm font-medium text-gray-500">First Name</label>
                      <input
                        type="text"
                        value={form.first_name}
                        onChange={(e) => setField('first_name', e.target.value)}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-500">Last Name</label>
                      <input
                        type="text"
                        value={form.last_name}
                        onChange={(e) => setField('last_name', e.target.value)}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Email</label>
                    <input
                      type="email"
                      value={learner.email}
                      disabled
                      className="flex h-10 w-full rounded-md border border-input bg-gray-50 px-3 py-2 text-sm"
                    />
                    <p className="text-xs text-gray-500 mt-1">Email cannot be changed</p>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Phone</label>
                    <input
                      type="text"
                      value={form.phone}
                      onChange={(e) => setField('phone', e.target.value)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Pregnancy Stage</label>
                    <select
                      value={form.pregnancy_stage}
                      onChange={(e) => setField('pregnancy_stage', e.target.value)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="">Select pregnancy stage</option>
                      <option value="Trying to Conceive">Trying to Conceive</option>
                      <option value="Pregnant">Pregnant</option>
                      <option value="After Birth">After Birth</option>
                    </select>
                  </div>

                  {form.pregnancy_stage === 'Pregnant' && (
                    <>
                      <div>
                        <label className="text-sm font-medium text-gray-500">Trimester</label>
                        <select
                          value={form.trimester}
                          onChange={(e) => setField('trimester', e.target.value)}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <option value="">Select trimester</option>
                          <option value="1st">First Trimester</option>
                          <option value="2nd">Second Trimester</option>
                          <option value="3rd">Third Trimester</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-500">Expected Due Date</label>
                        <input
                          type="date"
                          value={form.due_date}
                          onChange={(e) => setField('due_date', e.target.value)}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-500">Current Pregnancy Week</label>
                        <input
                          type="number"
                          min={1}
                          max={42}
                          placeholder="e.g. 24"
                          value={form.current_pregnancy_week}
                          onChange={(e) => setField('current_pregnancy_week', e.target.value)}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </div>
                    </>
                  )}

                  <div>
                    <label className="text-sm font-medium text-gray-500">Address</label>
                    <textarea
                      rows={2}
                      placeholder="House / street / city / state"
                      value={form.address}
                      onChange={(e) => setField('address', e.target.value)}
                      className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-h-[64px] resize-none"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Pincode</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="e.g. 560001"
                      value={form.pincode}
                      onChange={(e) => setField('pincode', e.target.value)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Medical Conditions <span className="text-gray-400">(optional)</span></label>
                    <textarea
                      rows={2}
                      placeholder="Any medical conditions we should know about"
                      value={form.medical_conditions}
                      onChange={(e) => setField('medical_conditions', e.target.value)}
                      className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-h-[64px] resize-none"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-500">Work / Profession <span className="text-gray-400">(optional)</span></label>
                    <input
                      type="text"
                      placeholder="e.g. Software Engineer"
                      value={form.work_profession}
                      onChange={(e) => setField('work_profession', e.target.value)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <Button variant="outline" size="sm" onClick={handleCancelEdit} disabled={isSaving}>
                      Cancel
                    </Button>
                    <Button size="sm" onClick={handleSaveDetails} disabled={isSaving}>
                      {isSaving ? 'Saving...' : 'Save Changes'}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Reset Password (admin) */}
          <Card className="mt-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-5 w-5" />
                Reset Password
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-gray-500">
                Set a new password for this user. They will be able to log in with it immediately.
              </p>
              <div>
                <label className="text-sm font-medium text-gray-500">New Password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-500">Confirm New Password</label>
                <input
                  type="password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter the password"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
              <div className="flex justify-end">
                <Button
                  size="sm"
                  onClick={handleRequestPasswordReset}
                  disabled={isResettingPw || !newPassword}
                >
                  Update Password
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Enrollments and Payments */}
        <div className="lg:col-span-2 space-y-6">
          {/* Enrollments */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="h-5 w-5" />
                Course Enrollments ({enrollments.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {enrollments.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <BookOpen className="h-12 w-12 mx-auto mb-4 text-gray-300" />
                  <p>No enrollments found</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {enrollments.map((enrollment: any) => {
                    // Handle both populated and string course_id
                    const courseTitle = enrollment.course_id?.title || 'Unknown Course';
                    // Handle both populated and string batch_id  
                    const batchTitle = enrollment.batch_id?.title || null;
                    const hasBatch = !!batchTitle;
                    const hasSchedules = enrollment.schedules && enrollment.schedules.length > 0;
                    const enrollmentId = enrollment._id;
                    const isCourseExpanded = expandedCourses.has(enrollmentId);
                    const isBatchExpanded = expandedBatches.has(enrollmentId);
                    
                    return (
                      <div key={enrollmentId} className="border rounded-lg overflow-hidden">
                        {/* Course Level */}
                        <button
                          onClick={() => toggleCourse(enrollmentId)}
                          className="w-full flex justify-between items-center p-4 hover:bg-gray-50 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <BookOpen className="h-5 w-5 text-gray-500" />
                            <h4 className="font-semibold text-lg text-left">{courseTitle}</h4>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="flex gap-2">
                              <Badge className={getStatusColor(enrollment.status || 'pending')}>
                                {enrollment.status || 'Pending'}
                              </Badge>
                              <Badge className={getPaymentStatusColor(enrollment.payment_status || 'pending')}>
                                {enrollment.payment_status || 'Pending'}
                              </Badge>
                            </div>
                            <svg
                              className={`h-5 w-5 text-gray-500 transition-transform ${isCourseExpanded ? 'rotate-180' : ''}`}
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                          </div>
                        </button>
                        
                        {/* Course Content */}
                        {isCourseExpanded && (
                          <div className="px-4 pb-4 space-y-3 border-t">
                            {/* Batch Level */}
                            {hasBatch ? (
                              <div className="border rounded-md">
                                <button
                                  onClick={() => toggleBatch(enrollmentId)}
                                  className="w-full flex justify-between items-center p-3 hover:bg-gray-50 transition-colors"
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm font-medium text-gray-700">Batch:</span>
                                    <span className="text-sm text-gray-900 font-semibold">{batchTitle}</span>
                                  </div>
                                  <svg
                                    className={`h-4 w-4 text-gray-500 transition-transform ${isBatchExpanded ? 'rotate-180' : ''}`}
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                  </svg>
                                </button>
                                
                                {/* Batch Content - Schedule Level */}
                                {isBatchExpanded && (
                                  <div className="px-3 pb-3 border-t">
                                    {hasSchedules ? (
                                      <div className="mt-2">
                                        <button className="w-full flex items-center gap-2 p-2 hover:bg-gray-50 rounded transition-colors">
                                          <Clock className="h-4 w-4 text-gray-500" />
                                          <span className="text-sm font-medium text-gray-700">Schedule</span>
                                        </button>
                                        <div className="space-y-1 pl-8 pt-2">
                                          {enrollment.schedules.map((schedule: BatchSchedule) => (
                                            <div key={schedule._id} className="text-sm text-gray-600">
                                              {getDayName(schedule.day_of_week)}: {schedule.start_time} - {schedule.end_time}
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="text-sm text-gray-500 pl-8 py-2">No schedule available</div>
                                    )}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="text-sm text-gray-500 py-2">No batch assigned</div>
                            )}
                            
                            {/* Additional Info */}
                            <div className="pt-2 border-t space-y-1">
                              {enrollment.pricing_plan_id && (
                                <p className="text-sm text-gray-500">
                                  Plan: {enrollment.pricing_plan_id.name} - ₹{enrollment.pricing_plan_id.price}
                                </p>
                              )}
                              <p className="text-xs text-gray-400">
                                Enrolled: {formatDate(enrollment.created_at || enrollment.createdAt)}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Payments */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="h-5 w-5" />
                Payment History ({payments.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {payments.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <CreditCard className="h-12 w-12 mx-auto mb-4 text-gray-300" />
                  <p>No payments found</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {payments.map((payment) => (
                    <div key={payment._id} className="border rounded-lg p-4">
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <h4 className="font-semibold">₹{payment.amount} {payment.currency}</h4>
                          <p className="text-sm text-gray-600 capitalize">
                            {payment.payment_method.replace('_', ' ')}
                          </p>
                        </div>
                        <Badge className={getPaymentStatusColor(payment.status)}>
                          {payment.status}
                        </Badge>
                      </div>
                      {payment.razorpay_payment_id && (
                        <p className="text-xs text-gray-500 font-mono">
                          ID: {payment.razorpay_payment_id}
                        </p>
                      )}
                      <p className="text-xs text-gray-400 mt-2">
                        {formatDate(payment.created_at)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Confirmation dialog for admin password reset */}
      <AlertDialog open={isPwDialogOpen} onOpenChange={setIsPwDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Update this user's password?</AlertDialogTitle>
            <AlertDialogDescription>
              You are about to set a new password for{' '}
              <span className="font-medium">
                {learner.first_name} {learner.last_name}
              </span>{' '}
              ({learner.email}). They will be able to log in with the new password immediately.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isResettingPw}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                // Prevent the dialog from auto-closing before the request resolves.
                e.preventDefault();
                handleConfirmPasswordReset();
              }}
              disabled={isResettingPw}
            >
              {isResettingPw ? 'Updating...' : 'Confirm'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default LearnerDetails;
