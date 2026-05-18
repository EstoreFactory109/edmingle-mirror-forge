import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/lib/api-config';
import { ChevronDown, ChevronRight, BookOpen, Calendar, Clock, Users, ExternalLink, CheckCircle, AlertCircle, User, CreditCard, MapPin, Video, FileText, HelpCircle, Edit, Activity, File } from 'lucide-react';
import { useCurriculumSections } from '@/hooks/useCurriculumSections';
import { Material, Section } from '@/types/curriculum';
import RecordingsTab from '@/components/student/RecordingsTab';
import { useBatchesData } from '@/hooks/useBatchesData';
import VideoPlayerModal from '@/components/ui/VideoPlayerModal';
import { isYoutubeUrl, getYoutubeEmbedUrl } from '@/utils/videoUtils';
import { isAutomationActive, isMaterialSelected } from '@/utils/automationUtils';
import { MaterialSelectionDialog } from '@/components/student/MaterialSelectionDialog';
import { useAuth } from '@/contexts/AuthContext';
import { API_ENDPOINTS } from '@/lib/api-config';
import { useAppSelector } from '@/store/hooks';
import {
  getCurrentISTTime,
  getCurrentISTDayOfWeek,
  createISTDateWithOffset,
  getNowIST
} from '@/utils/istTimeUtils';

const CourseContent = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const reduxUser = useAppSelector(state => state.user.user);
  const [course, setCourse] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [enrollment, setEnrollment] = useState<any>(null);
  const [enrollmentLoading, setEnrollmentLoading] = useState(true);
  const [isExpired, setIsExpired] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState('details');
  const [curriculums, setCurriculums] = useState<any[]>([]);
  const [activeCurriculumId, setActiveCurriculumId] = useState<string | null>(null);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [batchDetails, setBatchDetails] = useState<any>(null);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<{url: string, title: string, type: string} | null>(null);
  const [materialDialogOpen, setMaterialDialogOpen] = useState(false);
  const [selectedSectionForMaterial, setSelectedSectionForMaterial] = useState<Section | null>(null);
  const [sectionHistories, setSectionHistories] = useState<Record<string, any[]>>({});
  
  // Use the improved curriculum sections hook
  const { sections, isLoading: sectionsLoading, fetchSections } = useCurriculumSections(activeCurriculumId || undefined);

  // Fetch selection history for automatic_suggestions sections
  const fetchSelectionHistory = async (sectionId: string) => {
    if (!reduxUser?.accessToken) return;
    
    try {
      const response = await fetch(
        `${API_BASE_URL}${API_ENDPOINTS.curriculum.getSelectionHistory}/${sectionId}`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${reduxUser.accessToken}`
          },
          credentials: 'include'
        }
      );

      if (response.ok) {
        const result = await response.json();
        if (result.status === 200 && result.data) {
          setSectionHistories(prev => ({
            ...prev,
            [sectionId]: result.data.selections || []
          }));
        }
      }
    } catch (error) {
      console.error('Error fetching selection history:', error);
    }
  };

  // Fetch histories for all automatic_suggestions sections when sections load
  useEffect(() => {
    if (sections.length > 0 && reduxUser?.accessToken) {
      sections.forEach(section => {
        if (section.automation && section.automation_type === 'automatic_suggestions') {
          fetchSelectionHistory(section.id);
        }
      });
    }
  }, [sections, reduxUser?.accessToken]);
  
  // Filter sections and materials for student visibility
  // Show sections with display === 'student' or display === 'all'
  const currentDate = new Date();
  // Set time to midnight for date comparison
  const today = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());
  
  const filteredSections = sections
    .filter(section => {
      const isVisible = section.display === 'student' || section.display === 'all';
      if (!isVisible) {
        console.log('Section filtered out (display):', section.name, 'display:', section.display);
      }
      return isVisible;
    })
    .map(section => {
      const filteredMaterials = section.materials.filter(
        (material: Material) => {
          // First check display visibility
          const isDisplayVisible = material.display === 'student' || material.display === 'all';
          if (!isDisplayVisible) {
            console.log('Material filtered out (display):', material.title, 'display:', material.display);
            return false;
          }

          // Skip schedule_date check for monthly_schedule automation - it uses user_display_dates instead
          // The monthly_schedule logic will handle visibility later in the component
          const isMonthlySchedule = section.automation && section.automation_type === 'monthly_schedule';
          if (isMonthlySchedule) {
            // Let the monthly_schedule logic handle this material (it checks user_display_dates)
            return true;
          }

          // If material has automation enabled, check if schedule date has passed
          if (material.automate === true) {
            if (material.schedule_date) {
              const scheduleDate = new Date(material.schedule_date);
              const scheduleDateOnly = new Date(scheduleDate.getFullYear(), scheduleDate.getMonth(), scheduleDate.getDate());
              
              // Compare dates: show material if schedule date is today or in the past
              // This means once the visibility date has passed, it should always be visible
              if (scheduleDateOnly.getTime() <= today.getTime()) {
                // Material is automated and schedule date has passed - show it
                console.log('Material shown (automation):', material.title, 'schedule_date:', material.schedule_date, 'current date:', today);
                return true;
              } else {
                // Material is automated but schedule date hasn't arrived yet - hide it
                console.log('Material filtered out (automation - future date):', material.title, 'schedule_date:', material.schedule_date, 'current date:', today);
                return false;
              }
            } else {
              // Material has automation but no schedule_date - hide it
              console.log('Material filtered out (automation without date):', material.title);
              return false;
            }
          }

          // Material doesn't have automation (automate is false or undefined) - show based on display settings
          return true;
        }
      );
      return {
        ...section,
        materials: filteredMaterials
      };
    });

  // Note: We use batch data from enrollment (student-specific) instead of fetching all batches

  useEffect(() => {
    if (id) {
      fetchCourseDetails(id);
      fetchEnrollment(id);
    }
  }, [id, reduxUser]);

  // Fetch enrollment for this course
  const fetchEnrollment = async (courseId: string) => {
    console.log('=== FETCH ENROLLMENT DEBUG ===');
    console.log('User:', user);
    console.log('Redux User:', reduxUser);
    console.log('Access Token:', reduxUser?.accessToken ? 'Present' : 'Missing');
    console.log('Course ID:', courseId);
    
    if (!reduxUser?.accessToken) {
      console.log('No access token - skipping enrollment fetch');
      setEnrollmentLoading(false);
      return;
    }

    try {
      setEnrollmentLoading(true);
      const url = `${API_BASE_URL}${API_ENDPOINTS.enrollment.getByStudentAndCourse.replace(':courseId', courseId)}`;
      console.log('Fetching enrollment from:', url);
      
      const response = await fetch(url, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${reduxUser.accessToken}`
        },
      });

      if (response.ok) {
        const result = await response.json();
        console.log('=== ENROLLMENT API RESPONSE ===');
        console.log('Full response:', result);
        console.log('Enrollment data:', result.data);
        console.log('Batch data:', result.data?.batch);
        console.log('=== END ENROLLMENT API RESPONSE ===');
        
        if (result.status === 200 && result.data) {
          const enrollmentData = result.data;
          setEnrollment(enrollmentData);
          
          // Check if expired
          if (enrollmentData.status === 'inactive' || enrollmentData.payment_status === 'unpaid') {
            setIsExpired(true);
          } else if (enrollmentData.expire_date) {
            const expireDate = new Date(enrollmentData.expire_date);
            const today = new Date();
            const expireDateOnly = new Date(expireDate.getFullYear(), expireDate.getMonth(), expireDate.getDate());
            const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
            setIsExpired(expireDateOnly < todayOnly);
          } else {
            setIsExpired(false);
          }
        }
      } else if (response.status === 404) {
        // Enrollment not found - treat as expired/not accessible
        setIsExpired(true);
        setEnrollmentLoading(false);
        toast.error('Enrollment not found. Please renew your package.');
        return;
      } else {
        // Other errors - also treat as not accessible
        setIsExpired(true);
        setEnrollmentLoading(false);
        toast.error('Unable to verify enrollment. Please contact support.');
        return;
      }
    } catch (error) {
      console.error('Error fetching enrollment:', error);
      // On error, block access to be safe
      setIsExpired(true);
      setEnrollmentLoading(false);
      toast.error('Error loading enrollment. Please try again or contact support.');
    } finally {
      if (!isExpired) {
        setEnrollmentLoading(false);
      }
    }
  };

  // Handle renewal
  const handleRenewal = () => {
    if (id) {
      navigate(`/checkout?courseId=${id}&renew=true`);
    }
  };

  // Use batch data from enrollment (student-specific batch)
  useEffect(() => {
    if (enrollment?.batch) {
      console.log('=== STUDENT BATCH DATA FROM ENROLLMENT ===');
      console.log('Course ID:', id);
      console.log('Student batch:', enrollment.batch);
      
      const studentBatch = enrollment.batch;
      setBatchId(studentBatch._id);
      setBatchDetails({
        id: studentBatch._id,
        _id: studentBatch._id,
        title: studentBatch.title,
        startDate: studentBatch.start_date,
        endDate: studentBatch.end_date,
        trainerName: studentBatch.trainerName,
        trainer: studentBatch.trainer,
        maxStudents: studentBatch.max_students,
        enrolledStudents: studentBatch.enrolled_students,
      });
      
      console.log('Selected student batch:', studentBatch.title, 'Trainer:', studentBatch.trainerName);
      
      // Set schedules from enrollment batch data
      if (studentBatch.schedules && studentBatch.schedules.length > 0) {
        setSchedules(studentBatch.schedules);
        console.log('Batch schedules:', studentBatch.schedules);
      }
      
      console.log('=== END STUDENT BATCH DATA ===');
    }
  }, [enrollment, id]);

  const fetchCourseDetails = async (courseId: string) => {
    try {
      setLoading(true);
      console.log('Fetching detailed course information for:', courseId);
      
      const response = await fetch(`${API_BASE_URL}/course/course-by-id/${courseId}`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(reduxUser?.accessToken ? { Authorization: `Bearer ${reduxUser.accessToken}` } : {}),
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Course details API Error Response:', errorText);
        toast.error('Failed to load course details');
        return;
      }

      const result = await response.json();
      console.log('Course details API response:', result);

      if (result.status === 200 && result.data?.course) {
        const detailedCourse = result.data.course;
        console.log('Detailed course data:', detailedCourse);
        
        // Update course with detailed information
        setCourse(detailedCourse);
        
        // Set curriculums if available
        if (detailedCourse.curriculums && detailedCourse.curriculums.length > 0) {
          console.log('Course curriculums received:', detailedCourse.curriculums.length);
          console.log('Course curriculums data:', detailedCourse.curriculums.map(c => ({
            _id: c._id,
            name: c.name,
            display: c.display
          })));
          
          // Deduplicate curriculums by _id
          const uniqueCurriculums = detailedCourse.curriculums.filter((curriculum, index, self) => 
            index === self.findIndex(c => c._id === curriculum._id)
          );
          
          console.log('Unique curriculums after deduplication:', uniqueCurriculums.length);
          setCurriculums(uniqueCurriculums);
          setActiveCurriculumId(uniqueCurriculums[0]._id);
          }
        } else {
        console.error('Failed to get course details:', result);
        toast.error('Failed to load course details');
      }
    } catch (error) {
      console.error('Error fetching course details:', error);
      toast.error('An error occurred while loading course details');
    } finally {
      setLoading(false);
    }
  };


  useEffect(() => {
    // Initialize expanded sections state when sections load
    if (sections.length > 0) {
      const initialExpandedState: Record<string, boolean> = {};
      sections.forEach((section) => {
        initialExpandedState[section.id] = false;
      });
      
      setExpandedSections(initialExpandedState);
    }
  }, [sections]);

  const handleSectionToggle = (sectionId: string) => {
    setExpandedSections({
      ...expandedSections,
      [sectionId]: !expandedSections[sectionId]
    });
  };


  const handleCurriculumChange = (curriculumId: string) => {
    setActiveCurriculumId(curriculumId);
  };


  // Helper function to format dates
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  // Helper function to remove price information from HTML content
  const removePricesFromHtml = (html: string): string => {
    if (!html) return html;
    
    // Remove price patterns like ₹ 2800, ₹2800, /mo, ~~ ₹ 3500~~, etc.
    let cleaned = html
      // Remove currency symbols with numbers (₹ 2800, ₹2800, $100, etc.)
      .replace(/[₹$€£]\s*\d+[\d,]*/gi, '')
      // Remove "/mo", "/month", "/week", "/day" patterns
      .replace(/\/\s*(mo|month|week|day|yr|year)\s*/gi, '')
      // Remove strikethrough prices (~~ ₹ 3500~~)
      .replace(/~~\s*[₹$€£]?\s*\d+[\d,]*\s*~~/gi, '')
      // Remove price ranges (₹ 1000 - ₹ 2000)
      .replace(/[₹$€£]?\s*\d+[\d,]*\s*-\s*[₹$€£]?\s*\d+[\d,]*/gi, '')
      // Clean up multiple consecutive <br> tags that might be left
      .replace(/(<br\s*\/?>){3,}/gi, '<br><br>')
      // Clean up empty lines
      .replace(/(<br\s*\/?>\s*){2,}/gi, '<br><br>')
      .trim();
    
    return cleaned;
  };

  // Helper function to get status color
  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'active':
      case 'completed':
      case 'paid':
        return 'bg-green-100 text-green-800';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'failed':
      case 'cancelled':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  // Helper function to get material icon based on type
  const getMaterialIcon = (type: string) => {
    switch (type.toLowerCase()) {
      case 'video':
        return <Video className="h-4 w-4 text-red-500" />;
      case 'document':
        return <FileText className="h-4 w-4 text-blue-500" />;
      case 'quiz':
        return <HelpCircle className="h-4 w-4 text-yellow-500" />;
      case 'assignment':
        return <Edit className="h-4 w-4 text-green-500" />;
      case 'reading':
        return <BookOpen className="h-4 w-4 text-purple-500" />;
      case 'exercise':
        return <Activity className="h-4 w-4 text-orange-500" />;
      default:
        return <File className="h-4 w-4 text-gray-500" />;
    }
  };

  // Handle video material click
  const handleVideoClick = (material: Material) => {
    if (!material.url) {
      toast.error('Video URL not available');
      return;
    }

    let videoUrl = material.url;
    let videoType = material.type.toLowerCase();

    // Always check if it's a YouTube URL, regardless of the material type
    // This handles cases where 'video' type is used with a YouTube URL
    if (isYoutubeUrl(material.url) || 
        material.url.includes('youtube.com') || 
        material.url.includes('youtu.be')) {
      videoUrl = getYoutubeEmbedUrl(material.url) || material.url;
      videoType = 'youtube';
      console.log('Detected YouTube URL, forcing type to youtube');
    }

    console.log('Opening video modal with:', { url: videoUrl, type: videoType, originalType: material.type });

    setSelectedVideo({
      url: videoUrl,
      title: material.title,
      type: videoType
    });
    setVideoModalOpen(true);
  };

  // Handle non-video material click (open in new tab)
  const handleMaterialClick = (material: Material) => {
    if (material.type.toLowerCase() === 'video') {
      handleVideoClick(material);
    } else if (material.url) {
      window.open(material.url, '_blank', 'noopener,noreferrer');
    } else {
      toast.error('Material URL not available');
    }
  };

  // Helper function to get day name from day number
  const getDayName = (dayNumber: number) => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[dayNumber] || 'Unknown';
  };

  // Helper function to calculate the next occurrence of a schedule (in IST)
  const calculateNextScheduleDate = (schedule: any) => {
    const now = new Date(); // Base date for calculations
    const currentISTDayOfWeek = getCurrentISTDayOfWeek(); // Day of week in IST
    const currentISTTime = getCurrentISTTime(); // Time in IST (HH:MM)
    
    const scheduleDay = schedule.day_of_week;
    const scheduleTime = schedule.start_time || '00:00';
    
    // Parse the schedule time (this is in IST)
    const [hours, minutes] = scheduleTime.split(':').map(Number);
    
    // Calculate days until this schedule day (in IST)
    let daysUntil = scheduleDay - currentISTDayOfWeek;
    
    // If the day has passed this week in IST, or it's today but time has passed in IST, move to next week
    if (daysUntil < 0 || (daysUntil === 0 && scheduleTime <= currentISTTime)) {
      daysUntil += 7;
    }
    
    // Create the class date in IST
    const classDate = createISTDateWithOffset(now, daysUntil, hours, minutes);
    
    return classDate;
  };

  // Helper function to check if meeting is within 15 minutes of starting (in IST)
  const canJoinMeeting = (schedule: any) => {
    if (!schedule.day_of_week || !schedule.start_time) return false;
    
    const classDate = calculateNextScheduleDate(schedule);
    const nowIST = getNowIST(); // Current time in IST
    const timeDiff = classDate.getTime() - nowIST.getTime();
    const fifteenMinutesInMs = 15 * 60 * 1000; // 15 minutes in milliseconds
    
    // Return true if meeting is within 15 minutes (and not in the past)
    return timeDiff >= 0 && timeDiff <= fifteenMinutesInMs;
  };


  // Show expiration message immediately if expired
  if (isExpired) {
    return (
      <div className="container w-full max-w-7xl min-w-0 p-4 sm:p-6">
        <Card className="border-red-200 bg-red-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-red-800">
              <AlertCircle className="h-5 w-5" />
              Your Course Access Has Expired
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-gray-700">
              Your enrollment for <strong>{course?.title || 'this course'}</strong> has expired. 
              Please renew your package to continue accessing the course content and joining live classes.
            </p>
            {enrollment?.expire_date && (
              <p className="text-sm text-gray-600">
                Expired on: {new Date(enrollment.expire_date).toLocaleDateString()}
              </p>
            )}
            <Button
              onClick={handleRenewal}
              className="bg-edmingle-primary hover:bg-edmingle-dark text-white"
              size="lg"
            >
              <CreditCard className="h-4 w-4 mr-2" />
              Renew Package
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loading || sectionsLoading || enrollmentLoading) {
    return (
      <div className="container w-full max-w-7xl min-w-0 p-4 sm:p-6">
        <div className="flex flex-col space-y-4">
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-6">
            <div className="col-span-2">
              <Skeleton className="h-[400px] w-full" />
            </div>
            <div>
              <Skeleton className="h-[600px] w-full" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="container w-full max-w-7xl min-w-0 p-4 sm:p-6">
        <div className="text-center py-12">
          <p className="text-lg text-gray-500">Course not found</p>
          <Button
            onClick={() => navigate('/student/courses')}
            className="mt-4 bg-edmingle-primary hover:bg-edmingle-dark"
          >
            View Your Courses
          </Button>
        </div>
      </div>
    );
  }


  // Find active curriculum name
  const activeCurriculumName = curriculums.find(c => (c._id || c.id) === activeCurriculumId)?.name || 'Curriculum';

  return (
    <div className="container w-full max-w-7xl min-w-0 p-4 sm:p-6">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-gray-800 break-words sm:text-2xl">{course?.title}</h1>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        {/* Main Content Area */}
        <div className="flex-grow w-full">
          <Tabs defaultValue={activeTab} onValueChange={setActiveTab}>
            <TabsList className="h-auto w-full justify-start overflow-x-auto rounded-none border-b p-0 flex-nowrap">
              <TabsTrigger 
                value="details" 
                className="px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                Course Details
              </TabsTrigger>
              <TabsTrigger 
                value="curriculum" 
                className="px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                Curriculum
              </TabsTrigger>
              <TabsTrigger 
                value="overview" 
                className="px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                Overview
              </TabsTrigger>
              <TabsTrigger 
                value="recordings" 
                className="px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                Recordings
              </TabsTrigger>
            </TabsList>

            <TabsContent value="details" className="pt-6">
              <div className="space-y-6">
                {/* Course Information */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <BookOpen className="h-5 w-5" />
                      Course Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-medium text-gray-500">Course Title</label>
                        <p className="text-lg font-semibold">{course?.title}</p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-500">Duration</label>
                        <p className="text-lg">{course?.duration_hours ? `${course.duration_hours} hours` : 'Not specified'}</p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-500">Course ID</label>
                        <p className="font-mono text-sm">{course?.id}</p>
                      </div>
                    </div>
                    {course?.description && (
                      <div>
                        <label className="text-sm font-medium text-gray-500">Description</label>
                        <div 
                          className="text-gray-700 mt-1 leading-relaxed" 
                          dangerouslySetInnerHTML={{ __html: removePricesFromHtml(course.description) }} 
                        />
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Enrollment Information */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <User className="h-5 w-5" />
                      Your Enrollment
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-medium text-gray-500">Enrollment Status</label>
                        <div className="mt-1">
                        <Badge className={
                          enrollment?.status === 'inactive' 
                            ? 'bg-red-100 text-red-800'
                            : enrollment?.status === 'active'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-gray-100 text-gray-800'
                        }>
                          {enrollment?.status || 'Unknown'}
                        </Badge>
                        </div>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-500">Payment Status</label>
                        <div className="mt-1">
                        <Badge className={
                          enrollment?.payment_status === 'unpaid'
                            ? 'bg-red-100 text-red-800'
                            : enrollment?.payment_status === 'paid'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-gray-100 text-gray-800'
                        }>
                          {enrollment?.payment_status || 'Unknown'}
                        </Badge>
                        </div>
                      </div>
                      {enrollment?.expire_date && (
                        <div>
                          <label className="text-sm font-medium text-gray-500">Expiry Date</label>
                          <p className="text-lg">{new Date(enrollment.expire_date).toLocaleDateString()}</p>
                        </div>
                      )}
                      <div>
                        <label className="text-sm font-medium text-gray-500">Enrolled Date</label>
                        <p className="text-lg">{enrollment?.createdAt ? formatDate(enrollment.createdAt) : 'Not available'}</p>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-500">Enrollment ID</label>
                        <p className="font-mono text-sm">{enrollment?._id}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Batch Information */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="h-5 w-5" />
                      Your Batch Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-medium text-gray-500">Batch Name</label>
                        <p className="text-lg font-semibold">{batchDetails?.title || 'Not specified'}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Class Schedule */}
                {schedules.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Calendar className="h-5 w-5" />
                        Class Schedule
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {schedules.map((schedule, index) => (
                          <div key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                            <div className="flex items-center gap-4">
                                {schedule.formatted ? (
                                  <div className="flex items-center gap-2">
                                    <Calendar className="h-4 w-4 text-gray-500" />
                                    <span className="font-medium">{schedule.formatted}</span>
                                  </div>
                                ) : (
                                  <>
                              <div className="flex items-center gap-2">
                                <Calendar className="h-4 w-4 text-gray-500" />
                                <span className="font-medium">{getDayName(schedule.day_of_week)}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <Clock className="h-4 w-4 text-gray-500" />
                                <span>{schedule.start_time} - {schedule.end_time}</span>
                              </div>
                                  </>
                                )}
                            </div>
                            {schedule.zoom_join_url && !isExpired && canJoinMeeting(schedule) && (
                              <Button 
                                size="sm"
                                onClick={() => window.open(schedule.zoom_join_url, '_blank')}
                                className="bg-blue-600 hover:bg-blue-700 text-white"
                              >
                                <ExternalLink className="h-3 w-3 mr-1" />
                                Join
                              </Button>
                            )}
                            {isExpired && (
                              <Button 
                                size="sm"
                                disabled
                                className="bg-gray-400 text-white cursor-not-allowed"
                                title="Please renew your package to join classes"
                              >
                                <AlertCircle className="h-3 w-3 mr-1" />
                                Expired
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}

              </div>
            </TabsContent>

            <TabsContent value="curriculum" className="pt-6">
              <div className="space-y-6">
                {/* Curriculum Selector */}
                {curriculums.length > 0 && (
                  <div className="bg-gray-50 p-4 rounded-lg border">
                    <h4 className="text-sm font-medium text-gray-700 mb-3">Select Curriculum</h4>
                    <div className="flex flex-wrap gap-2">
                      {curriculums.map((curriculum) => (
                        <Button
                          key={curriculum._id || curriculum.id}
                          variant={activeCurriculumId === (curriculum._id || curriculum.id) ? "default" : "outline"}
                          size="sm"
                          onClick={() => handleCurriculumChange(curriculum._id || curriculum.id)}
                          className="text-sm"
                        >
                          {curriculum.name}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Active Curriculum Display */}
                {activeCurriculumId ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3 mb-4">
                      <BookOpen className="h-5 w-5 text-blue-600" />
                      <div>
                        <h2 className="text-xl font-semibold">{activeCurriculumName}</h2>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="secondary" className="text-xs">
                            <Users className="h-3 w-3 mr-1" />
                            {filteredSections.length} sections
                          </Badge>
                          <Badge variant="outline" className="text-xs">
                            <Clock className="h-3 w-3 mr-1" />
                            {filteredSections.reduce((total, section) => total + section.materials.length, 0)} materials
                          </Badge>
                        </div>
                      </div>
                    </div>

                    {/* Sections with Materials */}
                    {filteredSections.length > 0 ? (
                      <div className="space-y-3">
                        {filteredSections.map((section) => (
                        <Collapsible
                          key={section.id}
                          open={expandedSections[section.id]}
                          onOpenChange={() => handleSectionToggle(section.id)}
                        >
                          <CollapsibleTrigger asChild>
                            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 cursor-pointer transition-colors border">
                              <div className="flex items-center gap-3">
                                {expandedSections[section.id] ? (
                                  <ChevronDown className="h-4 w-4 text-gray-500" />
                                ) : (
                                  <ChevronRight className="h-4 w-4 text-gray-500" />
                                )}
                                <div>
                                  <h4 className="font-medium text-sm">{section.name}</h4>
                                  <p className="text-xs text-gray-500">{section.description || 'No description'}</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                {section.isPrerequisite && (
                                  <Badge variant="destructive" className="text-xs">Prerequisite</Badge>
                                )}
                                <Badge variant="outline" className="text-xs">
                                  {section.materials?.length || 0} materials
                                </Badge>
                              </div>
                            </div>
                          </CollapsibleTrigger>
                          
                          <CollapsibleContent>
                            <div className="ml-6 mt-3 space-y-2">
                              {(() => {
                                // Check if automation is enabled and type is automatic_suggestions
                                const hasAutomation = section.automation && section.automation_type === 'automatic_suggestions';
                                
                                // Check if automation is monthly_schedule
                                const isMonthlySchedule = section.automation && section.automation_type === 'monthly_schedule';
                                
                                // Check if automation is currently active (within date/day range)
                                const automationActive = isAutomationActive(
                                  section.automation,
                                  section.automation_type,
                                  section.automation_period,
                                  section.automation_start_day,
                                  section.automation_end_day,
                                  section.automation_start_date,
                                  section.automation_end_date
                                );

                                // Debug logging for automation status
                                console.log('[CourseContent] Section:', section.name, {
                                  automation: section.automation,
                                  automation_type: section.automation_type,
                                  automation_period: section.automation_period,
                                  automation_start_day: section.automation_start_day,
                                  automation_end_day: section.automation_end_day,
                                  hasAutomation,
                                  automationActive,
                                  currentDay: new Date().toLocaleString('en-US', { weekday: 'long' }),
                                  materialSelectedCount: section.materialSelected?.length || 0
                                });

                                // If automation is enabled but NOT active (outside range), show no materials
                                if (hasAutomation && !automationActive) {
                                  return (
                                    <div className="text-center py-4 text-gray-500 text-sm">
                                      Materials are not available at this time. They will be accessible during the scheduled period.
                                    </div>
                                  );
                                }

                                // If automation is active and type is automatic_suggestions
                                if (hasAutomation && automationActive) {
                                  // Filter materials to show only selected ones
                                  const visibleMaterials = section.materials.filter((material) =>
                                    isMaterialSelected(material.id, section.materialSelected, reduxUser?.userId || user?.id)
                                  );

                                  // Get selection history for this section
                                  const historyForSection = sectionHistories[section.id] || [];
                                  
                                  // Check if all materials have been watched
                                  const allMaterialsWatched = historyForSection.length >= section.materials.length;

                                  // If no materials are selected, show selection button
                                  if (visibleMaterials.length === 0 && section.materials.length > 0) {
                                    return (
                                      <div className="space-y-4">
                                        {!allMaterialsWatched && (
                                          <div className="text-center py-4 bg-blue-50 rounded-lg border border-blue-200">
                                        <p className="text-sm text-gray-600 mb-2">
                                          Please select a material to access for this section.
                                        </p>
                                        <Button
                                          size="sm"
                                          onClick={() => {
                                            setSelectedSectionForMaterial(section);
                                            setMaterialDialogOpen(true);
                                          }}
                                        >
                                          Select Material
                                        </Button>
                                          </div>
                                        )}
                                        
                                        {allMaterialsWatched && (
                                          <div className="text-center py-4 bg-green-50 rounded-lg border border-green-200">
                                            <CheckCircle className="h-6 w-6 text-green-600 mx-auto mb-2" />
                                            <p className="text-sm text-green-700">
                                              You have watched all materials in this section!
                                            </p>
                                          </div>
                                        )}
                                        
                                        {/* Show previously watched videos */}
                                        {historyForSection.length > 0 && (
                                          <div className="border-t pt-3 mt-3">
                                            <div className="flex items-center gap-2 mb-2">
                                              <Clock className="h-4 w-4 text-gray-500" />
                                              <span className="text-sm font-medium text-gray-600">Previously Watched ({historyForSection.length})</span>
                                            </div>
                                            <div className="space-y-2">
                                              {historyForSection.map((entry: any, index: number) => {
                                                const materialInfo = typeof entry.materialId === 'object' ? entry.materialId : null;
                                                if (!materialInfo) return null;
                                                
                                                return (
                                                  <div
                                                    key={index}
                                                    className="flex items-center gap-3 p-3 bg-gray-50 border rounded-lg opacity-75"
                                                  >
                                                    <div className="flex-shrink-0">
                                                      {getMaterialIcon(materialInfo.type || 'video')}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                      <div className="flex items-center gap-2">
                                                        <h5 className="font-medium text-sm truncate text-gray-600">{materialInfo.title}</h5>
                                                        <Badge variant="secondary" className="text-xs">Watched</Badge>
                                                      </div>
                                                      <p className="text-xs text-gray-500">
                                                        Selected on {new Date(entry.selectedAt).toLocaleDateString()}
                                                      </p>
                                                    </div>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  }

                                  // Show only selected materials + previously watched section
                                  if (visibleMaterials.length > 0) {
                                    return (
                                      <div className="space-y-3">
                                        {/* Current Selection */}
                                        <div className="flex items-center gap-2 mb-2">
                                          <Video className="h-4 w-4 text-blue-500" />
                                          <span className="text-sm font-medium text-gray-600">Current Selection</span>
                                        </div>
                                        {visibleMaterials.map((material) => (
                                      <div
                                        key={material.id}
                                            className={`flex items-center gap-3 p-3 bg-white border border-blue-200 rounded-lg transition-colors ${
                                          material.url 
                                                ? 'hover:bg-blue-50 cursor-pointer' 
                                            : 'opacity-60 cursor-not-allowed'
                                        }`}
                                        onClick={() => material.url && handleMaterialClick(material)}
                                      >
                                        <div className="flex-shrink-0">
                                          {getMaterialIcon(material.type)}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                          <div className="flex items-center gap-2">
                                            <h5 className="font-medium text-sm truncate">{material.title}</h5>
                                            {material.isRequired && (
                                              <Badge variant="secondary" className="text-xs">Required</Badge>
                                            )}
                                          </div>
                                          <p className="text-xs text-gray-500 truncate">{material.description || 'No description'}</p>
                                          {material.url && (
                                            <div className="text-xs text-blue-600 hover:text-blue-800 truncate">
                                              {material.type.toLowerCase() === 'video' ? 'Click to play video' : 'Click to open'}
                                            </div>
                                          )}
                                        </div>
                                        <div className="flex-shrink-0">
                                          <Badge variant="outline" className="text-xs">
                                            {material.type}
                                          </Badge>
                                        </div>
                                      </div>
                                        ))}
                                        
                                        {/* Show previously watched videos */}
                                        {historyForSection.length > 0 && (
                                          <div className="border-t pt-3 mt-3">
                                            <div className="flex items-center gap-2 mb-2">
                                              <Clock className="h-4 w-4 text-gray-500" />
                                              <span className="text-sm font-medium text-gray-600">Previously Watched ({historyForSection.length})</span>
                                            </div>
                                            <div className="space-y-2">
                                              {historyForSection.map((entry: any, index: number) => {
                                                const materialInfo = typeof entry.materialId === 'object' ? entry.materialId : null;
                                                if (!materialInfo) return null;
                                                
                                                // Don't show current selection in history
                                                const isCurrentSelection = visibleMaterials.some(m => m.id === materialInfo._id);
                                                if (isCurrentSelection) return null;
                                                
                                                return (
                                                  <div
                                                    key={index}
                                                    className="flex items-center gap-3 p-3 bg-gray-50 border rounded-lg opacity-75"
                                                  >
                                                    <div className="flex-shrink-0">
                                                      {getMaterialIcon(materialInfo.type || 'video')}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                      <div className="flex items-center gap-2">
                                                        <h5 className="font-medium text-sm truncate text-gray-600">{materialInfo.title}</h5>
                                                        <Badge variant="secondary" className="text-xs">Watched</Badge>
                                                      </div>
                                                      <p className="text-xs text-gray-500">
                                                        Selected on {new Date(entry.selectedAt).toLocaleDateString()}
                                                      </p>
                                                    </div>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  }
                                }

                                // If monthly_schedule automation, filter materials based on user_display_dates
                                if (isMonthlySchedule && section.materials && section.materials.length > 0) {
                                  const currentDate = new Date();
                                  currentDate.setHours(0, 0, 0, 0); // Reset time to start of day for comparison
                                  
                                  const visibleMaterials = section.materials.filter((material) => {
                                    // If material has user_display_dates, check if current user has a valid display date
                                    if (material.user_display_dates && material.user_display_dates.length > 0 && (reduxUser?.userId || user?.id)) {
                                      const userId = String(reduxUser?.userId || user?.id);
                                      
                                      // Find user's display date entry
                                      // Handle both populated (object) and unpopulated (string/ObjectId) user_id
                                      const userDisplayEntry = material.user_display_dates.find((entry: any) => {
                                        if (!entry.user_id) return false;
                                        
                                        // If user_id is populated (object), extract _id
                                        if (typeof entry.user_id === 'object' && entry.user_id._id) {
                                          return String(entry.user_id._id) === userId;
                                        }
                                        
                                        // If user_id is a string or ObjectId
                                        return String(entry.user_id) === userId;
                                      });
                                      
                                      if (userDisplayEntry) {
                                        const displayDate = new Date(userDisplayEntry.display_date);
                                        displayDate.setHours(0, 0, 0, 0);
                                        
                                        // Show material if display_date is less than or equal to current date
                                        // For first material, this should be true on enrollment day
                                        const isVisible = displayDate.getTime() <= currentDate.getTime();
                                        
                                        // Debug logging (can be removed later)
                                        if (material.material_order === 1) {
                                          console.log('[Monthly Schedule] First material visibility check:', {
                                            materialId: material.id,
                                            materialTitle: material.title,
                                            displayDate: displayDate.toISOString(),
                                            currentDate: currentDate.toISOString(),
                                            isVisible,
                                            userDisplayEntry
                                          });
                                        }
                                        
                                        return isVisible;
                                      }
                                      
                                      // If user doesn't have a display date entry, hide the material
                                      return false;
                                    }
                                    
                                    // If no user_display_dates, hide the material (shouldn't happen for monthly_schedule)
                                    return false;
                                  });

                                  if (visibleMaterials.length === 0) {
                                    return (
                                      <div className="text-center py-4 text-gray-500 text-sm">
                                        No materials are available at this time. They will be accessible according to your monthly schedule.
                                      </div>
                                    );
                                  }

                                  return visibleMaterials.map((material) => (
                                    <div
                                      key={material.id}
                                      className={`flex items-center gap-3 p-3 bg-white border rounded-lg transition-colors ${
                                        material.url 
                                          ? 'hover:bg-gray-50 cursor-pointer' 
                                          : 'opacity-60 cursor-not-allowed'
                                      }`}
                                      onClick={() => material.url && handleMaterialClick(material)}
                                    >
                                      <div className="flex-shrink-0">
                                        {getMaterialIcon(material.type)}
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                          <h5 className="font-medium text-sm truncate">{material.title}</h5>
                                          {material.isRequired && (
                                            <Badge variant="secondary" className="text-xs">Required</Badge>
                                          )}
                                        </div>
                                        <p className="text-xs text-gray-500 truncate">{material.description || 'No description'}</p>
                                        {material.url && (
                                          <div className="text-xs text-blue-600 hover:text-blue-800 truncate">
                                            {material.type.toLowerCase() === 'video' ? 'Click to play video' : 'Click to open'}
                                          </div>
                                        )}
                                      </div>
                                      <div className="flex-shrink-0">
                                        <Badge variant="outline" className="text-xs">
                                          {material.type}
                                        </Badge>
                                      </div>
                                    </div>
                                  ));
                                }

                                // Normal display - show all materials (automation disabled or not automatic_suggestions or monthly_schedule)
                                if (section.materials && section.materials.length > 0) {
                                  return section.materials.map((material) => (
                                    <div
                                      key={material.id}
                                      className={`flex items-center gap-3 p-3 bg-white border rounded-lg transition-colors ${
                                        material.url 
                                          ? 'hover:bg-gray-50 cursor-pointer' 
                                          : 'opacity-60 cursor-not-allowed'
                                      }`}
                                      onClick={() => material.url && handleMaterialClick(material)}
                                    >
                                      <div className="flex-shrink-0">
                                        {getMaterialIcon(material.type)}
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                          <h5 className="font-medium text-sm truncate">{material.title}</h5>
                                          {material.isRequired && (
                                            <Badge variant="secondary" className="text-xs">Required</Badge>
                                          )}
                                        </div>
                                        <p className="text-xs text-gray-500 truncate">{material.description || 'No description'}</p>
                                        {material.url && (
                                          <div className="text-xs text-blue-600 hover:text-blue-800 truncate">
                                            {material.type.toLowerCase() === 'video' ? 'Click to play video' : 'Click to open'}
                                          </div>
                                        )}
                                      </div>
                                      <div className="flex-shrink-0">
                                        <Badge variant="outline" className="text-xs">
                                          {material.type}
                                        </Badge>
                                      </div>
                                    </div>
                                  ));
                                }

                                return (
                                  <div className="text-center py-4 text-gray-500 text-sm">
                                    No materials in this section
                                  </div>
                                );
                              })()}
                            </div>
                          </CollapsibleContent>
                        </Collapsible>
                      ))}
                    </div>
                    ) : (
                      <div className="text-center py-12 border border-dashed rounded-lg">
                        <div className="bg-gray-100 p-3 rounded-full mb-3 mx-auto w-fit">
                          <BookOpen className="h-6 w-6 text-gray-500" />
                        </div>
                        <h3 className="font-medium mb-1">No sections available</h3>
                        <p className="text-sm text-gray-500">
                          There are no sections available in this curriculum yet.
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-12 border border-dashed rounded-lg">
                    <div className="bg-gray-100 p-3 rounded-full mb-3 mx-auto w-fit">
                      <BookOpen className="h-6 w-6 text-gray-500" />
                    </div>
                    <h3 className="font-medium mb-1">No curriculum available</h3>
                    <p className="text-sm text-gray-500">
                      The curriculum for this course is not available yet.
                    </p>
                  </div>
                )}

              </div>
            </TabsContent>

            <TabsContent value="overview" className="pt-6">
              <div className="space-y-6">
                {/* Course Image */}
                {course.image_url && (
                    <div className="w-full">
                      <img 
                      src={course.image_url} 
                        alt={course.title} 
                      className="rounded-lg object-cover w-full h-auto max-h-96 shadow-lg" 
                    />
                  </div>
                )}

                {/* Course Description */}
                <div>
                  <h2 className="text-2xl font-bold text-gray-900 mb-4">About This Course</h2>
                  <div 
                    className="text-gray-700 text-lg leading-relaxed" 
                    dangerouslySetInnerHTML={{ __html: removePricesFromHtml(course.description) }} 
                  />
                </div>

                {/* Course Details Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Duration */}
                  {course.duration_hours && (
                    <div className="bg-gray-50 p-4 rounded-lg">
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">Duration</h3>
                      <p className="text-gray-700">{course.duration_hours} hours</p>
                    </div>
                  )}

                  {/* Course Type */}
                  {course.types && (
                    <div className="bg-gray-50 p-4 rounded-lg">
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">Course Type</h3>
                      <p className="text-gray-700 capitalize">{course.types === 'live' ? 'Live Course' : 'Video Course'}</p>
                    </div>
                  )}

                  {/* Category */}
                  {course.category && (
                    <div className="bg-gray-50 p-4 rounded-lg">
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">Category</h3>
                      <p className="text-gray-700">
                        {typeof course.category === 'object' ? course.category.name : course.category}
                      </p>
                    </div>
                  )}

                  {/* Created Date */}
                  {course.createdAt && (
                    <div className="bg-gray-50 p-4 rounded-lg">
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">Created</h3>
                      <p className="text-gray-700">{formatDate(course.createdAt)}</p>
                    </div>
                  )}
                </div>

                {/* Who is this course for */}
                {course.who_is_suitable_for && (
                  <div>
                    <h3 className="text-xl font-bold text-gray-900 mb-4">Who is this course for?</h3>
                    <div 
                      className="text-gray-700 text-lg leading-relaxed" 
                      dangerouslySetInnerHTML={{ __html: course.who_is_suitable_for }} 
                    />
                  </div>
                )}

                {/* Program Structure */}
                {course.program_structure && (
                  <div>
                    <h3 className="text-xl font-bold text-gray-900 mb-4">Program Structure</h3>
                    <div 
                      className="text-gray-700 text-lg leading-relaxed" 
                      dangerouslySetInnerHTML={{ __html: course.program_structure }} 
                    />
                  </div>
                )}

                {/* What you'll learn */}
                {course.what_you_will_learn && course.what_you_will_learn.length > 0 && (
                  <div>
                    <h3 className="text-xl font-bold text-gray-900 mb-4">What you'll learn</h3>
                    <ul className="space-y-2">
                      {course.what_you_will_learn.map((item: string, index: number) => (
                        <li key={index} className="flex items-start gap-3">
                          <CheckCircle className="h-5 w-5 text-green-500 mt-0.5 flex-shrink-0" />
                          <span className="text-gray-700 text-lg">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

              </div>
            </TabsContent>


            <TabsContent value="recordings" className="pt-6">
              <RecordingsTab />
            </TabsContent>

          </Tabs>
        </div>

      </div>
      
      {/* Video Player Modal */}
      {selectedVideo && (
        <VideoPlayerModal
          isOpen={videoModalOpen}
          onClose={() => {
            setVideoModalOpen(false);
            setSelectedVideo(null);
          }}
          videoUrl={selectedVideo.url}
          title={selectedVideo.title}
          type={selectedVideo.type}
        />
      )}

      {/* Material Selection Dialog */}
      {selectedSectionForMaterial && (
        <MaterialSelectionDialog
          open={materialDialogOpen}
          onOpenChange={setMaterialDialogOpen}
          sectionId={selectedSectionForMaterial.id}
          sectionName={selectedSectionForMaterial.name}
          materials={selectedSectionForMaterial.materials}
          selectionHistory={sectionHistories[selectedSectionForMaterial.id] || []}
          onMaterialSelected={() => {
            fetchSections();
            // Refresh the history for this section
            fetchSelectionHistory(selectedSectionForMaterial.id);
            setSelectedSectionForMaterial(null);
          }}
        />
      )}
    </div>
  );
};

export default CourseContent;
