import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { useAppDispatch } from '@/store/hooks';
import { loginSuccess } from '@/store/slices/userSlice';
import { popReturnTo } from '@/lib/authReturnTo';

interface LocationState {
  email?: string;
  phone?: string;
  fromGoogleSignup?: boolean;
}

const OTPVerification = () => {
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  
  const state = location.state as LocationState;
  const email = state?.email;
  const phone = state?.phone;
  const fromGoogleSignup = state?.fromGoogleSignup;

  // Redirect if no email/phone provided
  useEffect(() => {
    if (!email || !phone) {
      toast.error('Missing required information. Please sign up again.');
      navigate('/auth/signup');
    } else {
      // Start countdown timer when page loads
      setCountdown(60);
    }
  }, [email, phone, navigate]);

  // Countdown timer for resend OTP
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!otp || otp.length !== 6) {
      toast.error('Please enter a valid 6-digit OTP');
      return;
    }

    setLoading(true);
    
    try {
      const response = await fetch(`${API_BASE_URL}/student/verify-phone-number`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          phone,
          otp,
        }),
      });

      const data = await response.json();
      console.log('OTP Verification Response:', { response: response.status, data });

      if (response.ok && response.status === 200) {
        toast.success('Phone number verified successfully!');
        
        // Store user data in Redux and localStorage (same as login flow)
        if (data.data) {
          const userData = {
            userId: data.data.userId || data.data.id,
            email: data.data.email,
            first_name: data.data.first_name,
            last_name: data.data.last_name,
            role: data.data.role,
            phone: data.data.phone,
            accessToken: data.data.accessToken
          };
          
          // Dispatch to Redux store
          dispatch(loginSuccess(userData));
          
          // Store in localStorage for persistence (PWA reads token from here)
          localStorage.setItem('user', JSON.stringify(userData));
          localStorage.setItem('authToken', userData.accessToken);
        }
        
        // Store mandatory info in localStorage for both signup types
        const mandatoryInfo = {
          userId: data.data.userId,
          completedAt: new Date().toISOString()
        };
        localStorage.setItem('mandatoryInfo', JSON.stringify(mandatoryInfo));
        
        // Clear any temporary data
        localStorage.removeItem('tempPregnancyInfo');
        localStorage.removeItem('tempUserId');
        // Drop the refresh-safe signup context so a later visit in this tab
        // can't pick up a previous user's email/flags.
        try { sessionStorage.removeItem('mandatoryInfoCtx'); } catch { /* non-fatal */ }

        toast.success('Profile completed successfully!');

        // Honour stashed returnTo (set by RenewalPayment redirect through Login/Signup).
        const returnTo = popReturnTo();
        if (returnTo) {
          navigate(returnTo);
          return;
        }

        // Role-based redirection (same for both signup types)
        if (data.data.role === 'admin') {
          navigate('/admin/dashboard');
        } else if (data.data.role === 'trainer') {
          navigate('/trainer/dashboard');
        } else if (data.data.role === 'student') {
          // For both normal and Google signup: redirect to student dashboard
          navigate('/student/dashboard');
        } else {
          // Default fallback
          navigate('/');
        }
      } else {
        toast.error(data.message || 'Verification failed. Please try again.');
      }
    } catch (error) {
      console.error('OTP verification error:', error);
      toast.error('An error occurred during verification. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOTP = async () => {
    if (countdown > 0) return;
    
    setResendLoading(true);
    
    try {
      const response = await fetch(`${API_BASE_URL}/student/resend-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          phone,
        }),
      });

      const data = await response.json();

      if (response.ok && response.status === 200) {
        toast.success('OTP sent successfully!');
        setCountdown(60); // 60 seconds countdown
      } else {
        toast.error(data.message || 'Failed to resend OTP. Please try again.');
      }
    } catch (error) {
      console.error('Resend OTP error:', error);
      toast.error('An error occurred while resending OTP. Please try again.');
    } finally {
      setResendLoading(false);
    }
  };

  const handleOtpChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, ''); // Only allow digits
    if (value.length <= 6) {
      setOtp(value);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Allow backspace, delete, tab, escape, enter
    if ([8, 9, 27, 13, 46].indexOf(e.keyCode) !== -1 ||
        // Allow Ctrl+A, Ctrl+C, Ctrl+V, Ctrl+X
        (e.keyCode === 65 && e.ctrlKey === true) ||
        (e.keyCode === 67 && e.ctrlKey === true) ||
        (e.keyCode === 86 && e.ctrlKey === true) ||
        (e.keyCode === 88 && e.ctrlKey === true)) {
      return;
    }
    // Ensure that it is a number and stop the keypress
    if ((e.shiftKey || (e.keyCode < 48 || e.keyCode > 57)) && (e.keyCode < 96 || e.keyCode > 105)) {
      e.preventDefault();
    }
  };

  if (!email || !phone) {
    return null; // Will redirect in useEffect
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl text-center">Verify Phone Number</CardTitle>
          <CardDescription className="text-center">
            Enter the 6-digit OTP sent to your phone number
          </CardDescription>
          <div className="text-center text-sm text-gray-600">
            <p>Phone: {phone}</p>
            <p>Email: {email}</p>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="otp" className="text-sm font-medium">OTP Code</label>
              <Input
                id="otp"
                type="text"
                placeholder="123456"
                value={otp}
                onChange={handleOtpChange}
                onKeyDown={handleKeyDown}
                maxLength={6}
                className="text-center text-lg tracking-widest"
                autoFocus
                required
              />
              <p className="text-xs text-gray-500">
                Enter the 6-digit code sent to your phone
              </p>
            </div>
            
            <Button type="submit" className="w-full" disabled={loading || otp.length !== 6}>
              {loading ? 'Verifying...' : 'Verify OTP'}
            </Button>
          </form>
          
          <div className="mt-6 text-center">
            <p className="text-sm text-gray-600 mb-2">
              Didn't receive the OTP?
            </p>
            <Button
              variant="outline"
              onClick={handleResendOTP}
              disabled={resendLoading || countdown > 0}
              className="w-full"
            >
              {resendLoading 
                ? 'Sending...' 
                : countdown > 0 
                  ? `Resend in ${countdown}s` 
                  : 'Resend OTP'
              }
            </Button>
          </div>
        </CardContent>
        <CardFooter className="flex justify-center">
          <div className="text-sm text-gray-600">
            Wrong email or phone?{' '}
            <button
              onClick={() => navigate('/auth/signup')}
              className="text-blue-600 hover:underline"
            >
              Go back to signup
            </button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
};

export default OTPVerification;
