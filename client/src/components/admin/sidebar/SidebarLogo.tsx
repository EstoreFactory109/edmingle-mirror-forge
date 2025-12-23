
import React from 'react';

const SidebarLogo = () => {
  return (
    <div className="flex items-center px-6 py-4">
      <img 
        src="/logo.jpg" 
        alt="Pregnancy101 Logo" 
        className="h-10 w-10 rounded-full object-cover"
      />
      <span className="ml-3 text-sm font-semibold">Pregnancy 101</span>
    </div>
  );
};

export default SidebarLogo;
