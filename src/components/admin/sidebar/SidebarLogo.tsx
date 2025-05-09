
import React from 'react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

const SidebarLogo = () => {
  return (
    <div className="flex items-center px-6 py-4">
      <Avatar className="h-8 w-8 rounded-full bg-gray-700">
        <AvatarFallback>P</AvatarFallback>
      </Avatar>
      <span className="ml-3 text-sm font-semibold">Pregnancy 101</span>
    </div>
  );
};

export default SidebarLogo;
