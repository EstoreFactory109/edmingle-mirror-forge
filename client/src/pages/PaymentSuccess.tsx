import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { CheckCircle2 } from 'lucide-react';
import { Progress } from '@/components/ui/progress';

// Renewals reach this page as /payment/success/:id with no query string, so there
// is no courseId to send anyone to batch selection with. Falling back to "/" used
// to dump them on the login page ("/" redirects to /auth/login) right after a
// successful payment — their course list is the right landing spot, and it now
// carries the batch-selection CTA.
const FALLBACK_PATH = '/student/courses';

const PaymentSuccess = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [countdown, setCountdown] = useState(5);

  const orderId = searchParams.get('order_id');
  const paymentId = searchParams.get('payment_id');
  const amount = searchParams.get('amount');
  const courseName = searchParams.get('course_name');
  const courseId = searchParams.get('courseId');

  useEffect(() => {
    // Countdown timer - redirect to batch selection if courseId is available,
    // otherwise to the student's course list.
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (courseId) {
            const batchParams = new URLSearchParams({
              courseId: courseId
            });
            if (courseName) {
              batchParams.append('courseName', courseName);
            }
            navigate(`/batch-selection?${batchParams.toString()}`);
          } else {
            navigate(FALLBACK_PATH);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [navigate, courseId, courseName]);

  const progressValue = ((5 - countdown) / 5) * 100;

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <Card className="max-w-md w-full">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
            <CheckCircle2 className="w-10 h-10 text-green-600" />
          </div>
          <h1 className="text-2xl font-bold text-green-800">Payment Successful!</h1>
          <CardDescription className="mt-2">
            Your payment has been processed successfully
          </CardDescription>
        </CardHeader>
        
        <CardContent className="space-y-6">
          {/* Transaction Details */}
          <div className="bg-gray-50 rounded-lg p-4 space-y-2">
            <h3 className="font-semibold text-gray-700 mb-3">Transaction Details</h3>
            
            {courseName && (
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Course:</span>
                <span className="font-medium">{decodeURIComponent(courseName)}</span>
              </div>
            )}
            
            {amount && (
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Amount Paid:</span>
                <span className="font-medium">₹{amount}</span>
              </div>
            )}
            
            {paymentId && (
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Payment ID:</span>
                <span className="font-mono text-xs">{paymentId}</span>
              </div>
            )}
            
            {orderId && (
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Order ID:</span>
                <span className="font-mono text-xs">{orderId}</span>
              </div>
            )}
          </div>

          {/* Success Message */}
          <div className="text-center space-y-2">
            <p className="text-sm text-gray-600">
              You have been successfully enrolled in the course. You can now access all course content.
            </p>
            <p className="text-sm text-gray-500">
              A confirmation email has been sent to your registered email address.
            </p>
          </div>

          {/* Auto-redirect Progress */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600">
                {courseId ? 'Redirecting to batch selection in' : 'Redirecting to your courses in'}
              </span>
              <span className="font-semibold text-primary">{countdown}s</span>
            </div>
            <Progress value={progressValue} className="h-2" />
          </div>

          {/* Action Buttons. Without a courseId there is no batch to pick, so the
              course list is the only action — don't show it twice. */}
          <div className="flex gap-2">
            {courseId && (
              <button
                onClick={() => {
                  const batchParams = new URLSearchParams({
                    courseId: courseId
                  });
                  if (courseName) {
                    batchParams.append('courseName', courseName);
                  }
                  navigate(`/batch-selection?${batchParams.toString()}`);
                }}
                className="flex-1 bg-primary text-white py-2 px-4 rounded-lg hover:bg-primary/90 transition-colors"
              >
                Select Batch
              </button>
            )}
            <button
              onClick={() => navigate(FALLBACK_PATH)}
              className={`flex-1 py-2 px-4 rounded-lg transition-colors ${
                courseId
                  ? 'bg-gray-200 text-gray-800 hover:bg-gray-300'
                  : 'bg-primary text-white hover:bg-primary/90'
              }`}
            >
              My Courses
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default PaymentSuccess;
