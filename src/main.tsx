
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import './components/student/StudentLayout.css'
import { AuthProvider } from './contexts/AuthContext'
import { BrowserRouter as Router } from 'react-router-dom'

// Create the root before rendering to ensure stability
const root = createRoot(document.getElementById("root")!)

// Render with proper provider hierarchy
root.render(
  <Router>
    <AuthProvider>
      <App />
    </AuthProvider>
  </Router>
);
