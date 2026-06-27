import React, { useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAppDispatch } from '@/store/hooks';
import { loginSuccess } from '@/store/slices/userSlice';
import { Loader2 } from 'lucide-react';
import { API_BASE_URL } from '@/lib/api-config';
import { popReturnTo } from '@/lib/authReturnTo';

const GoogleLoginButton = () => {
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
        console.warn('Google Client ID is not configured. Google login button will not be displayed.');
        return null;
    }

    const handleLoginSuccess = async (response) => {
        setIsLoading(true);
        const token = response.credential; // Google token received
        console.log("Google token received:", token);

        try {
            // Send token to the backend for verification
            const response = await axios.post(`${API_BASE_URL}/google/login`, {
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

            // Check if the response is successful (status 200 and has data)
            if (response.status === 200 && response.data.data) {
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
                
                // Store in localStorage for persistence (PWA reads token from here)
                localStorage.setItem('user', JSON.stringify(userData));
                localStorage.setItem('authToken', userData.accessToken);
                
                // Honour stashed returnTo (e.g. from RenewalPayment redirect through login).
                const returnTo = popReturnTo();
                if (returnTo) {
                    navigate(returnTo);
                } else {
                    // Existing users signing in → student dashboard.
                    // Mandatory info check should only happen for new signups.
                    navigate('/student/dashboard');
                }
            } else {
                console.log("Login failed - response structure:", response.data);
                alert('Login failed - check console for details');
            }
        } catch (error) {
            console.error('Login Error:', error);
            alert('Login failed. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleLoginFailure = () => {
        console.error('Google login error');
    };

    return (
        <div className="relative">
            <GoogleLogin
                onSuccess={handleLoginSuccess}
                onError={handleLoginFailure}
                text="continue_with"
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

export default GoogleLoginButton;
