import React from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAppDispatch } from '@/store/hooks';
import { loginSuccess } from '@/store/slices/userSlice';

const GoogleSignUpButton = () => {
    const navigate = useNavigate();
    const dispatch = useAppDispatch();

    const handleSignUpSuccess = async (response) => {
        const token = response.credential; // Google token received
        console.log("Google token received:", token);

        try {
            // Send token to the backend for verification
            const response = await axios.post(`${import.meta.env.VITE_API_BASE_URL}/google/signup`, {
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
                    accessToken: 'google-auth-cookie' // Placeholder - actual token in HTTP cookie
                };
                
                console.log("User data to store:", userData);
                
                // Dispatch to Redux store
                dispatch(loginSuccess(userData));
                
                // Store temporary user ID for mandatory info page
                localStorage.setItem('tempUserId', userData.userId);
                
                // Redirect to mandatory info page for Google signup users
                navigate('/auth/mandatory-info', { 
                    state: { 
                        email: userData.email,
                        firstName: userData.first_name,
                        lastName: userData.last_name,
                        fromGoogleSignup: true
                    } 
                });
            } else {
                console.log("Signup failed - response structure:", response.data);
                alert('Sign up failed - check console for details');
            }
        } catch (error) {
            console.error('Sign up Error:', error);
            alert('Sign up failed. Please try again.');
        }
    };

    const handleSignUpFailure = () => {
        console.error('Google sign up error');
    };

    return (
        <GoogleLogin
            onSuccess={handleSignUpSuccess}
            onError={handleSignUpFailure}
            text="signup_with"
            useOneTap
        />
    );
};

export default GoogleSignUpButton;
