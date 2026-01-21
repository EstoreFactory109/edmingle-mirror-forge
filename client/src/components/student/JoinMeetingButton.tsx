
import React from 'react';
import { Button } from '@/components/ui/button';
import { ExternalLink } from 'lucide-react';
import { getNowIST } from '@/utils/istTimeUtils';

interface JoinMeetingButtonProps {
  joinUrl?: string;
  startTime?: string | Date; // Meeting start time (should be in IST or UTC)
  size?: 'sm' | 'default' | 'lg';
  className?: string;
  disabled?: boolean;
}

const JoinMeetingButton = ({ 
  joinUrl, 
  startTime,
  size = 'default',
  className = '',
  disabled = false
}: JoinMeetingButtonProps) => {
  
  // Helper function to check if meeting is within 15 minutes of starting (in IST)
  const canJoinMeeting = () => {
    if (!startTime) return false;
    
    // startTime should already be a proper Date object representing IST time
    // If it's a string, parse it (assuming it's ISO format)
    const meetingDate = typeof startTime === 'string' ? new Date(startTime) : startTime;
    const nowIST = getNowIST(); // Current time in IST
    const timeDiff = meetingDate.getTime() - nowIST.getTime();
    const fifteenMinutesInMs = 15 * 60 * 1000; // 15 minutes in milliseconds
    
    // Return true if meeting is within 15 minutes (and not in the past)
    return timeDiff >= 0 && timeDiff <= fifteenMinutesInMs;
  };
  
  const handleJoin = (url: string) => {
    window.open(url, '_blank');
  };

  // Only show button if meeting is within 15 minutes
  if (!canJoinMeeting()) {
    return null;
  }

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
