import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ArrowLeft,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  GraduationCap,
  Loader2,
  Sparkles,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import BatchService, { Batch } from '@/services/BatchService';
import { useAuth } from '@/contexts/AuthContext';

const STATUS_STYLES = {
  upcoming: 'bg-blue-50 text-pregnancy101-primary border-pregnancy101-light',
  ongoing: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  completed: 'bg-gray-100 text-gray-600 border-gray-200',
} as const;

const BatchSelection = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Auth comes from useAuth, NOT straight from Redux: the store has no
  // persistence, so on a refresh / deep link / redirect back from the payment
  // gateway it is empty until AuthProvider's effect rehydrates it from
  // localStorage. AuthProvider is a parent, so its effect runs AFTER this one —
  // reading Redux directly here logged valid sessions out mid-purchase. `loading`
  // is what tells us hydration has actually settled. (Same fix as commit 9273e0f
  // for MaterialSelectionDialog.)
  const { user, loading: authLoading } = useAuth();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrollingBatchId, setEnrollingBatchId] = useState<string | null>(null);

  const courseId = searchParams.get('courseId');
  const courseName = searchParams.get('courseName');
  const decodedCourseName = courseName ? decodeURIComponent(courseName) : null;
  const studentId = user?.id;

  useEffect(() => {
    if (!courseId) {
      toast.error('Course ID is missing');
      navigate('/');
      return;
    }

    // Wait for auth to settle before deciding the user is logged out.
    if (authLoading) return;

    if (!studentId) {
      toast.error('Please log in to select a batch');
      navigate('/auth/login');
      return;
    }

    fetchBatches();
  }, [courseId, authLoading, studentId]);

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
    if (!studentId) {
      toast.error('Please log in to enroll');
      return;
    }

    const batchId = batch._id || batch.id;
    if (!batchId) {
      toast.error('Invalid batch ID');
      return;
    }

    // Cheap UX pre-checks off the list we already fetched. The server re-checks
    // both — it is the authority, since this list can be seconds out of date.
    const currentStudents = Array.isArray(batch.students) ? batch.students.length : 0;
    if (currentStudents >= batch.max_students) {
      toast.error('This batch is full. Please select another batch.');
      return;
    }

    if (Array.isArray(batch.students)) {
      const isAlreadyEnrolled = batch.students.some(
        (id: string) => id?.toString() === studentId?.toString()
      );
      if (isAlreadyEnrolled) {
        toast.info('You are already enrolled in this batch');
        navigate('/student/courses');
        return;
      }
    }

    try {
      setEnrollingBatchId(batchId);

      const response = await BatchService.joinBatch(batchId);

      if (!response.success) {
        // The server owns capacity, enrollment and expiry checks, so its message
        // is the useful one ("This batch is full", "…has expired", …).
        toast.error(response.message || 'Failed to enroll in batch. Please try again.');
        // A full or otherwise stale batch means our list is behind — refresh it
        // so seat counts reflect reality before the next attempt.
        if (response.status === 409) {
          fetchBatches();
        }
        return;
      }

      toast.success('Successfully enrolled in the batch!');

      setTimeout(() => {
        navigate('/student/courses');
      }, 1500);
    } catch (error: unknown) {
      console.error('Error enrolling in batch:', error);
      const message = error instanceof Error ? error.message : 'Failed to enroll in batch. Please try again.';
      toast.error(message);
    } finally {
      setEnrollingBatchId(null);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const formatTime = (timeString: string) => {
    const [hours, minutes] = timeString.split(':');
    const hour = parseInt(hours, 10);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${displayHour}:${minutes} ${ampm}`;
  };

  const getDayName = (dayOfWeek: number): string => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return days[dayOfWeek] || '—';
  };

  const getBatchStatus = (startDate: string, endDate: string): 'upcoming' | 'ongoing' | 'completed' => {
    const now = new Date();
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (now < start) return 'upcoming';
    if (now > end) return 'completed';
    return 'ongoing';
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/student/courses');
    }
  };

  const PageShell = ({ children }: { children: React.ReactNode }) => (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-pregnancy101-light/50 via-white to-gray-50">
      <header className="border-b border-gray-100 bg-white/90 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2">
            <img src="/logo.jpg" alt="Pregnancy101" className="h-9 w-9 rounded-full object-cover" />
            <span className="font-bold text-gray-900 hidden sm:inline">Pregnancy101</span>
          </Link>
          <Button variant="ghost" size="sm" onClick={handleBack} className="text-gray-600">
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Back
          </Button>
        </div>
      </header>
      {children}
    </div>
  );

  // authLoading keeps the skeleton up while the session rehydrates, so the page
  // never flashes the "No batches available" empty state at a logged-in user.
  if (authLoading || loading) {
    return (
      <PageShell>
        <main className="flex-1 max-w-5xl mx-auto w-full px-4 py-10">
          <Skeleton className="h-8 w-64 mb-2" />
          <Skeleton className="h-5 w-96 mb-8" />
          <div className="grid gap-5 md:grid-cols-2">
            {[1, 2].map((i) => (
              <Skeleton key={i} className="h-72 rounded-2xl" />
            ))}
          </div>
        </main>
      </PageShell>
    );
  }

  if (batches.length === 0) {
    return (
      <PageShell>
        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="max-w-md w-full text-center rounded-2xl border border-gray-200 bg-white p-8 shadow-lg">
            <div className="w-14 h-14 rounded-full bg-pregnancy101-light flex items-center justify-center mx-auto mb-4">
              <CalendarDays className="w-7 h-7 text-pregnancy101-primary" />
            </div>
            <h1 className="text-xl font-bold text-gray-900 mb-2">No batches available</h1>
            <p className="text-gray-600 text-sm mb-6">
              There are no open batches for this course right now. Please check back later or contact
              support.
            </p>
            <Button
              onClick={() => navigate('/student/courses')}
              className="w-full bg-pregnancy101-primary hover:bg-pregnancy101-dark"
            >
              Go to my courses
            </Button>
          </div>
        </main>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <main className="flex-1 max-w-5xl mx-auto w-full px-4 py-8 sm:py-10">
        {/* Hero */}
        <section className="mb-8 sm:mb-10">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-pregnancy101-primary bg-pregnancy101-light/80 border border-pregnancy101-light rounded-full px-3 py-1 mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            Final step
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 leading-tight">
            Select your batch
          </h1>
          {decodedCourseName && (
            <p className="mt-2 text-gray-600 flex flex-wrap items-center gap-2">
              <GraduationCap className="w-4 h-4 text-pregnancy101-primary flex-shrink-0" />
              <span>
                Course:{' '}
                <span className="font-semibold text-gray-900">{decodedCourseName}</span>
              </span>
            </p>
          )}
          <p className="mt-3 text-sm text-gray-500 max-w-xl">
            Pick a schedule that works for you. Each batch includes live sessions on the days and
            times shown below.
          </p>
        </section>

        {/* Batch grid */}
        <div className="grid gap-5 md:grid-cols-2">
          {batches.map((batch) => {
            const batchId = batch._id || batch.id;
            const isEnrolling = enrollingBatchId === batchId;
            const currentStudents = Array.isArray(batch.students) ? batch.students.length : 0;
            const isFull = currentStudents >= batch.max_students;
            const status = getBatchStatus(batch.start_date, batch.end_date);
            const isAlreadyEnrolled =
              Array.isArray(batch.students) &&
              studentId &&
              batch.students.some((id: string) => id?.toString() === studentId?.toString());
            const seatsLeft = Math.max(0, batch.max_students - currentStudents);
            const fillPercent = Math.min(100, (currentStudents / batch.max_students) * 100);

            const trainer =
              batch.trainer_id && typeof batch.trainer_id === 'object'
                ? batch.trainer_id
                : null;
            const trainerName = trainer
              ? `${trainer.first_name || ''} ${trainer.last_name || ''}`.trim()
              : null;

            return (
              <article
                key={batchId}
                className={`group relative flex flex-col rounded-2xl border-2 bg-white overflow-hidden transition-all duration-200 ${
                  isFull && !isAlreadyEnrolled
                    ? 'border-gray-200 opacity-90'
                    : 'border-gray-200 hover:border-pregnancy101-primary/40 hover:shadow-lg shadow-md shadow-gray-200/60'
                }`}
              >
                {/* Status accent */}
                <div
                  className={`h-1 w-full ${
                    status === 'ongoing'
                      ? 'bg-emerald-500'
                      : status === 'upcoming'
                        ? 'bg-pregnancy101-primary'
                        : 'bg-gray-300'
                  }`}
                />

                <div className="p-5 sm:p-6 flex flex-col flex-1">
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <h2 className="text-lg font-bold text-gray-900 leading-snug">{batch.title}</h2>
                      {batch.description && (
                        <p className="text-sm text-gray-500 mt-1 line-clamp-2">{batch.description}</p>
                      )}
                    </div>
                    <Badge
                      variant="outline"
                      className={`flex-shrink-0 capitalize border ${STATUS_STYLES[status]}`}
                    >
                      {status}
                    </Badge>
                  </div>

                  {/* Dates */}
                  <div className="flex items-start gap-2 text-sm text-gray-600 mb-4 p-3 rounded-lg bg-gray-50">
                    <Calendar className="w-4 h-4 text-pregnancy101-primary mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="font-medium text-gray-800">Course duration</p>
                      <p className="text-gray-600">
                        {formatDate(batch.start_date)} — {formatDate(batch.end_date)}
                      </p>
                    </div>
                  </div>

                  {/* Schedule */}
                  {batch.schedule && batch.schedule.length > 0 && (
                    <div className="mb-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">
                        Weekly schedule
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {batch.schedule.map((schedule, index) => (
                          <span
                            key={schedule._id || index}
                            className="inline-flex items-center gap-1.5 text-xs font-medium bg-pregnancy101-light/60 text-pregnancy101-dark border border-pregnancy101-light rounded-full px-2.5 py-1"
                          >
                            <Clock className="w-3 h-3" />
                            {getDayName(schedule.day_of_week)}{' '}
                            {formatTime(schedule.start_time)}–{formatTime(schedule.end_time)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Trainer */}
                  {trainerName && (
                    <p className="text-sm text-gray-600 mb-4">
                      <span className="font-medium text-gray-800">Instructor:</span> {trainerName}
                    </p>
                  )}

                  {/* Seats */}
                  <div className="mt-auto pt-4 border-t border-gray-100">
                    <div className="flex items-center justify-between text-sm mb-2">
                      <span className="flex items-center gap-1.5 text-gray-600">
                        <Users className="w-4 h-4" />
                        {currentStudents} / {batch.max_students} enrolled
                      </span>
                      {!isFull && !isAlreadyEnrolled && (
                        <span className="text-emerald-600 font-medium text-xs">
                          {seatsLeft} seat{seatsLeft !== 1 ? 's' : ''} left
                        </span>
                      )}
                    </div>
                    <div className="h-2 rounded-full bg-gray-100 overflow-hidden mb-4">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isFull ? 'bg-red-400' : fillPercent > 80 ? 'bg-amber-400' : 'bg-pregnancy101-primary'
                        }`}
                        style={{ width: `${fillPercent}%` }}
                      />
                    </div>

                    <Button
                      onClick={() => handleEnroll(batch)}
                      disabled={isEnrolling || isFull || isAlreadyEnrolled}
                      className={`w-full h-11 font-semibold ${
                        isAlreadyEnrolled
                          ? ''
                          : isFull
                            ? ''
                            : 'bg-[#eaa351] hover:bg-[#d4943f] text-white shadow-md'
                      }`}
                      variant={
                        isAlreadyEnrolled ? 'outline' : isFull ? 'secondary' : 'default'
                      }
                    >
                      {isEnrolling ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Enrolling...
                        </>
                      ) : isAlreadyEnrolled ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600" />
                          Already enrolled
                        </>
                      ) : isFull ? (
                        'Batch full'
                      ) : (
                        'Select this batch'
                      )}
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <p className="text-center text-xs text-gray-400 mt-8">
          Need help choosing? Contact our support team after enrollment.
        </p>
      </main>
    </PageShell>
  );
};

export default BatchSelection;
