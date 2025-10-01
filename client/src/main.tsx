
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

// Create a component that sets up storage
const AppWithStorage = () => {
  // Setup storage buckets
  useStorageSetup();
  
  // Get Google Client ID from environment variable
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || 'your-google-client-id-here';
  
  return (
    <Provider store={store}>
      <GoogleOAuthProvider clientId={googleClientId}>
        <Router>
          <AuthProvider>
            <App />
          </AuthProvider>
        </Router>
      </GoogleOAuthProvider>
    </Provider>
  );
};

// Create the root before rendering to ensure stability
const root = createRoot(document.getElementById("root")!)

// Render with proper provider hierarchy
root.render(<AppWithStorage />);
