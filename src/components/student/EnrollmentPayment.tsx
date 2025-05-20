
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2 } from 'lucide-react';
import { PaymentService, PaymentDetails } from '@/services/PaymentService';
import { toast } from 'sonner';

interface EnrollmentPaymentProps {
  enrollmentId: string;
  amount: number;
  courseName: string;
  courseId: string;
  pricingPlanId: string;
  batchId?: string;
  userId?: string;
  studentName: string;
  studentEmail: string;
  studentPhone?: string;
  onSuccess?: () => void;
  onCancel?: () => void;
}

const EnrollmentPayment: React.FC<EnrollmentPaymentProps> = ({
  enrollmentId,
  amount,
  courseName,
  courseId,
  pricingPlanId,
  batchId,
  userId,
  studentName,
  studentEmail,
  studentPhone,
  onSuccess,
  onCancel
}) => {
  const [loading, setLoading] = useState(false);
  
  const handlePayment = async () => {
    try {
      setLoading(true);
      
      const paymentDetails: PaymentDetails = {
        enrollmentId,
        amount,
        currency: 'INR',
        courseName,
        courseId,
        name: studentName,
        email: studentEmail,
        contactNumber: studentPhone,
        pricingPlanId,
        batchId,
        userId
      };
      
      console.log('Processing payment with details:', paymentDetails);
      const result = await PaymentService.processPayment(paymentDetails);
      
      if (result) {
        toast.success('Payment successful! You are now enrolled in the course.');
        if (onSuccess) onSuccess();
      } else {
        toast.error('Payment was not completed.');
        if (onCancel) onCancel();
      }
    } catch (error) {
      console.error('Payment error:', error);
      toast.error('An error occurred during payment processing.');
    } finally {
      setLoading(false);
    }
  };
  
  return (
    <Card className="max-w-md mx-auto">
      <CardHeader>
        <CardTitle>Complete Your Enrollment</CardTitle>
        <CardDescription>
          You're almost done! Complete the payment to gain access to {courseName}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="flex justify-between">
            <span className="text-gray-600">Course:</span>
            <span className="font-medium">{courseName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">Student Name:</span>
            <span className="font-medium">{studentName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">Email:</span>
            <span className="font-medium">{studentEmail}</span>
          </div>
          <div className="flex justify-between border-t pt-4">
            <span className="text-gray-800 font-semibold">Total Amount:</span>
            <span className="text-xl font-bold">
              ₹{amount.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </CardContent>
      <CardFooter className="flex justify-between">
        <Button variant="outline" onClick={onCancel} disabled={loading}>
          Cancel
        </Button>
        <Button onClick={handlePayment} disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Processing...
            </>
          ) : (
            'Pay Now'
          )}
        </Button>
      </CardFooter>
    </Card>
  );
};

export default EnrollmentPayment;
