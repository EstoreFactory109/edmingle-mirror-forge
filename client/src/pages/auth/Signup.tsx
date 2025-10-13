
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import GoogleSignUpButton from '@/components/student/GoogleSignUpButton';
import { Eye, EyeOff } from 'lucide-react';

// Define the type for the main stage selection
type PregnancyStage = 'none' | 'TTC' | 'Pregnant' | 'AfterBirth';
// Define the type for the specific stage/trimester
type TrimesterStage = 'none' | '1st' | '2nd' | '3rd';

const Signup = () => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  
  // State for the main dropdown
  const [pregnancyStage, setPregnancyStage] = useState<PregnancyStage>('none');
  // State for the trimester/specific stage (only relevant if 'Pregnant' is selected)
  const [trimesterStage, setTrimesterStage] = useState<TrimesterStage>('none');

  const { signUp, loading } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Map the pregnancy stage values to backend expectations
    const mappedStage = 
        pregnancyStage === 'TTC'
            ? 'Trying to Conceive'
            : pregnancyStage === 'AfterBirth'
            ? 'After Birth'
            : pregnancyStage; // 'Pregnant' stays as is

    try {
      await signUp(email, password, firstName, lastName, contactNumber, mappedStage, trimesterStage !== 'none' ? trimesterStage : undefined);
    } catch (error) {
      console.error('Signup error:', error);
    }
  };

  // Helper function to render a styled select element
  const StyledSelect = ({ id, value, onChange, children, required = false }: any) => (
    <select
      id={id}
      value={value}
      onChange={onChange}
      required={required}
      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </select>
  );

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl text-center">Sign Up</CardTitle>
          <CardDescription className="text-center">
            Create an account to get started with EdMingle
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label htmlFor="firstName" className="text-sm font-medium">First name</label>
                <Input
                  id="firstName"
                  placeholder="John"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="lastName" className="text-sm font-medium">Last name</label>
                <Input
                  id="lastName"
                  placeholder="Doe"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </div>
            </div>
            
            {/* --- NEW DROPDOWNS START --- */}
            <div className="space-y-4">
                <div className="space-y-2">
                    <label htmlFor="pregnancyStage" className="text-sm font-medium">Pregnancy Stage</label>
                    <StyledSelect
                        id="pregnancyStage"
                        value={pregnancyStage}
                        onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                            setPregnancyStage(e.target.value as PregnancyStage);
                            // Reset trimester if a non-Pregnant option is selected
                            if (e.target.value !== 'Pregnant') {
                                setTrimesterStage('none');
                            }
                        }}
                        required
                    >
                        <option value="none" disabled>Select your stage...</option>
                        <option value="TTC">Trying to Conceive</option>
                        <option value="Pregnant">Pregnant</option>
                        <option value="AfterBirth">After birth</option>
                    </StyledSelect>
                </div>
                
                {/* Conditional Trimester Dropdown */}
                {pregnancyStage === 'Pregnant' && (
                    <div className="space-y-2">
                        <label htmlFor="trimesterStage" className="text-sm font-medium">Trimester</label>
                        <StyledSelect
                            id="trimesterStage"
                            value={trimesterStage}
                            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setTrimesterStage(e.target.value as TrimesterStage)}
                            required
                        >
                            <option value="none" disabled>Select trimester...</option>
                            <option value="1st">1st Trimester</option>
                            <option value="2nd">2nd Trimester</option>
                            <option value="3rd">3rd Trimester</option>
                        </StyledSelect>
                    </div>
                )}
            </div>
            {/* --- NEW DROPDOWNS END --- */}

            <div className="space-y-2">
              <label htmlFor="email" className="text-sm font-medium">Email</label>
              <Input
                id="email"
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="contactNumber" className="text-sm font-medium">Contact Number</label>
              <Input
                id="contactNumber"
                type="tel"
                placeholder="+1234567890"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="password" className="text-sm font-medium">Password</label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4 text-gray-400" />
                  ) : (
                    <Eye className="h-4 w-4 text-gray-400" />
                  )}
                </Button>
              </div>
              <p className="text-xs text-gray-500">Password must be at least 6 characters long</p>
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Signing up...' : 'Sign Up'}
            </Button>
          </form>
          
          <div className="mt-6">
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">
                  Or continue with
                </span>
              </div>
            </div>
            <div className="mt-4 flex justify-center">
              <GoogleSignUpButton />
            </div>
          </div>
        </CardContent>
        <CardFooter className="flex justify-center">
          <div className="text-sm text-gray-600">
            Already have an account?{' '}
            <Link to="/auth/login" className="text-blue-600 hover:underline">
              Sign in
            </Link>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
};

export default Signup;