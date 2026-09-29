
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAllRecordings } from '@/hooks/useRecordingData';
import { 
  Search, 
  RefreshCw, 
  Play, 
  FileVideo,
  Filter,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Copy,
  Timer
} from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';

const Recordings: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>({});
  
  const { data: recordingsData, isLoading: loading, error, refetch } = useAllRecordings(currentPage, pageSize);

  const recordings = recordingsData?.recordings || [];
  const totalCount = recordingsData?.totalCount || 0;
  const totalPages = recordingsData?.totalPages || 0;

  // Filter recordings based on search term
  const filteredRecordings = recordings.filter(recording =>
    recording.courseName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    recording.batchName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    recording.trainerName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Pagination handlers
  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handlePageSizeChange = (newPageSize: string) => {
    setPageSize(Number(newPageSize));
    setCurrentPage(1); // Reset to first page when changing page size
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

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Guided Class Recordings</h1>
          <p className="text-gray-600">
            View and manage recordings from your Zoom live classes
          </p>
        </div>

        {/* Controls */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Filter className="h-5 w-5" />
              Search & Actions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row gap-4">
              {/* Search */}
              <div className="relative flex-1">
                <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search by course name, batch name, or trainer..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>

              {/* Page Size Selector */}
              <Select value={pageSize.toString()} onValueChange={handlePageSizeChange}>
                <SelectTrigger className="w-full sm:w-[120px]">
                  <SelectValue placeholder="Page Size" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10 per page</SelectItem>
                  <SelectItem value="25">25 per page</SelectItem>
                  <SelectItem value="50">50 per page</SelectItem>
                </SelectContent>
              </Select>

              {/* Actions */}
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => refetch()}
                  disabled={loading}
                  className="flex items-center gap-2"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                  Refresh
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
                <p className="text-sm">
                  {error instanceof Error ? error.message : String(error)}
                </p>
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
                      {searchTerm
                        ? 'Try adjusting your search term to see more results.'
                        : 'Recordings will appear here after your guided classes are completed.'}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileVideo className="h-5 w-5" />
                    Guided Class Recordings
                    <Badge variant="secondary">
                      {totalCount} recording{totalCount !== 1 ? 's' : ''}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Course Name</TableHead>
                        <TableHead>Batch Name</TableHead>
                        <TableHead>Batch Timing</TableHead>
                        <TableHead>Trainer</TableHead>
                        <TableHead>Recording Password</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredRecordings.map((recording) => (
                        <TableRow key={recording._id}>
                          <TableCell>
                            <div>
                              <p className="font-medium">{recording.courseName}</p>
                            </div>
                          </TableCell>
                          <TableCell>
                            {recording.batchName}
                          </TableCell>
                          <TableCell>
                            <span className="text-sm">{recording.batchTiming}</span>
                          </TableCell>
                          <TableCell>
                            {recording.trainerName}
                          </TableCell>
                          <TableCell>
                            {recording.meetingPassword ? (
                              <div className="flex items-center gap-2">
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
                            ) : (
                              <span className="text-gray-400 text-sm">No password</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <Badge variant={recording.isExpired ? "destructive" : "secondary"}>
                                {recording.isExpired ? 'Expired' : 'Available'}
                              </Badge>
                              {recording.expiresAt && (
                                <div className={`flex items-center gap-1 text-xs ${recording.isExpired ? 'text-red-600' : 'text-orange-600'}`}>
                                  <Timer className="h-3 w-3" />
                                  <span>{recording.isExpired ? 'Hidden from students' : `${formatDistanceToNow(new Date(recording.expiresAt), { addSuffix: true })}`}</span>
                                </div>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handlePlayRecording(recording)}
                              className="flex items-center gap-1"
                              title={recording.meetingPassword ? "You may need to enter the recording password to access this recording" : ""}
                            >
                              <Play className="h-3 w-3" />
                              Play
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </>
        )}

        {/* Pagination Controls */}
        {!loading && !error && totalPages > 1 && (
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

        {/* Summary Stats */}
        {!loading && !error && filteredRecordings.length > 0 && (
          <Card className="mt-6">
            <CardContent className="pt-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
                <div>
                  <p className="text-2xl font-bold text-pregnancy101-primary">
                    {totalCount}
                  </p>
                  <p className="text-sm text-gray-600">Total Recordings</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-pregnancy101-primary">
                    {new Set(filteredRecordings.map(r => r.courseName)).size}
                  </p>
                  <p className="text-sm text-gray-600">Courses</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-pregnancy101-primary">
                    {new Set(filteredRecordings.map(r => r.trainerName)).size}
                  </p>
                  <p className="text-sm text-gray-600">Trainers</p>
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
