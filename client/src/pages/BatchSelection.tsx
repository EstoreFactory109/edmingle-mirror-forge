import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, Calendar, Users, Clock, CheckCircle2, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import BatchService, { Batch } from '@/services/BatchService';
import { API_BASE_URL } from '@/lib/api-config';
import { useAppSelector } from '@/store/hooks';
import { getAccessToken } from '@/lib/utils';

const BatchSelection = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const reduxUser = useAppSelector(state => state.user.user);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrollingBatchId, setEnrollingBatchId] = useState<string | null>(null);
  
  const courseId = searchParams.get('courseId');
  const courseName = searchParams.get('courseName');

  useEffect(() => {
    if (!courseId) {
      toast.error('Course ID is missing');
      navigate('/');
      return;
    }

    if (!reduxUser?.userId) {
      toast.error('Please log in to select a batch');
      navigate('/auth/login');
      return;
    }

    fetchBatches();
  }, [courseId, reduxUser]);

  const fetchBatches = async () => {
    try {
      setLoading(true);
      const response = await BatchService.getBatchesByCourseId(courseId!);
      
      if (response.success && response.data) {
        setBatches(response.data);
      } else {
        toast.error(response.message || 'Failed to fetch batches');
      }
    } catch (error) {
      console.error('Error fetching batches:', error);
      toast.error('An error occurred while fetching batches');
    } finally {
      setLoading(false);
    }
  };

  const handleEnroll = async (batch: Batch) => {
    if (!reduxUser?.userId) {
      toast.error('Please log in to enroll');
      return;
    }

    const batchId = batch._id || batch.id;
    if (!batchId) {
      toast.error('Invalid batch ID');
      return;
    }

    // Check if batch is full
    const currentStudents = Array.isArray(batch.students) ? batch.students.length : 0;
    if (currentStudents >= batch.max_students) {
      toast.error('This batch is full. Please select another batch.');
      return;
    }

    // Check if student is already in this batch
    const studentId = reduxUser.userId;
    if (Array.isArray(batch.students)) {
      const isAlreadyEnrolled = batch.students.some((id: string) => 
        id?.toString() === studentId?.toString()
      );
      if (isAlreadyEnrolled) {
        toast.info('You are already enrolled in this batch');
        navigate('/student/courses');
        return;
      }
    }

    try {
      setEnrollingBatchId(batchId);
      
      // Get current batch data
      const batchResponse = await fetch(`${API_BASE_URL}/batch/batch-by-id/${batchId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        credentials: 'include'
      });

      if (!batchResponse.ok) {
        throw new Error('Failed to fetch current batch data');
      }

      const batchData = await batchResponse.json();
      const currentBatch = batchData.data?.batch || batchData.data;
      
      if (!currentBatch) {
        throw new Error('Batch data not found');
      }

      // Add the student to the students array
      const currentStudents = currentBatch.students || [];
      const updatedStudents = [...currentStudents, studentId];

      // Update the batch with the new student
      const updateResponse = await fetch(`${API_BASE_URL}/batch/update-batch/${batchId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${reduxUser.accessToken || ''}`,
        },
        credentials: 'include',
        body: JSON.stringify({
          students: updatedStudents
        })
      });

      if (!updateResponse.ok) {
        const errorText = await updateResponse.text();
        throw new Error(`Failed to enroll: ${errorText}`);
      }

      toast.success('Successfully enrolled in the batch!');
      
      // Redirect to student courses page after a short delay
      setTimeout(() => {
        navigate('/student/courses');
      }, 1500);

    } catch (error: any) {
      console.error('Error enrolling in batch:', error);
      toast.error(error.message || 'Failed to enroll in batch. Please try again.');
    } finally {
      setEnrollingBatchId(null);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    });
  };

  const formatTime = (timeString: string) => {
    const [hours, minutes] = timeString.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${displayHour}:${minutes} ${ampm}`;
  };

  const getDayName = (dayOfWeek: number): string => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[dayOfWeek] || 'Unknown';
  };

  const getBatchStatus = (startDate: string, endDate: string): 'upcoming' | 'ongoing' | 'completed' => {
    const now = new Date();
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (now < start) return 'upcoming';
    if (now > end) return 'completed';
    return 'ongoing';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-primary" />
          <p className="text-gray-600">Loading batches...</p>
        </div>
      </div>
    );
  }

  if (batches.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <h1 className="text-2xl font-bold text-gray-800">No Batches Available</h1>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-gray-600 text-center">
              There are no batches available for this course at the moment.
            </p>
            <Button onClick={() => navigate('/')} className="w-full">
              Go to Home
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleBack = () => {
    // Try to go back in history, fallback to home if no history
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-6xl mx-auto">
        <div className="mb-8">
          <Button
            variant="ghost"
            onClick={handleBack}
            className="mb-4"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Select a Batch</h1>
          {courseName && (
            <p className="text-gray-600">
              Choose a batch for: <span className="font-semibold">{decodeURIComponent(courseName)}</span>
            </p>
          )}
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {batches.map((batch) => {
            const batchId = batch._id || batch.id;
            const isEnrolling = enrollingBatchId === batchId;
            const currentStudents = Array.isArray(batch.students) ? batch.students.length : 0;
            const isFull = currentStudents >= batch.max_students;
            const status = getBatchStatus(batch.start_date, batch.end_date);
            const studentId = reduxUser?.userId;
            const isAlreadyEnrolled = Array.isArray(batch.students) && studentId && 
              batch.students.some((id: string) => id?.toString() === studentId?.toString());

            return (
              <Card key={batchId} className="hover:shadow-lg transition-shadow">
                <CardHeader>
                  <CardTitle className="text-xl">{batch.title}</CardTitle>
                  <CardDescription>{batch.description || 'No description available'}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Batch Details */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <Calendar className="w-4 h-4" />
                      <span>
                        {formatDate(batch.start_date)} - {formatDate(batch.end_date)}
                      </span>
                    </div>
                    
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <Users className="w-4 h-4" />
                      <span>
                        {currentStudents} / {batch.max_students} students
                      </span>
                    </div>

                    {batch.schedule && batch.schedule.length > 0 && (
                      <div className="space-y-1">
                        {batch.schedule.map((schedule: any, index: number) => (
                          <div key={index} className="flex items-center gap-2 text-sm text-gray-600">
                            <Clock className="w-4 h-4" />
                            <span>
                              {getDayName(schedule.day_of_week)}: {formatTime(schedule.start_time)} - {formatTime(schedule.end_time)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        status === 'upcoming' 
                          ? 'bg-blue-100 text-blue-800' 
                          : status === 'ongoing'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-gray-100 text-gray-800'
                      }`}>
                        {status.charAt(0).toUpperCase() + status.slice(1)}
                      </span>
                    </div>
                  </div>

                  {/* Trainer Info */}
                  {batch.trainer_id && typeof batch.trainer_id === 'object' && (
                    <div className="text-sm text-gray-600">
                      <span className="font-medium">Trainer: </span>
                      <span>
                        {batch.trainer_id.first_name} {batch.trainer_id.last_name}
                      </span>
                    </div>
                  )}

                  {/* Enrollment Button */}
                  <Button
                    onClick={() => handleEnroll(batch)}
                    disabled={isEnrolling || isFull || isAlreadyEnrolled}
                    className="w-full"
                    variant={isAlreadyEnrolled ? "outline" : "default"}
                  >
                    {isEnrolling ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Enrolling...
                      </>
                    ) : isAlreadyEnrolled ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 mr-2" />
                        Already Enrolled
                      </>
                    ) : isFull ? (
                      'Batch Full'
                    ) : (
                      'Enroll in this Batch'
                    )}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default BatchSelection;

