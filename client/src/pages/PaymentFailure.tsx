import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { XCircle, AlertCircle } from 'lucide-react';
import { Progress } from '@/components/ui/progress';

const PaymentFailure = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [countdown, setCountdown] = useState(5);
  
  const orderId = searchParams.get('order_id');
  const reason = searchParams.get('reason');
  const amount = searchParams.get('amount');
  const courseName = searchParams.get('course_name');

  useEffect(() => {
    // Countdown timer
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          navigate('/');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [navigate]);

  const progressValue = ((5 - countdown) / 5) * 100;

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <Card className="max-w-md w-full">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 w-16 h-16 bg-red-100 rounded-full flex items-center justify-center">
            <XCircle className="w-10 h-10 text-red-600" />
          </div>
          <h1 className="text-2xl font-bold text-red-800">Payment Failed</h1>
          <CardDescription className="mt-2">
            Your payment could not be processed
          </CardDescription>
        </CardHeader>
        
        <CardContent className="space-y-6">
          {/* Failure Reason */}
          {reason && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-red-800">
                <p className="font-semibold mb-1">Reason for failure:</p>
                <p>{decodeURIComponent(reason)}</p>
              </div>
            </div>
          )}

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
                <span className="text-gray-600">Amount:</span>
                <span className="font-medium">₹{amount}</span>
              </div>
            )}
            
            {orderId && (
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Order ID:</span>
                <span className="font-mono text-xs">{orderId}</span>
              </div>
            )}
          </div>

          {/* Help Message */}
          <div className="text-center space-y-2">
            <p className="text-sm text-gray-600">
              Don't worry! No amount has been deducted from your account.
            </p>
            <p className="text-sm text-gray-500">
              You can try again or contact support if the issue persists.
            </p>
          </div>

          {/* Auto-redirect Progress */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600">Redirecting to home page in</span>
              <span className="font-semibold text-primary">{countdown}s</span>
            </div>
            <Progress value={progressValue} className="h-2" />
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            <button
              onClick={() => {
                // Try to go back, fallback to courses if no history
                if (window.history.length > 1) {
                  navigate(-1);
                } else {
                  navigate('/courses');
                }
              }}
              className="flex-1 bg-primary text-white py-2 px-4 rounded-lg hover:bg-primary/90 transition-colors"
            >
              Try Again
            </button>
            <button
              onClick={() => navigate('/')}
              className="flex-1 bg-gray-200 text-gray-800 py-2 px-4 rounded-lg hover:bg-gray-300 transition-colors"
            >
              Go to Home
            </button>
          </div>

          {/* Support Info */}
          <div className="text-center pt-2 border-t">
            <p className="text-xs text-gray-500">
              Need help? Contact support at{' '}
              <a href="mailto:support@yourlms.com" className="text-primary hover:underline">
                support@yourlms.com
              </a>
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default PaymentFailure;
