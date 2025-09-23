
import React, { useState } from 'react';
import { useRecordings } from '@/hooks/useRecordings';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RefreshCw, Video, Calendar, Clock, Filter } from 'lucide-react';
import { format } from 'date-fns';

const Recordings = () => {
  const [filterBy, setFilterBy] = useState<'all' | 'course' | 'batch'>('all');
  const { recordings, loading, syncing, error, refetch, syncRecordings } = useRecordings({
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

  // Group recordings by course
  const groupedRecordings = recordings.reduce((acc, recording) => {
    const courseTitle = recording.batches?.courses?.title || 'Unknown Course';
    if (!acc[courseTitle]) {
      acc[courseTitle] = [];
    }
    acc[courseTitle].push(recording);
    return acc;
  }, {} as Record<string, typeof recordings>);

  if (loading) {
    return (
      <div className="container max-w-6xl p-6">
        <div className="flex justify-between items-center mb-6">
          <Skeleton className="h-8 w-48" />
          <div className="flex gap-2">
            <Skeleton className="h-10 w-32" />
            <Skeleton className="h-10 w-32" />
          </div>
        </div>
        <div className="grid gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container max-w-6xl p-6">
        <div className="text-center py-12">
          <p className="text-red-600 mb-4">Error loading recordings: {error}</p>
          <Button onClick={refetch} variant="outline">
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container max-w-6xl p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">My Recordings</h1>
          <p className="text-gray-600">
            Access all your class recordings from enrolled courses
          </p>
        </div>
        <div className="flex gap-2">
          <Select value={filterBy} onValueChange={(value) => setFilterBy(value as 'all' | 'course' | 'batch')}>
            <SelectTrigger className="w-40">
              <Filter className="h-4 w-4 mr-2" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Recordings</SelectItem>
              <SelectItem value="course">By Course</SelectItem>
              <SelectItem value="batch">By Batch</SelectItem>
            </SelectContent>
          </Select>
          <Button
            onClick={syncRecordings}
            disabled={syncing}
            variant="outline"
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Refresh'}
          </Button>
        </div>
      </div>

      {recordings.length === 0 ? (
        <div className="text-center py-16 bg-gray-50 rounded-lg">
          <Video className="h-16 w-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-xl font-medium text-gray-900 mb-2">No recordings available</h3>
          <p className="text-gray-600 max-w-md mx-auto">
            Class recordings will appear here after your live sessions are recorded. 
            Make sure you're enrolled in courses with scheduled live classes.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {filterBy === 'course' ? (
            // Group by course
            Object.entries(groupedRecordings).map(([courseTitle, courseRecordings]) => (
              <div key={courseTitle} className="space-y-4">
                <h2 className="text-lg font-semibold text-gray-800 border-b pb-2">
                  {courseTitle} ({courseRecordings.length} recording{courseRecordings.length !== 1 ? 's' : ''})
                </h2>
                <div className="grid gap-4">
                  {courseRecordings.map((recording) => (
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
                              <span className="ml-2">• {recording.batches.title}</span>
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
              </div>
            ))
          ) : (
            // Show all recordings in chronological order
            <div className="grid gap-4">
              {recordings
                .sort((a, b) => new Date(b.recording_start).getTime() - new Date(a.recording_start).getTime())
                .map((recording) => (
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
      )}
    </div>
  );
};

export default Recordings;
