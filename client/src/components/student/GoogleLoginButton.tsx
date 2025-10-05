import React from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAppDispatch } from '@/store/hooks';
import { loginSuccess } from '@/store/slices/userSlice';

const GoogleLoginButton = () => {
    const navigate = useNavigate();
    const dispatch = useAppDispatch();

    const handleLoginSuccess = async (response) => {
        const token = response.credential; // Google token received
        console.log("Google token received:", token);

        try {
            // Send token to the backend for verification
            const response = await axios.post(`${import.meta.env.VITE_API_BASE_URL}/google/login`, {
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
                    accessToken: 'google-auth-cookie' // Placeholder - actual token in HTTP cookie
                };
                
                console.log("User data to store:", userData);
                
                // Dispatch to Redux store
                dispatch(loginSuccess(userData));
                
                // Store in localStorage for persistence
                localStorage.setItem('user', JSON.stringify(userData));
                
                // Check if student has completed mandatory info
                const mandatoryInfo = localStorage.getItem('mandatoryInfo');
                if (!mandatoryInfo || !userData.phone) {
                  navigate('/auth/mandatory-info', { 
                    state: { 
                      email: userData.email,
                      firstName: userData.first_name,
                      lastName: userData.last_name,
                      fromGoogleSignup: true
                    } 
                  });
                } else {
                  try {
                    const parsedInfo = JSON.parse(mandatoryInfo);
                    if (!parsedInfo.contactNumber || !parsedInfo.pregnancyStage || parsedInfo.userId !== userData.userId) {
                      localStorage.removeItem('mandatoryInfo');
                      navigate('/auth/mandatory-info', { 
                        state: { 
                          email: userData.email,
                          firstName: userData.first_name,
                          lastName: userData.last_name,
                          fromGoogleSignup: true
                        } 
                      });
                    } else {
                      // Redirect students to home page instead of student dashboard
                      navigate('/');
                    }
                  } catch (error) {
                    localStorage.removeItem('mandatoryInfo');
                    navigate('/auth/mandatory-info', { 
                      state: { 
                        email: userData.email,
                        firstName: userData.first_name,
                        lastName: userData.last_name,
                        fromGoogleSignup: true
                      } 
                    });
                  }
                }
            } else {
                console.log("Login failed - response structure:", response.data);
                alert('Login failed - check console for details');
            }
        } catch (error) {
            console.error('Login Error:', error);
            alert('Login failed. Please try again.');
        }
    };

    const handleLoginFailure = () => {
        console.error('Google login error');
    };

    return (
        <GoogleLogin
            onSuccess={handleLoginSuccess}
            onError={handleLoginFailure}
            text="continue_with"
            useOneTap
        />
    );
};

export default GoogleLoginButton;
