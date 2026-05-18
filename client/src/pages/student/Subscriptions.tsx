
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '@/components/student/EmptyState';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { PaymentService, PaymentDetails } from '@/services/PaymentService';
import { toast } from 'sonner';
import { AlertCircle, Download, Calendar, CreditCard, CheckCircle, XCircle, Clock } from 'lucide-react';
import { API_BASE_URL } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';

interface EnrollmentData {
  id: string;
  course: {
    id: string;
    title: string;
    image_url: string;
  };
  batch: {
    id: string;
    title: string;
    start_date: string | null;
    end_date: string | null;
  };
  pricing_plan: {
    id: string;
    name: string;
    price: number;
    currency?: string;
  };
  status: string;
  payment_status: string;
  created_at: string;
}

interface PaymentHistoryData {
  _id: string;
  amount: number;
  currency: string;
  payment_method: string;
  status: string;
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  createdAt: string;
  enrollment_id?: {
    _id: string;
    course_id: {
      _id: string;
      title: string;
      description: string;
      image_url: string;
      category: {
        _id: string;
        name: string;
      };
    };
    pricing_plan_id: {
      _id: string;
      name: string;
      price: number;
      currency: string;
    };
    status: string;
    payment_status: string;
    createdAt: string;
  };
}

const Subscriptions = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [enrollments, setEnrollments] = useState<EnrollmentData[]>([]);
  const [paymentHistory, setPaymentHistory] = useState<PaymentHistoryData[]>([]);
  const [loading, setLoading] = useState(true);
  const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(false);
  const [processingPayment, setProcessingPayment] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      fetchEnrollments();
    } else {
      setLoading(false);
    }
  }, [user]);

  const fetchEnrollments = async () => {
    try {
      setLoading(true);
      console.log('Fetching enrollments from server...');
      
      const response = await fetch(`${API_BASE_URL}/student/enrolled-courses`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
      });

      if (response.ok) {
        const result = await response.json();
        console.log('Enrollments API response:', result);
        
        if (result.status === 200 && result.data) {
          const enrollments = result.data.enrollments || [];
          console.log('Found enrollments:', enrollments.length);
          
          // Format courses data to match the interface
          const formattedEnrollments = enrollments.map((enrollment: any) => {
            return {
              id: enrollment._id,
              course: {
                id: enrollment.course_id?._id || '',
                title: enrollment.course_id?.title || 'Untitled Course',
                image_url: enrollment.course_id?.image_url || '/placeholder.svg',
              },
              batch: {
                id: enrollment.batch_id?._id || '',
                title: enrollment.batch_id?.title || 'No Batch',
                start_date: enrollment.batch_id?.start_date || null,
                end_date: enrollment.batch_id?.end_date || null
              },
              pricing_plan: {
                id: enrollment.pricing_plan_id?._id || '',
                name: enrollment.pricing_plan_id?.name || 'Standard Plan',
                price: enrollment.pricing_plan_id?.price || 0,
                currency: enrollment.pricing_plan_id?.currency || 'INR'
              },
              status: enrollment.status,
              payment_status: enrollment.payment_status,
              created_at: enrollment.createdAt,
            };
          });
          
          console.log('Formatted enrollments:', formattedEnrollments);
          setEnrollments(formattedEnrollments);
        } else {
          console.log('No enrollments found');
          setEnrollments([]);
        }
      } else {
        console.error('Failed to fetch enrollments:', response.status);
        toast.error('Failed to load your subscriptions');
      }
    } catch (error) {
      console.error('Error fetching enrollments:', error);
      toast.error('An error occurred while loading your subscriptions');
    } finally {
      setLoading(false);
    }
  };

  const fetchPaymentHistory = async () => {
    try {
      setPaymentHistoryLoading(true);
      console.log('Fetching payment history from server...');
      
      const response = await fetch(`${API_BASE_URL}/student/payment-history`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
      });

      if (response.ok) {
        const result = await response.json();
        console.log('Payment history API response:', result);
        
        if (result.status === 200 && result.data) {
          const payments = result.data.payments || [];
          console.log('Found payments:', payments.length);
          setPaymentHistory(payments);
        } else {
          console.log('No payment history found');
          setPaymentHistory([]);
        }
      } else {
        console.error('Failed to fetch payment history:', response.status);
        toast.error('Failed to load payment history');
      }
    } catch (error) {
      console.error('Error fetching payment history:', error);
      toast.error('An error occurred while loading payment history');
    } finally {
      setPaymentHistoryLoading(false);
    }
  };

  const handleCompletePayment = async (enrollment: EnrollmentData) => {
    if (!user || !user.email) {
      toast.error("User information not available");
      return;
    }

    try {
      setProcessingPayment(enrollment.id);

      // Check Razorpay configuration
      const razorpayConfig = await PaymentService.getRazorpayConfig();
      if (!razorpayConfig || !razorpayConfig.active) {
        toast.error("Payment processing is not available. Please try again later or contact support.");
        return;
      }
      
      // Get user profile details from server
      const profileResponse = await fetch(`${API_BASE_URL}/student/profile`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
      });

      let profileData = null;
      if (profileResponse.ok) {
        const profileResult = await profileResponse.json();
        if (profileResult.status === 200 && profileResult.data) {
          profileData = profileResult.data;
        }
      }

      const paymentDetails: PaymentDetails = {
        enrollmentId: enrollment.id,
        amount: enrollment.pricing_plan.price,
        currency: enrollment.pricing_plan.currency || 'INR',
        courseName: enrollment.course.title,
        courseId: enrollment.course.id,
        name: profileData ? `${profileData.first_name} ${profileData.last_name}` : user.email,
        email: user.email,
        contactNumber: profileData?.phone || '',
        pricingPlanId: enrollment.pricing_plan.id,
        batchId: enrollment.batch.id,
        userId: user.id
      };

      const success = await PaymentService.processPayment(paymentDetails);
      if (success) {
        toast.success("Payment completed successfully!");
        fetchEnrollments();
        fetchPaymentHistory(); // Refresh payment history
      } else {
        toast.error("Payment was not completed");
      }
    } catch (error) {
      console.error('Error processing payment:', error);
      toast.error("An error occurred while processing payment");
    } finally {
      setProcessingPayment(null);
    }
  };

  const handleDownloadInvoice = (payment: PaymentHistoryData) => {
    // For now, just show a toast - this would be implemented later
    toast.info("Invoice download feature coming soon!");
    console.log('Download invoice for payment:', payment._id);
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'failed':
        return <XCircle className="h-4 w-4 text-red-500" />;
      case 'pending':
        return <Clock className="h-4 w-4 text-yellow-500" />;
      case 'refunded':
        return <XCircle className="h-4 w-4 text-gray-500" />;
      default:
        return <Clock className="h-4 w-4 text-gray-500" />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed':
        return <Badge className="bg-green-100 text-green-800">Completed</Badge>;
      case 'failed':
        return <Badge className="bg-red-100 text-red-800">Failed</Badge>;
      case 'pending':
        return <Badge className="bg-yellow-100 text-yellow-800">Pending</Badge>;
      case 'refunded':
        return <Badge className="bg-gray-100 text-gray-800">Refunded</Badge>;
      default:
        return <Badge className="bg-gray-100 text-gray-800">{status}</Badge>;
    }
  };

  const handleViewCourse = (courseId: string) => {
    navigate(`/course/${courseId}`);
  };

  if (loading) {
    return <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">Loading...</div>;
  }

  return (
    <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
      <h1 className="text-2xl font-bold mb-6 text-gray-800">Subscriptions & Payments</h1>
      
      <Tabs defaultValue="subscriptions" className="w-full">
        <TabsList className="mb-6 w-full flex-nowrap overflow-x-auto">
          <TabsTrigger value="subscriptions">My Subscriptions</TabsTrigger>
          <TabsTrigger value="payments" onClick={fetchPaymentHistory}>Payment History</TabsTrigger>
        </TabsList>
        
        <TabsContent value="subscriptions">
          {!enrollments.length ? (
            <EmptyState 
              image="/lovable-uploads/53f8a9f6-9c22-4215-9f4d-ad6105a9e614.png"
              title="No Active Subscriptions"
              message="You don't have any active subscriptions at the moment."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {enrollments.map((enrollment) => (
                <Card key={enrollment.id} className="overflow-hidden">
                  <div className="h-40 overflow-hidden">
                    <img 
                      src={enrollment.course.image_url} 
                      alt={enrollment.course.title} 
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">{enrollment.course.title}</CardTitle>
                    <CardDescription>{enrollment.batch.title}</CardDescription>
                  </CardHeader>
                  <CardContent className="pb-3">
                    <div className="flex justify-between text-sm text-gray-500 mb-1">
                      <span>Status</span>
                      <span className={
                        enrollment.status === 'active' 
                          ? 'text-green-600 font-medium' 
                          : 'text-gray-600'
                      }>
                        {enrollment.status.charAt(0).toUpperCase() + enrollment.status.slice(1)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm text-gray-500 mb-1">
                      <span>Payment</span>
                      <span className={
                        enrollment.payment_status === 'paid' 
                          ? 'text-green-600 font-medium'
                          : enrollment.payment_status === 'pending' 
                            ? 'text-orange-600 font-medium'
                            : 'text-red-600 font-medium'
                      }>
                        {enrollment.payment_status.charAt(0).toUpperCase() + enrollment.payment_status.slice(1)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm text-gray-500 mb-1">
                      <span>Plan</span>
                      <span className="font-medium">
                        {enrollment.pricing_plan.name} ({enrollment.pricing_plan.currency || '₹'}{enrollment.pricing_plan.price})
                      </span>
                    </div>
                    {enrollment.batch.start_date && enrollment.batch.end_date && (
                      <div className="flex justify-between text-sm text-gray-500">
                        <span>Validity</span>
                        <span>
                          {new Date(enrollment.batch.start_date).toLocaleDateString()} - {new Date(enrollment.batch.end_date).toLocaleDateString()}
                        </span>
                      </div>
                    )}
                    
                    {enrollment.payment_status === 'pending' && (
                      <div className="mt-3 p-2 bg-yellow-50 border border-yellow-200 rounded-md flex items-start">
                        <AlertCircle className="text-yellow-500 mr-2 shrink-0 h-4 w-4 mt-0.5" />
                        <p className="text-xs text-yellow-700">
                          Payment required to access course content. Please complete your payment below.
                        </p>
                      </div>
                    )}
                  </CardContent>
                  <CardFooter className="pt-0">
                    {enrollment.payment_status === 'pending' && (
                      <Button 
                        className="w-full bg-edmingle-primary hover:bg-edmingle-primary/90"
                        onClick={() => handleCompletePayment(enrollment)}
                        disabled={processingPayment === enrollment.id}
                      >
                        {processingPayment === enrollment.id ? 'Processing...' : 'Complete Payment'}
                      </Button>
                    )}
                    {enrollment.payment_status === 'paid' && (
                      <Button 
                        className="w-full" 
                        variant="outline"
                        onClick={() => handleViewCourse(enrollment.course.id)}
                      >
                        View Course
                      </Button>
                    )}
                  </CardFooter>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
        
        <TabsContent value="payments">
          {paymentHistoryLoading ? (
            <div className="flex justify-center items-center h-32">
              <div className="text-gray-500">Loading payment history...</div>
            </div>
          ) : !paymentHistory.length ? (
            <EmptyState 
              image="/lovable-uploads/53f8a9f6-9c22-4215-9f4d-ad6105a9e614.png"
              title="No Payment History"
              message="You haven't made any payments yet."
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5" />
                  Payment History
                </CardTitle>
                <CardDescription>
                  View all your payment transactions and download invoices
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="w-full overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Course</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Transaction ID</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paymentHistory.map((payment) => (
                      <TableRow key={payment._id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-gray-400" />
                            {new Date(payment.createdAt).toLocaleDateString()}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div>
                            <div className="font-medium">
                              {payment.enrollment_id?.course_id?.title || 'Unknown Course'}
                            </div>
                            <div className="text-sm text-gray-500">
                              {payment.enrollment_id?.pricing_plan_id?.name || 'Standard Plan'}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">
                            {payment.currency} {payment.amount.toFixed(2)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize">
                            {payment.payment_method}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {getStatusIcon(payment.status)}
                            {getStatusBadge(payment.status)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-sm text-gray-500 font-mono">
                            {payment.razorpay_payment_id || payment._id.slice(-8)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDownloadInvoice(payment)}
                            className="flex items-center gap-1"
                          >
                            <Download className="h-3 w-3" />
                            Invoice
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Subscriptions;
