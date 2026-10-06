import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import AuthLayout from '@/components/auth/AuthLayout';
import GoogleLoginButton from '@/components/student/GoogleLoginButton';
import { Eye, EyeOff } from 'lucide-react';
import { stashReturnToFromUrl, popReturnTo } from '@/lib/authReturnTo';

const inputClass =
  'h-11 border-gray-200 focus-visible:ring-pregnancy101-primary focus-visible:border-pregnancy101-primary';

const Login = () => {
  // Sent here from the funnel with the number she typed: funnel accounts have no password.
  const otpPhone = (useLocation().state as { otpPhone?: string } | null)?.otpPhone ?? '';
  const [mode, setMode] = useState<'password' | 'otp'>(otpPhone ? 'otp' : 'password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  // OTP login
  const [phone, setPhone] = useState(otpPhone);
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const { signIn, sendLoginOtp, verifyLoginOtp, loading, user, userRole } = useAuth();
  const navigate = useNavigate();

  // Capture ?returnTo=... so any auth path (email, signup, OTP, Google) can honour it.
  useEffect(() => { stashReturnToFromUrl(); }, []);

  // Now that the home page is gone, the login route doubles as the app's entry
  // point. Decide ONCE — right after auth state has hydrated — what to do with a
  // visitor who is ALREADY logged in: never leave them sitting on the login form.
  // A stashed returnTo (e.g. the WhatsApp "Enroll Now" deep link) wins; otherwise
  // send them to their role dashboard. Because this runs only on the first settled
  // render (guarded by entryChecked), it never interferes with the sign-in flows
  // on this page (password / OTP / Google), which do their own post-login redirect.
  const entryChecked = useRef(false);
  useEffect(() => {
    if (loading || entryChecked.current) return;
    entryChecked.current = true;
    if (!user) return; // arrived logged out — show the form (the common case)
    const returnTo = popReturnTo();
    if (returnTo) { navigate(returnTo, { replace: true }); return; }
    if (userRole === 'admin') navigate('/admin/dashboard', { replace: true });
    else if (userRole === 'trainer') navigate('/trainer/dashboard', { replace: true });
    else if (userRole === 'student') navigate('/student/dashboard', { replace: true });
  }, [loading, user, userRole, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await signIn(email, password);
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await sendLoginOtp(phone.trim());
    if (ok) setOtpSent(true);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyLoginOtp(phone.trim(), otp.trim());
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to continue your learning journey"
      footer={
        <>
          <span className="text-gray-600">Don&apos;t have an account? </span>
          <Link
            to="/auth/signup"
            className="font-semibold text-pregnancy101-primary hover:text-pregnancy101-dark transition-colors"
          >
            Create account
          </Link>
        </>
      }
    >
      <div className="rounded-xl bg-gradient-to-br from-pregnancy101-primary/25 via-pregnancy101-accent/20 to-pregnancy101-light p-[2px] shadow-md shadow-pregnancy101-primary/10">
        {mode === 'password' ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-[10px] border border-white/80 bg-gradient-to-b from-white to-pregnancy101-light/25 p-5 sm:p-6"
        >
        <div className="space-y-2">
          <label htmlFor="email" className="text-sm font-medium text-gray-700">
            Email
          </label>
          <Input
            id="email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className={inputClass}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="text-sm font-medium text-gray-700">
              Password
            </label>
            <Link
              to="/auth/forgot-password"
              className="text-xs font-medium text-pregnancy101-primary hover:text-pregnancy101-dark transition-colors"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className={`${inputClass} pr-10`}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="absolute right-0 top-0 h-11 px-3 hover:bg-transparent"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4 text-gray-400" />
              ) : (
                <Eye className="h-4 w-4 text-gray-400" />
              )}
            </Button>
          </div>
        </div>

        <Button
          type="submit"
          className="w-full h-11 bg-pregnancy101-primary hover:bg-pregnancy101-dark text-white font-semibold shadow-md"
          disabled={loading}
        >
          {loading ? 'Signing in...' : 'Sign in'}
        </Button>
        </form>
        ) : (
        <form
          onSubmit={otpSent ? handleVerifyOtp : handleSendOtp}
          className="space-y-5 rounded-[10px] border border-white/80 bg-gradient-to-b from-white to-pregnancy101-light/25 p-5 sm:p-6"
        >
        <div className="space-y-2">
          <label htmlFor="phone" className="text-sm font-medium text-gray-700">
            WhatsApp number
          </label>
          <Input
            id="phone"
            type="tel"
            placeholder="98765 43210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            disabled={otpSent}
            className={inputClass}
          />
          <p className="text-xs text-gray-500">Enter your registered WhatsApp number.</p>
        </div>

        {otpSent && (
          <div className="space-y-2">
            <label htmlFor="loginOtp" className="text-sm font-medium text-gray-700">
              Enter OTP
            </label>
            <Input
              id="loginOtp"
              type="text"
              inputMode="numeric"
              placeholder="6-digit code"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              required
              className={inputClass}
            />
            <button
              type="button"
              className="text-xs font-medium text-pregnancy101-primary hover:text-pregnancy101-dark transition-colors"
              onClick={() => { setOtpSent(false); setOtp(''); }}
            >
              Change number
            </button>
          </div>
        )}

        <Button
          type="submit"
          className="w-full h-11 bg-pregnancy101-primary hover:bg-pregnancy101-dark text-white font-semibold shadow-md"
          disabled={loading}
        >
          {loading ? 'Please wait...' : otpSent ? 'Verify & Sign in' : 'Send OTP'}
        </Button>
        </form>
        )}
      </div>

      <div className="mt-4 text-center">
        <button
          type="button"
          className="text-sm font-medium text-pregnancy101-primary hover:text-pregnancy101-dark transition-colors"
          onClick={() => {
            setMode(mode === 'password' ? 'otp' : 'password');
            setOtpSent(false);
            setOtp('');
          }}
        >
          {mode === 'password' ? 'Login with OTP instead' : 'Login with password instead'}
        </button>
      </div>

      <div className="mt-6">
        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-gray-200" />
          </div>
          <div className="relative flex justify-center text-xs uppercase tracking-wide">
            <span className="bg-white px-3 text-gray-500">Or continue with</span>
          </div>
        </div>
        <div className="mt-5 flex justify-center">
          <GoogleLoginButton />
        </div>
      </div>
    </AuthLayout>
  );
};

export default Login;
