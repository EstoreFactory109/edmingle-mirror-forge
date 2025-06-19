
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useRecordings } from '@/hooks/useRecordings';
import { 
  Search, 
  RefreshCw, 
  Download, 
  Play, 
  Calendar, 
  Clock, 
  FileVideo,
  Filter,
  ExternalLink
} from 'lucide-react';
import { format } from 'date-fns';

const Recordings: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCourse, setSelectedCourse] = useState<string>('');
  const [selectedBatch, setSelectedBatch] = useState<string>('');
  
  const { recordings, loading, syncing, error, refetch, syncRecordings } = useRecordings({
    courseId: selectedCourse || undefined,
    batchId: selectedBatch || undefined
  });

  // Filter recordings based on search term
  const filteredRecordings = recordings.filter(recording =>
    recording.topic.toLowerCase().includes(searchTerm.toLowerCase()) ||
    recording.batches?.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    recording.batches?.courses?.title?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Group recordings by course for better organization
  const recordingsByCourse = filteredRecordings.reduce((acc, recording) => {
    const courseTitle = recording.batches?.courses?.title || 'Unknown Course';
    if (!acc[courseTitle]) {
      acc[courseTitle] = [];
    }
    acc[courseTitle].push(recording);
    return acc;
  }, {} as Record<string, typeof recordings>);

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return 'N/A';
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
  };

  const formatDuration = (minutes?: number) => {
    if (!minutes) return 'N/A';
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  };

  const handlePlayRecording = (recording: any) => {
    if (recording.play_url) {
      window.open(recording.play_url, '_blank');
    } else if (recording.download_url) {
      window.open(recording.download_url, '_blank');
    }
  };

  const handleDownloadRecording = (recording: any) => {
    if (recording.download_url) {
      const link = document.createElement('a');
      link.href = recording.download_url;
      link.download = `${recording.topic}_${recording.file_type}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Live Class Recordings</h1>
          <p className="text-gray-600">
            View and manage recordings from your Zoom live classes
          </p>
        </div>

        {/* Controls */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Filter className="h-5 w-5" />
              Filters & Actions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row gap-4">
              {/* Search */}
              <div className="relative flex-1">
                <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search recordings..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>

              {/* Course Filter */}
              <Select value={selectedCourse} onValueChange={setSelectedCourse}>
                <SelectTrigger className="w-full sm:w-[200px]">
                  <SelectValue placeholder="All Courses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Courses</SelectItem>
                  {/* Course options would be populated from API */}
                </SelectContent>
              </Select>

              {/* Batch Filter */}
              <Select value={selectedBatch} onValueChange={setSelectedBatch}>
                <SelectTrigger className="w-full sm:w-[200px]">
                  <SelectValue placeholder="All Batches" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Batches</SelectItem>
                  {/* Batch options would be populated from API */}
                </SelectContent>
              </Select>

              {/* Actions */}
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={refetch}
                  disabled={loading}
                  className="flex items-center gap-2"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                  Refresh
                </Button>
                
                <Button
                  onClick={syncRecordings}
                  disabled={syncing}
                  className="flex items-center gap-2 bg-pregnancy101-primary hover:bg-pregnancy101-dark"
                >
                  <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? 'Syncing...' : 'Sync from Zoom'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Error State */}
        {error && (
          <Card className="mb-6 border-red-200">
            <CardContent className="pt-6">
              <div className="text-red-600 text-center">
                <p className="font-medium">Error loading recordings</p>
                <p className="text-sm">{error}</p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Loading State */}
        {loading && (
          <Card>
            <CardContent className="pt-6">
              <div className="space-y-4">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="flex items-center space-x-4">
                    <Skeleton className="h-12 w-12 rounded" />
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Recordings Content */}
        {!loading && !error && (
          <>
            {filteredRecordings.length === 0 ? (
              <Card>
                <CardContent className="pt-6">
                  <div className="text-center py-12">
                    <FileVideo className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">
                      No recordings found
                    </h3>
                    <p className="text-gray-500 mb-4">
                      {searchTerm || selectedCourse || selectedBatch
                        ? 'Try adjusting your filters to see more results.'
                        : 'Recordings will appear here after your live classes are completed.'}
                    </p>
                    <Button
                      onClick={syncRecordings}
                      disabled={syncing}
                      className="bg-pregnancy101-primary hover:bg-pregnancy101-dark"
                    >
                      Sync Recordings from Zoom
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-6">
                {Object.entries(recordingsByCourse).map(([courseTitle, courseRecordings]) => (
                  <Card key={courseTitle}>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <FileVideo className="h-5 w-5" />
                        {courseTitle}
                        <Badge variant="secondary">
                          {courseRecordings.length} recording{courseRecordings.length !== 1 ? 's' : ''}
                        </Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Recording</TableHead>
                            <TableHead>Batch</TableHead>
                            <TableHead>Date & Time</TableHead>
                            <TableHead>Duration</TableHead>
                            <TableHead>File Type</TableHead>
                            <TableHead>Size</TableHead>
                            <TableHead>Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {courseRecordings.map((recording) => (
                            <TableRow key={recording.id}>
                              <TableCell>
                                <div>
                                  <p className="font-medium">{recording.topic}</p>
                                  <Badge 
                                    variant={recording.status === 'completed' ? 'default' : 'secondary'}
                                    className="mt-1"
                                  >
                                    {recording.status}
                                  </Badge>
                                </div>
                              </TableCell>
                              <TableCell>
                                {recording.batches?.title || 'N/A'}
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <Calendar className="h-4 w-4 text-gray-400" />
                                  <div>
                                    <p className="text-sm">
                                      {format(new Date(recording.recording_start), 'MMM d, yyyy')}
                                    </p>
                                    <p className="text-xs text-gray-500 flex items-center gap-1">
                                      <Clock className="h-3 w-3" />
                                      {format(new Date(recording.recording_start), 'h:mm a')}
                                    </p>
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell>
                                {formatDuration(recording.duration)}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline">
                                  {recording.file_type}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                {formatFileSize(recording.file_size)}
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handlePlayRecording(recording)}
                                    className="flex items-center gap-1"
                                  >
                                    <Play className="h-3 w-3" />
                                    Play
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleDownloadRecording(recording)}
                                    className="flex items-center gap-1"
                                  >
                                    <Download className="h-3 w-3" />
                                    Download
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </>
        )}

        {/* Summary Stats */}
        {!loading && !error && filteredRecordings.length > 0 && (
          <Card className="mt-6">
            <CardContent className="pt-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-center">
                <div>
                  <p className="text-2xl font-bold text-pregnancy101-primary">
                    {filteredRecordings.length}
                  </p>
                  <p className="text-sm text-gray-600">Total Recordings</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-pregnancy101-primary">
                    {Object.keys(recordingsByCourse).length}
                  </p>
                  <p className="text-sm text-gray-600">Courses</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-pregnancy101-primary">
                    {formatDuration(
                      filteredRecordings.reduce((sum, r) => sum + (r.duration || 0), 0)
                    )}
                  </p>
                  <p className="text-sm text-gray-600">Total Duration</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-pregnancy101-primary">
                    {formatFileSize(
                      filteredRecordings.reduce((sum, r) => sum + (r.file_size || 0), 0)
                    )}
                  </p>
                  <p className="text-sm text-gray-600">Total Size</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default Recordings;
