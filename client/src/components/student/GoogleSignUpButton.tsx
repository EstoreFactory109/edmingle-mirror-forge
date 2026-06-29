import React, { useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAppDispatch } from '@/store/hooks';
import { loginSuccess } from '@/store/slices/userSlice';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/lib/api-config';
import { popReturnTo } from '@/lib/authReturnTo';

const GoogleSignUpButton = () => {
    const navigate = useNavigate();
    const dispatch = useAppDispatch();
    const [isLoading, setIsLoading] = useState(false);
    
    // Check if Google Client ID is properly configured
    const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    const isGoogleConfigured = googleClientId && 
                               googleClientId !== 'your-google-client-id-here' && 
                               googleClientId.trim() !== '';
    
    // Don't render button if Google Client ID is not configured
    if (!isGoogleConfigured) {
        console.warn('Google Client ID is not configured. Google signup button will not be displayed.');
        return null;
    }

    const handleSignUpSuccess = async (response) => {
        setIsLoading(true);
        const token = response.credential; // Google token received
        console.log("Google token received:", token);

        try {
            // Send token to the backend for verification
            const response = await axios.post(`${API_BASE_URL}/google/signup`, {
                token // Send the Google token to backend for verification
            }, {
                headers: {
                    'Content-Type': 'application/json',
                },
                withCredentials: true // Include cookies in the request
            });

            console.log("Full response:", response);
            console.log("Response data:", response.data);
            console.log("Response data.data:", response.data.data);

            // Check if the response is successful (status 201 and has data)
            if (response.status === 201 && response.data.data) {
                // Store user data in Redux store (accessToken is handled by HTTP cookies)
                const userData = {
                    userId: response.data.data._id,
                    email: response.data.data.email,
                    first_name: response.data.data.first_name,
                    last_name: response.data.data.last_name,
                    role: response.data.data.role || 'student',
                    phone: response.data.data.phone,
                    // Store the REAL JWT the server returned (it is also set as an
                    // HTTP cookie). getAccessToken() reads this for the Bearer header,
                    // which is the ONLY auth that works in PWA standalone mode where
                    // the cookie is often not sent. A placeholder here caused Google
                    // users to hit "Invalid or expired token" at payment.
                    accessToken: response.data.data.accessToken
                };
                
                console.log("User data to store:", userData);
                
                // Dispatch to Redux store
                dispatch(loginSuccess(userData));

                // Persist session like the login flow so a page refresh during
                // the signup flow doesn't appear to log the user out (Redux is
                // not persisted; AuthContext rehydrates from localStorage 'user').
                localStorage.setItem('user', JSON.stringify(userData));
                localStorage.setItem('authToken', userData.accessToken);

                // The Google user is already created, verified and authenticated by
                // the server (with a default pregnancy stage). Like the email signup
                // flow, we no longer force a "complete your details" form here — the
                // student finishes their profile from the profile page later (nudged
                // by the profile-completion reminder). Mark the signup flow as done so
                // the StudentLayout guard never bounces them to mandatory-info, and
                // clear any stale tempUserId left by a previous flow.
                localStorage.setItem(
                    'mandatoryInfo',
                    JSON.stringify({ userId: userData.userId, completedAt: new Date().toISOString() })
                );
                localStorage.removeItem('tempUserId');

                toast.success('Account created successfully!');

                // Honour a stashed returnTo (e.g. a shared course link the user was
                // trying to buy) so they land back where they started; otherwise go
                // to the dashboard. We intentionally do NOT pass any *fromSignup*
                // navigation flags — those would trigger the StudentLayout guard's
                // redirect to the mandatory-info form.
                const returnTo = popReturnTo();
                navigate(returnTo || '/student/dashboard');
            } else {
                console.log("Signup failed - response structure:", response.data);
                toast.error('Sign up failed. Please try again.');
            }
        } catch (error) {
            console.error('Sign up Error:', error);
            // If the account already exists, guide the user to log in instead
            // of showing a generic failure.
            const status = error?.response?.status;
            const message = error?.response?.data?.message;
            if (status === 409) {
                toast.error(message || 'An account with this email already exists. Please log in.');
                navigate('/auth/login');
            } else {
                toast.error(message || 'Sign up failed. Please try again.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    const handleSignUpFailure = () => {
        console.error('Google sign up error');
    };

    return (
        <div className="relative">
            <GoogleLogin
                onSuccess={handleSignUpSuccess}
                onError={handleSignUpFailure}
                text="signup_with"
                useOneTap
            />
            {isLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-white bg-opacity-75 rounded-lg">
                    <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                </div>
            )}
        </div>
    );
};

export default GoogleSignUpButton;
