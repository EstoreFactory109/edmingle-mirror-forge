
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import './components/student/StudentLayout.css'
import { AuthProvider } from './contexts/AuthContext'
import { BrowserRouter as Router } from 'react-router-dom'
import { useStorageSetup } from './hooks/useStorageSetup.ts'
import { Provider } from 'react-redux'
import { store } from './store/store'

// Create a component that sets up storage
const AppWithStorage = () => {
  // Setup storage buckets
  useStorageSetup();
  
  return (
    <Provider store={store}>
      <Router>
        <AuthProvider>
          <App />
        </AuthProvider>
      </Router>
    </Provider>
  );
};

// Create the root before rendering to ensure stability
const root = createRoot(document.getElementById("root")!)

// Render with proper provider hierarchy
root.render(<AppWithStorage />);
