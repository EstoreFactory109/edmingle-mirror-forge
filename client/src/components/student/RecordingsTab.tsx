
import React from 'react';
import { useRecordings, Recording } from '@/hooks/useRecordings';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { RefreshCw, Video, Calendar, Clock } from 'lucide-react';
import { format } from 'date-fns';

interface RecordingsTabProps {
  courseId?: string;
  batchId?: string;
}

const RecordingsTab: React.FC<RecordingsTabProps> = ({ courseId, batchId }) => {
  const { recordings, loading, syncing, error, refetch, syncRecordings } = useRecordings({
    courseId,
    batchId,
    autoSync: false
  });

  const formatDuration = (seconds?: number) => {
    if (!seconds) return 'Unknown';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return 'Unknown';
    const mb = bytes / (1024 * 1024);
    return mb > 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb.toFixed(1)} MB`;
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
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-semibold">Class Recordings</h2>
          <p className="text-gray-600 text-sm">
            {recordings.length} recording{recordings.length !== 1 ? 's' : ''} available
          </p>
        </div>
        <Button
          onClick={syncRecordings}
          disabled={syncing}
          variant="outline"
          size="sm"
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
            <Card key={recording.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <CardTitle className="text-lg mb-1">{recording.topic}</CardTitle>
                    <div className="flex items-center gap-4 text-sm text-gray-600">
                      <div className="flex items-center gap-1">
                        <Calendar className="h-4 w-4" />
                        {format(new Date(recording.recording_start), 'MMM dd, yyyy')}
                      </div>
                      <div className="flex items-center gap-1">
                        <Clock className="h-4 w-4" />
                        {format(new Date(recording.recording_start), 'h:mm a')}
                      </div>
                      {recording.duration && (
                        <Badge variant="secondary">
                          {formatDuration(recording.duration)}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <Badge variant={recording.status === 'completed' ? 'default' : 'secondary'}>
                    {recording.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="flex justify-between items-center">
                  <div className="text-sm text-gray-600">
                    {recording.file_type.toUpperCase()} • {formatFileSize(recording.file_size)}
                    {recording.batches && (
                      <span className="ml-2">
                        • {recording.batches.title}
                        {recording.batches.courses && (
                          <span> - {recording.batches.courses.title}</span>
                        )}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {recording.play_url && (
                      <Button
                        size="sm"
                        onClick={() => window.open(recording.play_url, '_blank')}
                      >
                        <Video className="h-4 w-4 mr-1" />
                        Watch
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => window.open(recording.download_url, '_blank')}
                    >
                      Download
                    </Button>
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
