import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import AuthLayout from '@/components/auth/AuthLayout';
import GoogleSignUpButton from '@/components/student/GoogleSignUpButton';
import { Eye, EyeOff } from 'lucide-react';
import { stashReturnToFromUrl } from '@/lib/authReturnTo';

type PregnancyStage = 'none' | 'TTC' | 'Pregnant' | 'AfterBirth';
type TrimesterStage = 'none' | '1st' | '2nd' | '3rd';

const inputClass =
  'h-11 border-gray-200 focus-visible:ring-pregnancy101-primary focus-visible:border-pregnancy101-primary';

const textareaClass =
  'min-h-[64px] resize-none border-gray-200 focus-visible:ring-pregnancy101-primary focus-visible:border-pregnancy101-primary';

const selectClass =
  'flex h-11 w-full rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pregnancy101-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

const Signup = () => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pregnancyStage, setPregnancyStage] = useState<PregnancyStage>('none');
  const [trimesterStage, setTrimesterStage] = useState<TrimesterStage>('none');
  const [dueDate, setDueDate] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [medicalConditions, setMedicalConditions] = useState('');
  const [workProfession, setWorkProfession] = useState('');
  const [currentPregnancyWeek, setCurrentPregnancyWeek] = useState('');

  const { signUp, loading } = useAuth();

  // Capture ?returnTo=... so it survives signup → OTP → final redirect.
  useEffect(() => { stashReturnToFromUrl(); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const mappedStage =
      pregnancyStage === 'TTC'
        ? 'Trying to Conceive'
        : pregnancyStage === 'AfterBirth'
          ? 'After Birth'
          : pregnancyStage;

    try {
      await signUp(
        email,
        password,
        firstName,
        lastName,
        contactNumber,
        mappedStage,
        trimesterStage !== 'none' ? trimesterStage : undefined,
        pregnancyStage === 'Pregnant' ? dueDate : undefined,
        {
          address,
          pincode,
          medicalConditions,
          workProfession,
          currentPregnancyWeek: pregnancyStage === 'Pregnant' ? currentPregnancyWeek : '',
        }
      );
    } catch (error) {
      console.error('Signup error:', error);
    }
  };

  return (
    <AuthLayout
      wide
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
        <div className="sm:col-span-2 grid grid-cols-2 gap-4">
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
        </div>

        <div className="space-y-2 sm:col-span-2">
          <label htmlFor="pregnancyStage" className="text-sm font-medium text-gray-700">
            Pregnancy stage
          </label>
          <select
            id="pregnancyStage"
            value={pregnancyStage}
            onChange={(e) => {
              const value = e.target.value as PregnancyStage;
              setPregnancyStage(value);
              if (value !== 'Pregnant') {
                setTrimesterStage('none');
                setDueDate('');
                setCurrentPregnancyWeek('');
              }
            }}
            required
            className={selectClass}
          >
            <option value="none" disabled>
              Select your stage...
            </option>
            <option value="TTC">Trying to Conceive</option>
            <option value="Pregnant">Pregnant</option>
            <option value="AfterBirth">After birth</option>
          </select>
        </div>

        {pregnancyStage === 'Pregnant' && (
          <div className="space-y-2">
            <label htmlFor="trimesterStage" className="text-sm font-medium text-gray-700">
              Trimester
            </label>
            <select
              id="trimesterStage"
              value={trimesterStage}
              onChange={(e) => setTrimesterStage(e.target.value as TrimesterStage)}
              required
              className={selectClass}
            >
              <option value="none" disabled>
                Select trimester...
              </option>
              <option value="1st">1st Trimester</option>
              <option value="2nd">2nd Trimester</option>
              <option value="3rd">3rd Trimester</option>
            </select>
          </div>
        )}

        {pregnancyStage === 'Pregnant' && (
          <div className="space-y-2">
            <label htmlFor="dueDate" className="text-sm font-medium text-gray-700">
              Expected due date
            </label>
            <Input
              id="dueDate"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              required
              className={inputClass}
            />
          </div>
        )}

        {pregnancyStage === 'Pregnant' && (
          <div className="space-y-2 sm:col-span-2">
            <label htmlFor="currentPregnancyWeek" className="text-sm font-medium text-gray-700">
              Current pregnancy week <span className="text-gray-400">(optional)</span>
            </label>
            <Input
              id="currentPregnancyWeek"
              type="number"
              min={1}
              max={42}
              placeholder="e.g. 24"
              value={currentPregnancyWeek}
              onChange={(e) => setCurrentPregnancyWeek(e.target.value)}
              className={inputClass}
            />
          </div>
        )}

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

        <div className="space-y-2">
          <label htmlFor="pincode" className="text-sm font-medium text-gray-700">
            Pincode
          </label>
          <Input
            id="pincode"
            type="text"
            inputMode="numeric"
            placeholder="e.g. 560001"
            value={pincode}
            onChange={(e) => setPincode(e.target.value)}
            required
            className={inputClass}
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="workProfession" className="text-sm font-medium text-gray-700">
            Work profession <span className="text-gray-400">(optional)</span>
          </label>
          <Input
            id="workProfession"
            type="text"
            placeholder="e.g. Software Engineer"
            value={workProfession}
            onChange={(e) => setWorkProfession(e.target.value)}
            className={inputClass}
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <label htmlFor="address" className="text-sm font-medium text-gray-700">
            Address
          </label>
          <Textarea
            id="address"
            placeholder="House / street / city / state"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            required
            rows={2}
            className={textareaClass}
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <label htmlFor="medicalConditions" className="text-sm font-medium text-gray-700">
            Medical conditions <span className="text-gray-400">(if any)</span>
          </label>
          <Textarea
            id="medicalConditions"
            placeholder="Any medical conditions we should know about"
            value={medicalConditions}
            onChange={(e) => setMedicalConditions(e.target.value)}
            rows={2}
            className={textareaClass}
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
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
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
          <p className="text-xs text-gray-500">Must be at least 6 characters</p>
        </div>

        <Button
          type="submit"
          className="w-full h-11 sm:col-span-2 mt-1 bg-[#eaa351] hover:bg-[#d4943f] text-white font-semibold shadow-md"
          disabled={loading}
        >
          {loading ? 'Creating account...' : 'Create account'}
        </Button>
      </form>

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
