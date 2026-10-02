
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import './components/student/StudentLayout.css'
import { AuthProvider } from './contexts/AuthContext'
import { BrowserRouter as Router } from 'react-router-dom'
import { useStorageSetup } from './hooks/useStorageSetup.ts'
import { Provider } from 'react-redux'
import { store } from './store/store'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { installAuthInterceptors } from './lib/sessionExpiry'
import { captureGclid } from './lib/googleAds'

// Detect expired/invalid auth tokens on ANY API call and route to login cleanly.
installAuthInterceptors();

// Keep the Google Ads click id before any redirect can strip the query string.
captureGclid();

// Create a QueryClient instance
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      retry: 1,
    },
  },
});

// Create a component that sets up storage
const AppWithStorage = () => {
  // Setup storage buckets
  useStorageSetup();
  
  // Get Google Client ID from environment variable
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || 'your-google-client-id-here';
  
  // Validate Google Client ID
  const isGoogleConfigured = googleClientId && 
                             googleClientId !== 'your-google-client-id-here' && 
                             googleClientId.trim() !== '';
  
  // Log warning if Google Client ID is not configured (helps with debugging)
  if (!isGoogleConfigured && import.meta.env.MODE === 'production') {
    console.warn('WARNING: VITE_GOOGLE_CLIENT_ID is not configured. Google OAuth will not work.');
  }
  
  return (
    <QueryClientProvider client={queryClient}>
      <Provider store={store}>
        {/* Only wrap with GoogleOAuthProvider if client ID is configured */}
        {isGoogleConfigured ? (
          <GoogleOAuthProvider clientId={googleClientId}>
            <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              <AuthProvider>
                <App />
              </AuthProvider>
            </Router>
          </GoogleOAuthProvider>
        ) : (
          <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <AuthProvider>
              <App />
            </AuthProvider>
          </Router>
        )}
      </Provider>
    </QueryClientProvider>
  );
};

// Create the root before rendering to ensure stability
const root = createRoot(document.getElementById("root")!)

// Render with proper provider hierarchy
root.render(<AppWithStorage />);
