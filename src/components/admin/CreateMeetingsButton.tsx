
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Video, Loader2 } from 'lucide-react';
import { createMeetingsForBatch } from '@/utils/createMeetingsForBatch';

interface CreateMeetingsButtonProps {
  batchId: string;
  batchTitle: string;
  onSuccess?: () => void;
}

const CreateMeetingsButton = ({ batchId, batchTitle, onSuccess }: CreateMeetingsButtonProps) => {
  const [isCreating, setIsCreating] = useState(false);

  const handleCreateMeetings = async () => {
    setIsCreating(true);
    const success = await createMeetingsForBatch(batchId);
    setIsCreating(false);
    
    if (success && onSuccess) {
      onSuccess();
    }
  };

  return (
    <Button
      onClick={handleCreateMeetings}
      disabled={isCreating}
      size="sm"
      className="bg-pregnancy101-primary hover:bg-pregnancy101-dark"
    >
      {isCreating ? (
        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
      ) : (
        <Video className="h-4 w-4 mr-2" />
      )}
      {isCreating ? 'Creating...' : 'Create Meetings'}
    </Button>
  );
};

export default CreateMeetingsButton;
