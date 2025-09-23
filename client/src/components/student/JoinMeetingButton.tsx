
import React from 'react';
import { Button } from '@/components/ui/button';
import { ExternalLink } from 'lucide-react';

interface JoinMeetingButtonProps {
  joinUrl?: string;
  size?: 'sm' | 'default' | 'lg';
  className?: string;
  disabled?: boolean;
}

const JoinMeetingButton = ({ 
  joinUrl, 
  size = 'default',
  className = '',
  disabled = false
}: JoinMeetingButtonProps) => {
  
  const handleJoin = (url: string) => {
    window.open(url, '_blank');
  };

  return (
    <Button 
      onClick={() => joinUrl && handleJoin(joinUrl)}
      className={`bg-pregnancy101-primary hover:bg-pregnancy101-dark ${className}`}
      size={size}
      disabled={!joinUrl || disabled}
    >
      <ExternalLink className="h-4 w-4 mr-1" /> Join Meeting
    </Button>
  );
};

export default JoinMeetingButton;
