
import React from 'react';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { User } from '@supabase/supabase-js';

type UserProfileProps = {
  user: User | null;
  signOut: () => void;
  getInitials: () => string;
};

const UserProfile = ({ user, signOut, getInitials }: UserProfileProps) => {
  return (
    <div className="p-3">
      <div className="flex items-center justify-between bg-gray-800 p-2 rounded-md">
        <div className="flex items-center">
          <div className="relative">
            <Avatar className="h-8 w-8 rounded-full bg-purple-500">
              <AvatarFallback>{getInitials()}</AvatarFallback>
            </Avatar>
            <span className="absolute right-0 bottom-0 h-2 w-2 rounded-full bg-green-400 border border-white"></span>
          </div>
          <div className="ml-3">
            <p className="text-sm font-medium text-white">
              {user?.user_metadata?.first_name} {user?.user_metadata?.last_name}
            </p>
            <p className="text-xs text-gray-400 uppercase">
              SUPER ADMIN
            </p>
          </div>
        </div>
        
        <Button 
          variant="ghost" 
          size="icon" 
          className="text-gray-400 hover:text-white"
          onClick={signOut}
        >
          <LogOut className="h-5 w-5" />
        </Button>
      </div>
    </div>
  );
};

export default UserProfile;
