import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import AuthLayout from '@/components/auth/AuthLayout';
import GoogleSignUpButton from '@/components/student/GoogleSignUpButton';
import { Eye, EyeOff } from 'lucide-react';
import { stashReturnToFromUrl } from '@/lib/authReturnTo';

const inputClass =
  'h-11 border-gray-200 focus-visible:ring-pregnancy101-primary focus-visible:border-pregnancy101-primary';

const Signup = () => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const { signUp, loading } = useAuth();

  // Capture ?returnTo=... so it survives signup → OTP → final redirect.
  useEffect(() => { stashReturnToFromUrl(); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      // Only the essentials are collected here. Pregnancy stage, address and the
      // other details are completed later from the student's profile page.
      await signUp(email, password, firstName, lastName, contactNumber);
    } catch (error) {
      console.error('Signup error:', error);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Join Pregnancy101 and start learning with expert guidance"
      footer={
        <>
          <span className="text-gray-600">Already have an account? </span>
          <Link
            to="/auth/login"
            className="font-semibold text-pregnancy101-primary hover:text-pregnancy101-dark transition-colors"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-4">
        <div className="space-y-2">
          <label htmlFor="firstName" className="text-sm font-medium text-gray-700">
            First name
          </label>
          <Input
            id="firstName"
            placeholder="Jane"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            required
            className={inputClass}
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="lastName" className="text-sm font-medium text-gray-700">
            Last name
          </label>
          <Input
            id="lastName"
            placeholder="Doe"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            required
            className={inputClass}
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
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

        <div className="space-y-2 sm:col-span-2">
          <label htmlFor="contactNumber" className="text-sm font-medium text-gray-700">
            WhatsApp number
          </label>
          <Input
            id="contactNumber"
            type="tel"
            placeholder="+91 98765 43210"
            value={contactNumber}
            onChange={(e) => setContactNumber(e.target.value)}
            required
            className={inputClass}
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <label htmlFor="password" className="text-sm font-medium text-gray-700">
            Password
          </label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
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
          <p className="text-xs text-gray-500">Must be at least 8 characters</p>
        </div>

        <Button
          type="submit"
          className="w-full h-11 sm:col-span-2 mt-1 bg-[#eaa351] hover:bg-[#d4943f] text-white font-semibold shadow-md"
          disabled={loading}
        >
          {loading ? 'Creating account...' : 'Create account'}
        </Button>
      </form>

      <p className="mt-4 text-center text-xs text-gray-500">
        You can add your pregnancy stage and other details from your profile after signing up.
      </p>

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
          <GoogleSignUpButton />
        </div>
      </div>
    </AuthLayout>
  );
};

export default Signup;
