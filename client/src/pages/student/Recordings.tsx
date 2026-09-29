
import React, { useState } from 'react';
import { useStudentRecordings } from '@/hooks/useRecordingData';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RefreshCw, Video, Calendar, Clock, Filter, ChevronLeft, ChevronRight, Eye, EyeOff, Copy, Timer } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';

const Recordings = () => {
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>({});
  
  const { data: recordingsData, isLoading: loading, error, refetch } = useStudentRecordings(currentPage, pageSize);

  const recordings = recordingsData?.recordings || [];
  const totalCount = recordingsData?.totalCount || 0;
  const totalPages = recordingsData?.totalPages || 0;

  // Pagination handlers
  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handlePageSizeChange = (newPageSize: string) => {
    setPageSize(Number(newPageSize));
    setCurrentPage(1);
  };

  const handlePlayRecording = (recording: any) => {
    if (recording.recordingLink) {
      window.open(recording.recordingLink, '_blank');
    }
  };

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

  if (loading) {
    return (
      <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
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
      <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
        <div className="text-center py-12">
          <p className="text-red-600 mb-4">
            Error loading recordings: {error instanceof Error ? error.message : 'An unknown error occurred'}
          </p>
          <Button onClick={refetch} variant="outline">
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-gray-800 sm:text-2xl">My Recordings</h1>
          <p className="text-gray-600 text-sm sm:text-base">
            Access all your class recordings from enrolled courses.
            <span className="text-orange-600 text-sm ml-0 sm:ml-1 block sm:inline mt-1 sm:mt-0">Recordings are available for 36 hours after the class.</span>
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row shrink-0">
          <Select value={pageSize.toString()} onValueChange={handlePageSizeChange}>
            <SelectTrigger className="w-full sm:w-40">
              <SelectValue placeholder="Page Size" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="10">10 per page</SelectItem>
              <SelectItem value="25">25 per page</SelectItem>
              <SelectItem value="50">50 per page</SelectItem>
            </SelectContent>
          </Select>
          <Button
            onClick={() => refetch()}
            disabled={loading}
            variant="outline"
            className="w-full sm:w-auto"
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {recordings.length === 0 ? (
        <div className="text-center py-16 bg-gray-50 rounded-lg">
          <Video className="h-16 w-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-xl font-medium text-gray-900 mb-2">No recordings available</h3>
          <p className="text-gray-600 max-w-md mx-auto">
            Class recordings will appear here after your live sessions are recorded. 
            Make sure you're enrolled in courses with scheduled guided classes.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
                <div className="grid gap-4">
            {recordings.map((recording) => (
              <Card key={recording._id} className="hover:shadow-md transition-shadow">
                      <CardHeader className="pb-3">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 flex-1">
                      <CardTitle className="text-lg mb-1 break-words">{recording.courseName}</CardTitle>
                            <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600 sm:gap-4">
                              <div className="flex items-center gap-1">
                                <Calendar className="h-4 w-4" />
                          {format(new Date(recording.startDate), 'MMM dd, yyyy')}
                              </div>
                              <div className="flex items-center gap-1">
                          {recording.batchTiming}
                              </div>
                                <Badge variant="secondary">
                          {recording.batchName}
                                </Badge>
                            </div>
                          </div>
                    <Badge variant="default">
                      Available
                    </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="pt-0">
                        <div className="space-y-3">
                          {recording.expiresAt && (
                            <div className="bg-orange-50 border border-orange-200 rounded-md p-3 mb-3">
                              <div className="flex items-center gap-2 text-sm">
                                <Timer className="h-4 w-4 text-orange-600" />
                                <div>
                                  <strong className="text-orange-900">Recording Expires:</strong>
                                  <span className="text-orange-700 ml-1">
                                    {formatDistanceToNow(new Date(recording.expiresAt), { addSuffix: true })}
                                  </span>
                                  <span className="text-orange-600 ml-1">
                                    ({format(new Date(recording.expiresAt), 'MMM dd, yyyy h:mm a')})
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}
                          <div className="text-sm text-gray-600">
                            <strong>Trainer:</strong> {recording.trainerName}
                          </div>
                          {recording.meetingPassword && (
                            <div className="text-sm text-gray-600">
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
                                  onClick={() => copyPassword(recording.meetingPassword)}
                                  className="h-6 w-6 p-0"
                                >
                                  <Copy className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>
                          )}
                          <div className="flex justify-end">
                            <Button
                              size="sm"
                              onClick={() => handlePlayRecording(recording)}
                              title={recording.meetingPassword ? "You may need to enter the recording password to access this recording" : ""}
                            >
                              <Video className="h-4 w-4 mr-1" />
                              Watch Recording
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <Card className="mt-6">
          <CardContent className="pt-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="text-sm text-gray-600 text-center sm:text-left">
                Showing {((currentPage - 1) * pageSize) + 1} to {Math.min(currentPage * pageSize, totalCount)} of {totalCount} recordings
                        </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                            <Button
                  variant="outline"
                              size="sm"
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="flex items-center gap-1"
                            >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                            </Button>
                
                {/* Page numbers */}
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let pageNum;
                    if (totalPages <= 5) {
                      pageNum = i + 1;
                    } else if (currentPage <= 3) {
                      pageNum = i + 1;
                    } else if (currentPage >= totalPages - 2) {
                      pageNum = totalPages - 4 + i;
                    } else {
                      pageNum = currentPage - 2 + i;
                    }
                    
                    return (
                          <Button
                        key={pageNum}
                        variant={currentPage === pageNum ? "default" : "outline"}
                            size="sm"
                        onClick={() => handlePageChange(pageNum)}
                        className="w-8 h-8 p-0"
                      >
                        {pageNum}
                      </Button>
                    );
                  })}
                </div>
                
                <Button
                            variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="flex items-center gap-1"
                          >
                  Next
                  <ChevronRight className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
      )}
    </div>
  );
};

export default Recordings;
