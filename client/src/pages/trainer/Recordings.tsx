import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTrainerRecordings } from '@/hooks/useRecordingData';
import { Video, Calendar, Clock, Search, Eye, ChevronLeft, ChevronRight, RefreshCw, EyeOff, Copy, Timer } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';

const TrainerRecordings = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>({});
  
  const { data: recordingsData, isLoading: loading, error, refetch } = useTrainerRecordings(currentPage, pageSize);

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

  const filteredRecordings = recordings.filter(recording =>
    recording.courseName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    recording.batchName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    recording.trainerName.toLowerCase().includes(searchTerm.toLowerCase())
  );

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
      <div className="p-6 max-w-7xl mx-auto">
        <div className="mb-6">
          <Skeleton className="h-8 w-48 mb-2" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(6)].map((_, i) => (
            <Skeleton key={i} className="h-64 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="text-center py-12">
          <p className="text-red-600 mb-4">Error loading recordings: {error.message}</p>
          <Button onClick={() => refetch()} variant="outline">
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Class Recordings</h1>
        <p className="text-gray-600 mt-2">Manage and view your class recordings</p>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-col md:flex-row gap-4">
        <div className="flex-1">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
            <Input
              type="text"
              placeholder="Search recordings..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>
        
        <Select value={pageSize.toString()} onValueChange={handlePageSizeChange}>
          <SelectTrigger className="w-40">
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
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Recordings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredRecordings.length > 0 ? (
          filteredRecordings.map((recording) => (
            <Card key={recording._id} className="hover:shadow-lg transition-shadow">
              <CardHeader>
                <div className="flex justify-between items-start">
                  <Video className="h-8 w-8 text-pregnancy101-primary" />
                  <div className="flex flex-col items-end gap-1">
                    <Badge variant={recording.isExpired ? "destructive" : "secondary"}>
                      {recording.isExpired ? 'Expired for Students' : 'Available'}
                    </Badge>
                    {recording.expiresAt && (
                      <div className={`flex items-center gap-1 text-xs ${recording.isExpired ? 'text-red-600' : 'text-orange-600'}`}>
                        <Timer className="h-3 w-3" />
                        <span>{recording.isExpired ? 'Expired' : `Expires ${formatDistanceToNow(new Date(recording.expiresAt), { addSuffix: true })}`}</span>
                      </div>
                    )}
                  </div>
                </div>
                <CardTitle className="text-lg mt-2">{recording.courseName}</CardTitle>
                <p className="text-sm text-gray-500">{recording.batchName}</p>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-600 mb-3">
                  <strong>Trainer:</strong> {recording.trainerName}
                </p>
                
                {recording.meetingPassword && (
                  <div className="text-sm text-gray-600 mb-3">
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
                
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center text-gray-500">
                      <Calendar className="h-4 w-4 mr-1" />
                      Start Date
                    </span>
                    <span className="font-medium">{format(new Date(recording.startDate), 'MMM dd, yyyy')}</span>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500">
                      Timing
                    </span>
                    <span className="font-medium text-sm">{recording.batchTiming}</span>
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => handlePlayRecording(recording)}
                    title={recording.meetingPassword ? "You may need to enter the recording password to access this recording" : ""}
                  >
                    <Eye className="h-4 w-4 mr-1" />
                    View Recording
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <div className="col-span-full text-center py-12">
            <Video className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">
              {searchTerm
                ? 'No recordings found matching your criteria' 
                : 'No recordings available yet'}
            </p>
          </div>
        )}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <Card className="mt-6">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div className="text-sm text-gray-600">
                Showing {((currentPage - 1) * pageSize) + 1} to {Math.min(currentPage * pageSize, totalCount)} of {totalCount} recordings
              </div>
              <div className="flex items-center gap-2">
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

export default TrainerRecordings;
