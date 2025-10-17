import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, User, Mail, Phone, Calendar, BookOpen, CreditCard, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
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
  status: string;
  verified: boolean;
  created_at: string;
  updated_at: string;
}

interface Enrollment {
  _id: string;
  course_id: {
    _id: string;
    title: string;
    description: string;
    image_url?: string;
  };
  pricing_plan_id?: {
    _id: string;
    name: string;
    price: number;
  };
  status: string;
  payment_status: string;
  created_at: string;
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

  useEffect(() => {
    if (id) {
      fetchLearnerDetails();
    }
  }, [id]);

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
        setEnrollments(enrollmentsData.data?.enrollments || []);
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
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                Personal Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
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
                <p className="capitalize">{learner.pregnancy_stage}</p>
                {learner.trimester && (
                  <p className="text-sm text-gray-600">Trimester: {learner.trimester}</p>
                )}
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
                  <p>{formatDate(learner.created_at)}</p>
                </div>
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
                <div className="space-y-4">
                  {enrollments.map((enrollment) => (
                    <div key={enrollment._id} className="border rounded-lg p-4">
                      <div className="flex justify-between items-start mb-2">
                        <h4 className="font-semibold text-lg">{enrollment.course_id.title}</h4>
                        <div className="flex gap-2">
                          <Badge className={getStatusColor(enrollment.status)}>
                            {enrollment.status}
                          </Badge>
                          <Badge className={getPaymentStatusColor(enrollment.payment_status)}>
                            {enrollment.payment_status}
                          </Badge>
                        </div>
                      </div>
                      <p className="text-gray-600 text-sm mb-2">{enrollment.course_id.description}</p>
                      {enrollment.pricing_plan_id && (
                        <p className="text-sm text-gray-500">
                          Plan: {enrollment.pricing_plan_id.name} - ₹{enrollment.pricing_plan_id.price}
                        </p>
                      )}
                      <p className="text-xs text-gray-400 mt-2">
                        Enrolled: {formatDate(enrollment.created_at)}
                      </p>
                    </div>
                  ))}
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
    </div>
  );
};

export default LearnerDetails;
