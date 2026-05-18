
import React, { useState } from 'react';
import { useRecordings, Recording } from '@/hooks/useRecordings';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { RefreshCw, Video, Calendar, Clock, Eye, EyeOff, Copy, Timer } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';

interface RecordingsTabProps {
  courseId?: string;
  batchId?: string;
  batchIds?: string[]; // For multiple batches
}

const RecordingsTab: React.FC<RecordingsTabProps> = ({ courseId, batchId, batchIds }) => {
  const { recordings, loading, syncing, error, refetch, syncRecordings } = useRecordings({
    courseId,
    batchId,
    batchIds,
    autoSync: false
  });

  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>({});

  const togglePasswordVisibility = (recordingId: string) => {
    setShowPasswords(prev => ({
      ...prev,
      [recordingId]: !prev[recordingId]
    }));
  };

  const copyPassword = async (password: string) => {
    try {
      // Try modern clipboard API first
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(password);
        toast.success('Password copied to clipboard');
      } else {
        // Fallback for older browsers or non-secure contexts
        const textArea = document.createElement('textarea');
        textArea.value = password;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        
        try {
          const successful = document.execCommand('copy');
          if (successful) {
            toast.success('Password copied to clipboard');
          } else {
            throw new Error('Copy command failed');
          }
        } catch (err) {
          throw new Error('Copy command failed');
        } finally {
          document.body.removeChild(textArea);
        }
      }
    } catch (error) {
      console.error('Copy failed:', error);
      toast.error('Failed to copy password. Please try selecting and copying manually.');
    }
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return 'Unknown';
    const options: Intl.DateTimeFormatOptions = { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    };
    return new Date(dateString).toLocaleDateString(undefined, options);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-10 w-32" />
        </div>
        {[...Array(3)].map((_, i) => (
          <Skeleton key={i} className="h-32 w-full" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-8">
        <p className="text-red-600 mb-4">Error loading recordings: {error}</p>
        <Button onClick={refetch} variant="outline">
          Try Again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold sm:text-xl">Class Recordings</h2>
          <p className="text-gray-600 text-sm">
            {recordings.length} recording{recordings.length !== 1 ? 's' : ''} available
          </p>
          {recordings.length > 0 && recordings.some(r => r.meetingPassword) && (
            <p className="text-amber-600 text-xs mt-1">
              💡 Some recordings may require a recording password. Click the eye icon to view passwords.
            </p>
          )}
        </div>
        <Button
          onClick={syncRecordings}
          disabled={syncing}
          variant="outline"
          size="sm"
          className="w-full shrink-0 sm:w-auto"
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Syncing...' : 'Refresh'}
        </Button>
      </div>

      {recordings.length === 0 ? (
        <div className="text-center py-12 bg-gray-50 rounded-lg">
          <Video className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No recordings yet</h3>
          <p className="text-gray-600">
            Class recordings will appear here after your live sessions are recorded.
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {recordings.map((recording) => (
            <Card key={recording._id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <CardTitle className="text-lg mb-1 break-words">{recording.batchName}</CardTitle>
                    <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600 sm:gap-4">
                      <div className="flex items-center gap-1">
                        <Calendar className="h-4 w-4" />
                        {formatDate(recording.createdAt)}
                      </div>
                      <div className="flex items-center gap-1">
                        <Clock className="h-4 w-4" />
                        {recording.batchTiming}
                      </div>
                    </div>
                  </div>
                  <Badge variant="default">
                    Available
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1 text-sm text-gray-600">
                    {recording.expiresAt && (
                      <div className="bg-orange-50 border border-orange-200 rounded-md p-2 mb-3">
                        <div className="flex items-center gap-2 text-sm">
                          <Timer className="h-4 w-4 text-orange-600" />
                          <div>
                            <strong className="text-orange-900">Recording Expires:</strong>
                            <span className="text-orange-700 ml-1">
                              {formatDistanceToNow(new Date(recording.expiresAt), { addSuffix: true })}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                    <div className="mb-1">
                      <strong>Course:</strong> {recording.courseName}
                    </div>
                    <div className="mb-1">
                      <strong>Trainer:</strong> {recording.trainerName}
                    </div>
                    <div className="mb-1">
                      <strong>Batch:</strong> {recording.batchName}
                    </div>
                    {recording.meetingPassword && (
                      <div className="mb-1">
                        <strong>Recording Password:</strong>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="font-mono bg-gray-100 px-2 py-1 rounded text-xs">
                            {showPasswords[recording._id] ? recording.meetingPassword : '••••••••'}
                          </span>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => togglePasswordVisibility(recording._id)}
                            className="h-6 w-6 p-0"
                          >
                            {showPasswords[recording._id] ? (
                              <EyeOff className="h-3 w-3" />
                            ) : (
                              <Eye className="h-3 w-3" />
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => copyPassword(recording.meetingPassword!)}
                            className="h-6 w-6 p-0"
                          >
                            <Copy className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex w-full gap-2 sm:w-auto">
                    {recording.recordingLink && (
                      <Button
                        size="sm"
                        className="w-full sm:w-auto"
                        onClick={() => window.open(recording.recordingLink, '_blank')}
                        title={recording.meetingPassword ? "You may need to enter the recording password to access this recording" : ""}
                      >
                        <Video className="h-4 w-4 mr-1" />
                        Watch Recording
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default RecordingsTab;
