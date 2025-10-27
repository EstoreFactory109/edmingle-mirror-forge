import React, { useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CheckCircle, Home, BookOpen } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import confetti from 'canvas-confetti';

export default function PaymentSuccess() {
  const { id } = useParams(); // paymentId from server
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    // Trigger confetti animation on success
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#2563eb', '#3b82f6', '#93c5fd']
    });
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        <Card className="shadow-lg border-0">
          <CardContent className="pt-8 pb-8 text-center">
            <div className="mb-6">
              <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle className="w-12 h-12 text-green-600" />
              </div>
              <h1 className="text-2xl font-bold text-gray-800 mb-2">Payment Successful!</h1>
              <p className="text-gray-600 mb-4">
                Your payment has been processed successfully.
              </p>
              <p className="text-sm text-gray-500">
                Transaction ID: {id}
              </p>
            </div>

            <div className="space-y-3">
              <Button
                onClick={() => navigate('/student/courses')}
                className="w-full bg-edmingle-primary hover:bg-edmingle-dark"
                size="lg"
              >
                <BookOpen className="w-5 h-5 mr-2" />
                Go to My Courses
              </Button>
              
              <Button
                onClick={() => navigate('/student/dashboard')}
                variant="outline"
                className="w-full"
                size="lg"
              >
                <Home className="w-5 h-5 mr-2" />
                Go to Dashboard
              </Button>
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-gray-500 mt-6">
          A confirmation email has been sent to {user?.email}
        </p>
      </div>
    </div>
  );
}
