import { useState, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';

const VerifyForgotPasswordOtp = () => {
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [verified, setVerified] = useState(false);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const email = searchParams.get('email');
  const phone = searchParams.get('phone');

  useEffect(() => {
    if (!email || !phone) {
      toast.error('Email and phone number are required');
      navigate('/auth/forgot-password');
    }
  }, [email, phone, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!otp || otp.length !== 6) {
      toast.error('Please enter a valid 6-digit OTP');
      return;
    }

    if (!email) {
      toast.error('Email is required');
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.common.verifyForgotPasswordOtp}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          email: email,
          otp: otp,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(data.message || 'Invalid or expired OTP. Please try again.');
        return;
      }

      // Success. The server now returns a single-use reset token as proof this
      // OTP was verified; reset-password requires it. Held in sessionStorage
      // rather than the URL, so it does not land in browser history or get
      // shared when someone copies the address bar.
      setVerified(true);
      if (data?.data?.resetToken) {
        try {
          sessionStorage.setItem('pwdResetToken', data.data.resetToken);
        } catch {
          // Private mode can refuse storage; the reset step surfaces the error.
        }
      }
      toast.success('OTP verified successfully!');

      // Navigate to reset password page after 2 seconds
      setTimeout(() => {
        navigate(`/auth/reset-password?email=${encodeURIComponent(email || '')}`);
      }, 2000);
    } catch (error) {
      console.error('Error verifying OTP:', error);
      toast.error('An error occurred. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, '').slice(0, 6);
    setOtp(value);
  };

  if (verified) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Card className="w-full max-w-md">
          <CardHeader className="space-y-1 text-center">
            <div className="flex justify-center mb-4">
              <CheckCircle2 className="h-16 w-16 text-green-500" />
            </div>
            <CardTitle className="text-2xl">OTP Verified!</CardTitle>
            <CardDescription>
              Your OTP has been verified successfully. Redirecting to reset password...
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl text-center">Verify OTP</CardTitle>
          <CardDescription className="text-center">
            Enter the 6-digit OTP sent to your WhatsApp number
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="otp" className="text-sm font-medium">
                6-Digit OTP
              </label>
              <Input
                id="otp"
                type="text"
                inputMode="numeric"
                placeholder="000000"
                value={otp}
                onChange={handleOtpChange}
                required
                disabled={loading}
                maxLength={6}
                className="text-center text-2xl tracking-widest font-mono"
              />
              <p className="text-xs text-gray-500 text-center">
                Check your WhatsApp for the OTP
              </p>
            </div>
            <Button type="submit" className="w-full" disabled={loading || otp.length !== 6}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Verifying...
                </>
              ) : (
                'Verify OTP'
              )}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="flex flex-col space-y-4">
          <Link 
            to="/auth/forgot-password" 
            className="flex items-center justify-center text-sm text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Forgot Password
          </Link>
          <div className="text-sm text-gray-600 text-center">
            Didn't receive OTP?{' '}
            <button
              onClick={() => navigate(`/auth/forgot-password`)}
              className="text-blue-600 hover:underline"
            >
              Resend
            </button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
};

export default VerifyForgotPasswordOtp;

