import { useAuth } from '@/contexts/AuthContext';
import { useState } from 'react';

// Persistent banner shown while an admin is "logged in as" another user.
// Reads impersonation state from AuthContext and offers a one-click exit.
const ImpersonationBanner = () => {
  const { impersonation, stopImpersonation } = useAuth();
  const [exiting, setExiting] = useState(false);

  if (!impersonation) return null;

  const handleExit = async () => {
    setExiting(true);
    try {
      await stopImpersonation();
    } finally {
      setExiting(false);
    }
  };

  return (
    <div className="fixed top-0 left-0 right-0 z-[1000] bg-amber-500 text-black px-4 py-2 text-sm flex items-center justify-center gap-3 shadow-md">
      <span className="font-medium">
        Viewing as <strong>{impersonation.userName}</strong> ({impersonation.userEmail})
        {impersonation.adminEmail ? ` — admin: ${impersonation.adminEmail}` : ''}
      </span>
      <button
        onClick={handleExit}
        disabled={exiting}
        className="ml-2 rounded bg-black/80 px-3 py-1 text-xs font-semibold text-white hover:bg-black disabled:opacity-60"
      >
        {exiting ? 'Exiting…' : 'Exit & return to admin'}
      </button>
    </div>
  );
};

export default ImpersonationBanner;
