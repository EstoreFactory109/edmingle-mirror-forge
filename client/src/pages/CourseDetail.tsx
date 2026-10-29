import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { RootState, AppDispatch } from '@/store/store';
import { fetchAllCourses } from '@/store/slices/coursesSlice';
import { createCheckoutUrl } from '@/utils/checkoutHelpers';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Gift,
  Users,
  VolumeX,
} from 'lucide-react';
import { formatCourseContentHtml } from '@/utils/formatUtils';

type PricingPlan = {
  duration: number;
  durationType: 'daily' | 'weekly' | 'monthly';
  amount: number;
  id?: string;
};

// Convert any common YouTube URL form into an embeddable URL.
// Returns null when the link can't be parsed, so the UI can fall back gracefully.
const getYouTubeEmbedUrl = (url?: string, muted = true): string | null => {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\./, '');
    let videoId = '';

    if (host === 'youtu.be') {
      videoId = parsed.pathname.slice(1);
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v') || '';
      } else if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.split('/embed/')[1] || '';
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/shorts/')[1] || '';
      } else if (parsed.pathname.startsWith('/live/')) {
        videoId = parsed.pathname.split('/live/')[1] || '';
      }
    }

    videoId = videoId.split('/')[0].split('?')[0];
    if (!videoId) return null;
    // Browsers only allow autoplay WITH sound after a user gesture; muted autoplay always
    // works. We start muted so it reliably plays, then reload unmuted on the unmute click.
    const params = `autoplay=1&playsinline=1${muted ? '&mute=1' : ''}`;
    return `https://www.youtube.com/embed/${videoId}?${params}`;
  } catch {
    return null;
  }
};

const formatDurationLabel = (duration: number, durationType: string) => {
  const unit =
    durationType === 'daily' ? 'day' : durationType === 'weekly' ? 'week' : 'month';
  return `${duration} ${unit}${duration > 1 ? 's' : ''}`;
};

const CourseDetail = () => {
  const { id } = useParams<{ id: string }>();
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { courses, loading: coursesLoading } = useSelector(
    (state: RootState) => state.courses
  );
  const { user } = useSelector((state: RootState) => state.user);
  const [enrolling, setEnrolling] = useState(false);
  const [startingTrial, setStartingTrial] = useState(false);
  // True if the logged-in user already has an enrollment for this course (active trial,
  // expired trial, or purchased) — used to hide the "Start Free Trial" button.
  const [hasEnrollment, setHasEnrollment] = useState(false);
  const [selectedPricing, setSelectedPricing] = useState<PricingPlan | null>(null);
  const [sharedCourse, setSharedCourse] = useState<any | null>(null);
  const [sharedLoading, setSharedLoading] = useState(false);
  // The intro video autoplays muted (browsers block autoplay with sound until the user
  // interacts). Clicking "unmute" is that interaction, so we reload the embed with audio.
  const [videoMuted, setVideoMuted] = useState(true);

  useEffect(() => {
    if (!token && courses.length === 0) {
      dispatch(fetchAllCourses());
    }
  }, [dispatch, courses.length, token]);

  useEffect(() => {
    let cancelled = false;
    const fetchSharedCourse = async () => {
      if (!token) return;
      try {
        setSharedLoading(true);
        const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.course.getByShare}/${encodeURIComponent(token)}`, {
          headers: {
            'Content-Type': 'application/json',
            ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
          },
          credentials: 'include',
        });
        const body = await response.json().catch(() => null);
        if (!response.ok) throw new Error(body?.message || 'Course not found');
        if (!cancelled) setSharedCourse(body.data?.course || null);
      } catch (error) {
        console.error('Shared course fetch error:', error);
        if (!cancelled) setSharedCourse(null);
      } finally {
        if (!cancelled) setSharedLoading(false);
      }
    };
    fetchSharedCourse();
    return () => { cancelled = true; };
  }, [token]);

  const course = sharedCourse || courses.find((c) => c._id === id);

  useEffect(() => {
    if (course && Array.isArray(course.price) && course.price.length > 0) {
      const validPricing = course.price.find(
        (pricing) =>
          pricing &&
          typeof pricing.duration === 'number' &&
          typeof pricing.amount === 'number'
      );
      if (validPricing) {
        setSelectedPricing({
          duration: validPricing.duration,
          durationType: (validPricing.durationType || 'monthly') as PricingPlan['durationType'],
          amount: validPricing.amount,
          id: validPricing._id,
        });
      }
    }
  }, [course]);

  // Unauthenticated visitors (e.g. someone who opened a shared course link) are
  // treated as new students: send them to signup with a returnTo pointing back to
  // THIS course page, so after signing up they land here again instead of the
  // dashboard. The signup → OTP / Google flows already honour returnTo.
  const goToSignupForCourse = () => {
    const returnPath = token ? `/course-link/${token}` : `/course/${id}`;
    navigate(`/auth/signup?returnTo=${encodeURIComponent(returnPath)}`);
  };

  const handleEnroll = async () => {
    if (!user) {
      toast.info('Create your account to continue');
      goToSignupForCourse();
      return;
    }

    if (!course) {
      toast.error('Course information not available');
      return;
    }

    try {
      setEnrolling(true);
      const coursePrice = selectedPricing ? selectedPricing.amount : 0;

      if (coursePrice <= 0) {
        const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.enrollment.create}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
          },
          credentials: 'include',
          body: JSON.stringify({
            courseId: course._id,
            pricingPlanId: selectedPricing?.id,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          if (response.status === 409) {
            toast.info('You are already enrolled in this course');
            navigate('/student/courses');
            return;
          }
          throw new Error(errorData.message || 'Failed to enroll in course');
        }

        toast.success(`Successfully enrolled in ${course.title}!`);
        navigate('/student/courses');
        return;
      }

      const detailUrl = token
        ? `${API_BASE_URL}${API_ENDPOINTS.course.getByShare}/${encodeURIComponent(token)}`
        : `${API_BASE_URL}/course/course-by-id/${course._id}`;
      const response = await fetch(detailUrl, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch course details: ${response.status}`);
      }

      const checkoutUrl = createCheckoutUrl({
        amount: selectedPricing ? selectedPricing.amount : 0,
        title: course.title,
        email: user.email,
        phone: user.phone || '',
        courseId: course._id,
        pricingPlanId: selectedPricing?.id,
      });

      navigate(checkoutUrl);
    } catch (error) {
      console.error('Enrollment error:', error);
      toast.error('An error occurred during enrollment');
    } finally {
      setEnrolling(false);
    }
  };

  // For logged-in users on a free-trial course, check whether they already have an
  // enrollment. If they do (e.g. already in their trial), the "Start Free Trial" button
  // is hidden and only "Buy Now" is shown.
  useEffect(() => {
    let cancelled = false;
    const checkEnrollment = async () => {
      if (!user || !course?._id || !course?.free_trial) {
        setHasEnrollment(false);
        return;
      }
      try {
        const url = `${API_BASE_URL}${API_ENDPOINTS.enrollment.getByStudentAndCourse.replace(':courseId', course._id)}`;
        const response = await fetch(url, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
          },
          credentials: 'include',
        });
        // 200 => an enrollment exists; 404 => none (trial-eligible).
        if (!cancelled) setHasEnrollment(response.ok);
      } catch {
        if (!cancelled) setHasEnrollment(false);
      }
    };
    checkEnrollment();
    return () => { cancelled = true; };
  }, [user, course?._id, course?.free_trial]);

  const handleStartTrial = async () => {
    if (!user) {
      toast.info('Create your account to continue');
      goToSignupForCourse();
      return;
    }
    if (!course) {
      toast.error('Course information not available');
      return;
    }
    try {
      setStartingTrial(true);
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.enrollment.startTrial}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({ courseId: course._id }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409) {
          toast.info(data.message || 'You have already used your free trial for this course');
          navigate('/student/courses');
          return;
        }
        throw new Error(data.message || 'Failed to start free trial');
      }
      toast.success(`Your 7-day free trial of ${course.title} has started!`);
      navigate('/student/courses');
    } catch (error: any) {
      console.error('Start trial error:', error);
      toast.error(error?.message || 'An error occurred while starting your free trial');
    } finally {
      setStartingTrial(false);
    }
  };

  const getCategoryName = () => {
    if (!course) return 'General';
    if (typeof course.category === 'string') return course.category;
    return course.category?.name || 'General';
  };

  const validPricingPlans =
    course && Array.isArray(course.price)
      ? course.price.filter(
          (p) => p && typeof p.duration === 'number' && typeof p.amount === 'number'
        )
      : [];

  const enrollLabel =
    enrolling
      ? 'Processing...'
      : selectedPricing && selectedPricing.amount > 0
        ? `Buy Now — ₹${selectedPricing.amount.toLocaleString('en-IN')}`
        : 'Enroll Now — Free';

  const pricingCard = course ? (
    <Card className="shadow-lg border-gray-200 overflow-hidden">
      <div className="bg-gradient-to-r from-pregnancy101-light to-white px-5 py-4 border-b border-gray-100">
        <p className="text-sm font-medium text-gray-500">Starting from</p>
        <p className="text-2xl font-bold text-gray-900 mt-0.5">
          {validPricingPlans.length > 0
            ? `₹${Math.min(...validPricingPlans.map((p) => p.amount)).toLocaleString('en-IN')}`
            : 'Free'}
        </p>
      </div>

      <CardContent className="p-5 space-y-4">
        {validPricingPlans.length > 0 ? (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-gray-900">Select a package</p>
            <div className="space-y-2">
              {validPricingPlans.map((pricing, index) => {
                const durationType = pricing.durationType || 'monthly';
                const isSelected =
                  selectedPricing?.duration === pricing.duration &&
                  selectedPricing?.durationType === durationType &&
                  selectedPricing?.amount === pricing.amount;

                return (
                  <button
                    key={index}
                    type="button"
                    onClick={() =>
                      setSelectedPricing({
                        duration: pricing.duration,
                        durationType: durationType as PricingPlan['durationType'],
                        amount: pricing.amount,
                        id: pricing._id,
                      })
                    }
                    className={`w-full flex items-center gap-3 rounded-lg border-2 px-4 py-3 text-left transition-all ${
                      isSelected
                        ? 'border-orange-500 bg-orange-50/80'
                        : 'border-gray-200 bg-white hover:border-orange-200 hover:bg-gray-50'
                    }`}
                  >
                    <span
                      className={`flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        isSelected ? 'border-orange-500 bg-orange-500' : 'border-gray-300'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3 text-white" />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold text-gray-900">
                        {formatDurationLabel(pricing.duration, durationType)} access
                      </span>
                      {(pricing.amount || 0) > 0 && (
                        <span className="block text-xs text-gray-400 line-through">
                          ₹{Math.round((pricing.amount || 0) * 1.2).toLocaleString('en-IN')}
                        </span>
                      )}
                    </span>
                    <span className="text-lg font-bold text-gray-900 flex-shrink-0">
                      ₹{(pricing.amount || 0).toLocaleString('en-IN')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-center py-2 text-gray-600 text-sm">This course is completely free.</p>
        )}

        <Button
          size="lg"
          className="w-full bg-[#eaa351] hover:bg-[#d4943f] text-white font-semibold text-base h-12 shadow-md"
          onClick={handleEnroll}
          disabled={enrolling || (validPricingPlans.length > 0 && !selectedPricing)}
        >
          {enrollLabel}
        </Button>

        {course?.free_trial && !hasEnrollment && (
          <>
            <Button
              size="lg"
              variant="outline"
              className="w-full border-pregnancy101-primary text-pregnancy101-primary hover:bg-pregnancy101-primary/10 font-semibold text-base h-12"
              onClick={handleStartTrial}
              disabled={startingTrial}
            >
              {startingTrial ? 'Starting trial…' : 'Start 7-day Free Trial'}
            </Button>
            <p className="text-center text-xs text-gray-500">
              Full access for 7 days. Purchase anytime to keep access after the trial ends.
            </p>
          </>
        )}

      </CardContent>
    </Card>
  ) : null;

  if (coursesLoading || sharedLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-grow pt-24 pb-12">
          <div className="container max-w-6xl">
            <Skeleton className="h-5 w-28 mb-6" />
            <div className="grid lg:grid-cols-[1fr_340px] gap-8">
              <div className="space-y-4">
                <Skeleton className="h-8 w-3/4" />
                <Skeleton className="aspect-[16/10] w-full rounded-xl" />
                <Skeleton className="h-32 w-full" />
              </div>
              <Skeleton className="h-80 rounded-xl" />
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-grow container max-w-6xl px-4 pt-24 pb-12 text-center">
          <p className="text-lg text-gray-500">Course not found</p>
          <Button
            onClick={() => navigate('/courses')}
            className="mt-4 bg-pregnancy101-primary hover:bg-pregnancy101-dark"
          >
            Browse Courses
          </Button>
        </main>
        <Footer />
      </div>
    );
  }

  const courseImage =
    course.image_url ||
    'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?auto=format&fit=crop&w=1000&q=80';

  const introVideoEmbedUrl = getYouTubeEmbedUrl(course.intro_video_url, videoMuted);

  const hasExtraSections =
    course.who_is_suitable_for?.trim() || course.program_structure?.trim();

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar />

      <main className="flex-grow">
        {/* Top */}
        <section className="bg-gradient-to-br from-pregnancy101-light/80 via-white to-white pt-24 pb-6 border-b border-gray-100">
          <div className="container max-w-6xl">
            <Link
              to="/courses"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-pregnancy101-primary transition-colors mb-5"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to courses
            </Link>

            <div className="flex flex-wrap items-center gap-2 mb-3">
              <Badge variant="secondary" className="bg-white text-pregnancy101-dark border border-pregnancy101-light">
                {getCategoryName()}
              </Badge>
              {course.duration ? (
                <span className="inline-flex items-center gap-1 text-xs text-gray-600 bg-white/80 border border-gray-200 px-2.5 py-1 rounded-full">
                  <Clock className="w-3.5 h-3.5" />
                  {course.duration} hours
                </span>
              ) : null}
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-gray-900 leading-tight max-w-3xl">
              {course.title}
            </h1>
          </div>
        </section>

        {/* Body */}
        <section className="py-8 lg:py-10">
          <div className="container max-w-6xl">
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-8 lg:gap-10 items-start">
              {/* Left column */}
              <div className="space-y-8 min-w-0">
                {introVideoEmbedUrl ? (
                  <div className="relative overflow-hidden rounded-2xl shadow-md ring-1 ring-black/5 aspect-video bg-black">
                    <iframe
                      key={introVideoEmbedUrl}
                      src={introVideoEmbedUrl}
                      title={`${course.title} introduction video`}
                      className="absolute inset-0 w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                    {videoMuted && (
                      <button
                        type="button"
                        onClick={() => setVideoMuted(false)}
                        className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 hover:bg-black/85 text-white text-xs font-medium px-3 py-2 backdrop-blur transition-colors"
                      >
                        <VolumeX className="w-4 h-4" />
                        Tap for sound
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="relative overflow-hidden rounded-2xl shadow-md ring-1 ring-black/5 group">
                    <img
                      src={courseImage}
                      alt={course.title}
                      className="w-full aspect-[16/10] object-cover group-hover:scale-[1.01] transition-transform duration-500"
                    />
                  </div>
                )}

                {/* Mobile pricing — shown before long content */}
                <div className="lg:hidden">{pricingCard}</div>

                <div>
                  <h2 className="text-xl font-bold text-gray-900 mb-3">About this course</h2>
                  <div
                    className="text-gray-600 leading-relaxed prose prose-gray max-w-none prose-p:my-2 prose-headings:text-gray-900"
                    dangerouslySetInnerHTML={{
                      __html: formatCourseContentHtml(course.description),
                    }}
                  />
                </div>

                {hasExtraSections && (
                  <div className="space-y-4">
                    {course.who_is_suitable_for?.trim() && (
                      <Card className="border-gray-200 shadow-sm">
                        <CardContent className="p-6">
                          <div className="flex items-center gap-3 mb-3">
                            <div className="w-10 h-10 rounded-full bg-pregnancy101-light flex items-center justify-center">
                              <Users className="w-5 h-5 text-pregnancy101-primary" />
                            </div>
                            <h2 className="text-lg font-bold text-gray-900">Who is it suitable for?</h2>
                          </div>
                          <div
                            className="text-gray-600 text-sm leading-relaxed prose prose-sm max-w-none"
                            dangerouslySetInnerHTML={{
                              __html: formatCourseContentHtml(course.who_is_suitable_for),
                            }}
                          />
                        </CardContent>
                      </Card>
                    )}

                    {course.program_structure?.trim() && (
                      <Card className="border-gray-200 shadow-sm">
                        <CardContent className="p-6">
                          <div className="flex items-center gap-3 mb-3">
                            <div className="w-10 h-10 rounded-full bg-pregnancy101-light flex items-center justify-center">
                              <BookOpen className="w-5 h-5 text-pregnancy101-primary" />
                            </div>
                            <h2 className="text-lg font-bold text-gray-900">Program structure</h2>
                          </div>
                          <div
                            className="text-gray-600 text-sm leading-relaxed prose prose-sm max-w-none"
                            dangerouslySetInnerHTML={{
                              __html: formatCourseContentHtml(course.program_structure),
                            }}
                          />
                        </CardContent>
                      </Card>
                    )}
                  </div>
                )}

                {/* Bonus */}
                <Card className="overflow-hidden border-0 shadow-lg">
                  <div className="bg-gradient-to-r from-pregnancy101-primary to-pregnancy101-dark text-white">
                    <CardContent className="p-6 md:p-8">
                      <div className="flex flex-col md:flex-row md:items-center gap-6">
                        <div className="flex-1 space-y-3">
                          <div className="inline-flex items-center gap-2 text-sm font-medium bg-white/15 rounded-full px-3 py-1">
                            <Gift className="w-4 h-4" />
                            Free with enrollment
                          </div>
                          <h2 className="text-xl md:text-2xl font-bold leading-snug">
                            Monthly Miracle book set included
                          </h2>
                          <p className="text-white/90 text-sm leading-relaxed">
                            Thoughtfully designed guides from 15+ years of experience — delivered
                            free to your doorstep via courier.
                          </p>
                        </div>
                        <div className="flex justify-center flex-shrink-0">
                          <img
                            src="/books.png"
                            alt="Monthly Miracle book set"
                            className="w-40 md:w-48 h-auto object-contain"
                          />
                        </div>
                      </div>
                    </CardContent>
                  </div>
                </Card>
              </div>

              {/* Sticky sidebar — desktop */}
              <aside className="hidden lg:block lg:sticky lg:top-24">{pricingCard}</aside>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
};

export default CourseDetail;
