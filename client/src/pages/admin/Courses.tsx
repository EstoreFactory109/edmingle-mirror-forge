import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api-config";
import { filterCoursesByRole } from "@/utils/courseFilters";
import { useAppSelector, useAppDispatch } from "@/store/hooks";
import { setNextToken } from "@/store/slices/nextTokenSlice";
import { useTrainers } from "@/hooks/useTrainers";
import { usePagination } from "@/hooks/usePagination";
import { PaginationControls } from "@/components/admin/PaginationControls";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { 
  BookOpen, 
  Search, 
  Plus, 
  Eye, 
  Pencil, 
  Trash2, 
  Video,
  Calendar,
  X,
  ChevronDown,
  Upload,
  Image as ImageIcon,
  MoreVertical,
  ExternalLink,
  Link as LinkIcon
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import Sessions from './Sessions';
import MDEditor from '@uiw/react-md-editor';

interface Pricing {
  _id?: string;
  duration: number; // duration value
  durationType: 'daily' | 'weekly' | 'monthly'; // duration type
  amount: number;
}

interface Course {
  _id: string;
  id?: string; // For backwards compatibility
  title: string;
  description: string;
  type: string;
  status: string;
  topics: CourseTopic[];
  trainers: string[];
  enrollments: number;
  batches: number;
  last_updated: string;
  image_url?: string;
  created_at: string;
  createdAt?: string;
  updatedAt?: string;
  duration_hours?: number;
  is_published?: boolean;
  hidden?: boolean;
  hidden_from?: 'all' | 'students' | 'trainers';
  free_trial?: boolean;
  partner_yoga_enabled?: boolean;
  created_by?: string;
  category?: string;
  price?: Pricing[];
  who_is_suitable_for?: string;
  program_structure?: string;
  intro_video_url?: string;
}

interface CourseTopic {
  title: string;
  subtopics: CourseSubtopic[];
}

interface CourseSubtopic {
  title: string;
  content: string;
}

// Trainer interface is now imported from useTrainers hook

// Function to convert Markdown to HTML
const markdownToHtml = (markdown: string): string => {
  if (!markdown) return '';
  
  // Simple markdown to HTML conversion
  let html = markdown
    // Headers
    .replace(/^### (.*$)/gim, '<h3>$1</h3>')
    .replace(/^## (.*$)/gim, '<h2>$1</h2>')
    .replace(/^# (.*$)/gim, '<h1>$1</h1>')
    // Bold
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    // Italic
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    // Code blocks
    .replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>')
    // Inline code
    .replace(/`(.*?)`/g, '<code>$1</code>')
    // Links
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    // Line breaks
    .replace(/\n/g, '<br>');
  
  // Handle lists
  html = html
    // Unordered lists
    .replace(/^[\s]*[-*+]\s+(.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>')
    // Ordered lists
    .replace(/^[\s]*\d+\.\s+(.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/s, '<ol>$1</ol>');
  
  return html;
};

const Courses = () => {
  console.log("Courses component mounted");
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const [tabView, setTabView] = useState("all");
  const [openModal, setOpenModal] = useState<"create" | "delete" | "view" | "edit" | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [selectedTrainers, setSelectedTrainers] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [courses, setCourses] = useState<Course[]>([]);
  const [categories, setCategories] = useState<{_id: string, name: string}[]>([]);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  // Edit-dialog thumbnail: editImagePreview shows the course's current image_url
  // until the admin picks a new file; editSelectedImage is only set once they do.
  const [editSelectedImage, setEditSelectedImage] = useState<File | null>(null);
  const [editImagePreview, setEditImagePreview] = useState<string | null>(null);
  const [editOriginalImageUrl, setEditOriginalImageUrl] = useState<string | null>(null);
  const [batchCounts, setBatchCounts] = useState<Record<string, number>>({});
  const user = useAppSelector(state => state.user.user);
  const dispatch = useAppDispatch();
  const nextTokenCourses = useAppSelector(state => state.nextToken.courses);
  
  // Debug user state
  console.log("Courses component - user state:", user);
  console.log("Courses component - user accessToken:", user?.accessToken);
  
  // Use the trainers hook
  const { trainers, loading: trainersLoading, error: trainersError } = useTrainers();

  // Reset form when modal opens
  useEffect(() => {
    if (openModal === "create") {
      resetCreateForm();
    }
  }, [openModal]);

  // Cleanup image preview URL on unmount
  useEffect(() => {
    return () => {
      if (imagePreview) {
        // Only revoke blob URLs, not data URLs
        if (imagePreview.startsWith('blob:')) {
          URL.revokeObjectURL(imagePreview);
        }
      }
    };
  }, [imagePreview]);

  const [newCourse, setNewCourse] = useState({
    title: "",
    description: "",
    image_url: "",
    duration_hours: 1,
    category: "",
    type: "live",
    status: "draft",
    price: [] as Pricing[],
    who_is_suitable_for: "",
    program_structure: "",
    intro_video_url: "",
    topics: [{
      title: "",
      subtopics: [{ title: "", content: "" }]
    }],
    trainers: [] as string[],
    hidden: false,
    hidden_from: 'all' as 'all' | 'students' | 'trainers',
    free_trial: false,
    partner_yoga_enabled: false
  });

  const [editCourse, setEditCourse] = useState({
    title: "",
    description: "",
    type: "live",
    status: "draft",
    duration_hours: 1,
    topics: [{
      title: "",
      subtopics: [{ title: "", content: "" }]
    }],
    trainers: [] as string[],
    price: [] as Pricing[],
    category: "",
    who_is_suitable_for: "",
    program_structure: "",
    intro_video_url: "",
    hidden: false,
    hidden_from: 'all' as 'all' | 'students' | 'trainers',
    free_trial: false,
    partner_yoga_enabled: false
  });

  // Monitor user state changes and trigger fetch if needed
  useEffect(() => {
    console.log("User state changed:", user);
    if (user?.accessToken && courses.length === 0) {
      console.log("User available but no courses loaded, triggering fetch");
      fetchCourses(true); // Always reset pagination on fallback fetch
      fetchCategories();
    }
  }, [user]);

  // Fetch courses and categories when user is available
  useEffect(() => {
    console.log("Courses useEffect triggered, user:", user);
    if (user?.accessToken) {
      console.log("User access token available, fetching courses and categories");
      fetchCourses(true); // Always reset pagination on initial load
      fetchCategories();
    } else {
      console.log("No user access token available yet");
    }
  }, [user?.accessToken]);

  // Fetch batch counts for courses
  const fetchBatchCounts = useCallback(async (courseIds: string[]) => {
    if (!user?.accessToken || courseIds.length === 0) {
      return;
    }

    try {
      // Fetch all batches
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.batch.getAll}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.accessToken}`
        },
        credentials: 'include'
      });

      if (!response.ok) {
        console.error("Failed to fetch batches for counting");
        return;
      }

      const data = await response.json();
      const batches = data.data || [];

      // Count batches per course
      const counts: Record<string, number> = {};
      batches.forEach((batch: any) => {
        const courseId = batch.course_id?._id?.toString() || batch.course_id?.toString();
        if (courseId) {
          counts[courseId] = (counts[courseId] || 0) + 1;
        }
      });

      setBatchCounts(counts);
      console.log("Batch counts:", counts);
    } catch (error) {
      console.error("Error fetching batch counts:", error);
    }
  }, [user?.accessToken]);

  // Refetch batch counts when courses change
  useEffect(() => {
    if (courses.length > 0 && user?.accessToken) {
      fetchBatchCounts(courses.map(c => c._id));
    }
  }, [courses.length, user?.accessToken, fetchBatchCounts]);

  // Helper functions
  const getSelectedCourse = () => {
    return courses.find(course => course._id === selectedCourseId || course.id === selectedCourseId);
  };

  const handleTrainerToggle = (trainerId: string, isEdit = false) => {
    if (isEdit) {
      setEditCourse(prev => ({
        ...prev,
        trainers: prev.trainers.includes(trainerId) 
          ? prev.trainers.filter(id => id !== trainerId) 
          : [...prev.trainers, trainerId]
      }));
    } else {
      const newSelectedTrainers = selectedTrainers.includes(trainerId)
        ? selectedTrainers.filter(id => id !== trainerId)
        : [...selectedTrainers, trainerId];
      
      setSelectedTrainers(newSelectedTrainers);
      
      setNewCourse(prev => ({
        ...prev,
        trainers: newSelectedTrainers
      }));
    }
  };

  // Fetch courses from the server API
  const fetchCourses = async (reset = false) => {
    console.log("fetchCourses called with reset:", reset, "user:", user);
    if (!user?.accessToken) {
      console.log("No access token available, skipping fetchCourses");
      return;
    }
    
    try {
      setLoading(true);
      console.log("Starting to fetch courses...");
      
      // For admins, load all courses by fetching all pages (only when reset=true)
      // For non-admins, just load the first page
      // When reset=false, only load the next page (for pagination)
      const isAdmin = user?.role === 'admin';
      let allCourses: any[] = [];
      let currentToken: string | null = null;
      let hasMore = true;
      let pageCount = 0;
      const maxPages = 100; // Safety limit to prevent infinite loops
      
      // If reset, clear the token and existing courses to start from beginning
      if (reset) {
        dispatch(setNextToken({ type: 'courses', token: null }));
        setCourses([]); // Clear existing courses immediately
        currentToken = null;
      } else {
        // If not resetting, only fetch the next page (for pagination)
        currentToken = nextTokenCourses;
        if (!currentToken) {
          // No token means we're at the beginning, so this is effectively a reset
          currentToken = null;
        }
      }
      
      // Determine if we should fetch all pages
      // Only fetch all pages if: reset=true AND user is admin
      // Otherwise, just fetch one page
      const shouldFetchAllPages = reset && isAdmin;
      
      // Fetch pages: all pages for admins on reset, or just one page otherwise
      while (hasMore && (shouldFetchAllPages || pageCount === 0) && pageCount < maxPages) {
        // Build URL with query params
        let urlString = `${API_BASE_URL}${API_ENDPOINTS.course.getAll}`;
        if (currentToken) {
          const separator = urlString.includes('?') ? '&' : '?';
          urlString += `${separator}nextToken=${encodeURIComponent(currentToken)}`;
        }
        
        console.log(`Fetching courses page ${pageCount + 1}, token:`, currentToken);
        
        // Make API call to get courses
        const response = await fetch(urlString, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${user?.accessToken}`
          },
          credentials: 'include'
        });

        const responseData = await response.json();
        console.log(`Page ${pageCount + 1} response:`, responseData);
        
        if (!response.ok) {
          toast.error(responseData.message || "Error loading courses");
          console.error("fetchCourses error:", responseData);
          break;
        }

        // Extract courses and nextToken from response
        const coursesData = responseData.data?.courses || [];
        const nextToken = responseData.data?.nextToken || null;

        console.log(`Page ${pageCount + 1} - Received courses:`, coursesData.length, "nextToken:", nextToken);

        // Accumulate courses (deduplicate by _id to prevent duplicates)
        const existingIds = new Set(allCourses.map(c => c._id?.toString()));
        const newCourses = coursesData.filter(c => c._id && !existingIds.has(c._id.toString()));
        allCourses = [...allCourses, ...newCourses];
        
        console.log(`Page ${pageCount + 1} - Added ${newCourses.length} new courses (${coursesData.length - newCourses.length} duplicates skipped)`);
        
        // Check if there are more pages
        // Stop if we got no new courses (all were duplicates) or if nextToken is null
        hasMore = nextToken !== null && coursesData.length > 0 && newCourses.length > 0;
        currentToken = nextToken;
        pageCount++;
        
        // For non-admins, only load first page
        if (!isAdmin) {
          break;
        }
      }

      console.log(`Total unique courses fetched across ${pageCount} page(s):`, allCourses.length);

      // Store the last next token in Redux (for potential future pagination)
      if (currentToken) {
        dispatch(setNextToken({ type: 'courses', token: currentToken }));
      }

      // Apply frontend filtering for safety (admin should see all courses, but this provides extra protection)
      const userRole = user?.role;
      // Additional deduplication pass after filtering
      const uniqueCoursesMap = new Map<string, any>();
      allCourses.forEach(course => {
        if (course._id) {
          const courseId = course._id.toString();
          if (!uniqueCoursesMap.has(courseId)) {
            uniqueCoursesMap.set(courseId, course);
          }
        }
      });
      const filteredCoursesData = filterCoursesByRole(Array.from(uniqueCoursesMap.values()), userRole);

      const formattedCourses = filteredCoursesData.map((course: any) => {
        // Use the types field from server, fallback to duration-based logic for backward compatibility
        const courseType = course.types || (course.duration_hours > 0 ? "video" : "live");
        const courseStatus = course.is_published ? "active" : "draft";
        
        console.log("Course data from server:", {
          _id: course._id,
          title: course.title,
          types: course.types,
          duration_hours: course.duration_hours,
          price: course.price,
          courseType
        });
        
        // Default curriculum if none exists
        const defaultCurriculum = [{
          title: "Sample Topic",
          subtopics: [{ title: "Sample Subtopic", content: "Sample content" }]
        }];
        
        return {
          _id: course._id,
          id: course._id, // For backwards compatibility
          title: course.title,
          description: course.description,
          type: courseType,
          status: courseStatus,
          topics: defaultCurriculum, // TODO: Fetch from curriculum API
          trainers: course.trainers || [], // Use actual trainers from server
          enrollments: 0, // Not used anymore but kept for interface compatibility
          batches: 0, // Will be updated with actual batch count
          last_updated: course.updatedAt || course.updated_at,
          image_url: course.image_url,
          created_at: course.createdAt || course.created_at,
          duration_hours: course.duration_hours,
          is_published: course.is_published,
          hidden: course.hidden || false,
          hidden_from: course.hidden_from || 'all',
          free_trial: course.free_trial || false,
          partner_yoga_enabled: course.partner_yoga_enabled || false,
          created_by: course.created_by,
          category: course.category,
          price: Array.isArray(course.price) ? course.price : [],
          who_is_suitable_for: course.who_is_suitable_for || "",
          program_structure: course.program_structure || "",
          intro_video_url: course.intro_video_url || ""
        };
      });

      // Final deduplication of formatted courses by _id to ensure no duplicates
      const finalUniqueCourses = new Map<string, typeof formattedCourses[0]>();
      formattedCourses.forEach(course => {
        if (course._id) {
          const courseId = course._id.toString();
          if (!finalUniqueCourses.has(courseId)) {
            finalUniqueCourses.set(courseId, course);
          }
        }
      });
      const uniqueFormattedCourses = Array.from(finalUniqueCourses.values());

      console.log("Setting courses:", uniqueFormattedCourses.length, "unique courses (", formattedCourses.length - uniqueFormattedCourses.length, "duplicates removed)");
      setCourses(uniqueFormattedCourses);
      
      // Batch counts will be fetched by the useEffect hook
      
    } catch (error) {
      toast.error("Error loading courses");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };


  // Fetch categories from the server API
  const fetchCategories = async () => {
    if (!user?.accessToken) {
      console.log("No access token available, skipping fetchCategories");
      return;
    }
    
    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.category.getAll}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user?.accessToken}`
        },
        credentials: 'include'
      });

      const responseData = await response.json();
      
      if (!response.ok) {
        toast.error(responseData.message || "Error loading categories");
        console.error(responseData);
        return;
      }

      const categoriesData = responseData.data?.categories || [];
      setCategories(categoriesData);
    } catch (error) {
      toast.error("Error loading categories");
      console.error(error);
    }
  };

  // Image upload functions
  const handleImageSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    
    if (file) {
      // Validate file type
      if (!file.type.startsWith('image/')) {
        toast.error("Please select a valid image file");
        event.target.value = ''; // Clear the input
        return;
      }
      
      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        toast.error("Image size must be less than 5MB");
        event.target.value = ''; // Clear the input
        return;
      }
      
      setSelectedImage(file);
      
      try {
        // Use FileReader to create preview
        const reader = new FileReader();
        reader.onload = (e) => {
          const result = e.target?.result as string;
          setImagePreview(result);
        };
        reader.onerror = (e) => {
          console.error("FileReader error:", e);
          toast.error("Failed to create image preview");
          setSelectedImage(null);
          event.target.value = '';
        };
        reader.readAsDataURL(file);
      } catch (error) {
        console.error("Error creating preview:", error);
        toast.error("Error creating image preview");
        setSelectedImage(null);
        event.target.value = ''; // Clear the input
      }
    }
  };

  const removeImage = () => {
    setSelectedImage(null);
    if (imagePreview) {
      // Only revoke blob URLs, not data URLs
      if (imagePreview.startsWith('blob:')) {
        URL.revokeObjectURL(imagePreview);
      }
    }
    setImagePreview(null);
  };

  const resetCreateForm = () => {
    setNewCourse({
      title: '',
      description: '',
      image_url: '',
      duration_hours: 1,
      category: '',
      status: 'draft',
      type: 'live',
      trainers: [],
      price: [],
      who_is_suitable_for: '',
      program_structure: '',
      intro_video_url: '',
      topics: [{
        title: "",
        subtopics: [{ title: "", content: "" }]
      }],
      hidden: false,
      hidden_from: 'all',
      free_trial: false,
      partner_yoga_enabled: false
    });
    // Clean up any existing image preview
    if (imagePreview) {
      // Only revoke blob URLs, not data URLs
      if (imagePreview.startsWith('blob:')) {
        URL.revokeObjectURL(imagePreview);
      }
    }
    setImagePreview(null);
    setSelectedImage(null);
    setSelectedTrainers([]);
  };


  // Course operations
  const handleCreateCourse = async () => {
    // Perform validation
    if (!newCourse.title.trim()) {
      toast.error("Course title is required");
      return;
    }

    if (!newCourse.description.trim()) {
      toast.error("Course description is required");
      return;
    }

    if (!selectedImage) {
      toast.error("Course image is required");
      return;
    }

    if (!newCourse.duration_hours || newCourse.duration_hours < 1) {
      toast.error("Duration must be at least 1 hour");
      return;
    }

    if (!newCourse.category) {
      toast.error("Category is required");
      return;
    }

    try {
      setLoading(true);
      
      // Prepare form data for file upload
      const formData = new FormData();
      formData.append('title', newCourse.title);
      formData.append('description', markdownToHtml(newCourse.description));
      formData.append('duration_hours', newCourse.duration_hours.toString());
      formData.append('category', newCourse.category);
      formData.append('image', selectedImage);
      formData.append('is_published', (newCourse.status === 'active').toString());
      formData.append('types', newCourse.type);
      formData.append('trainers', JSON.stringify(newCourse.trainers));
      formData.append('price', JSON.stringify(newCourse.price));
      formData.append('who_is_suitable_for', markdownToHtml(newCourse.who_is_suitable_for));
      formData.append('program_structure', markdownToHtml(newCourse.program_structure));
      formData.append('intro_video_url', (newCourse.intro_video_url || '').trim());
      formData.append('hidden', (newCourse.hidden ?? false).toString());
      formData.append('hidden_from', newCourse.hidden ? (newCourse.hidden_from || 'all') : 'all');
      formData.append('free_trial', (newCourse.free_trial ?? false).toString());
      formData.append('partner_yoga_enabled', (newCourse.partner_yoga_enabled ?? false).toString());
      
      console.log("Create Course - Sending data:", {
        title: newCourse.title,
        description: newCourse.description,
        duration_hours: newCourse.duration_hours,
        category: newCourse.category,
        is_published: newCourse.status === 'active',
        types: newCourse.type,
        trainers: newCourse.trainers,
        price: newCourse.price,
        hidden: newCourse.hidden
      });

      // Make API call to create course with file upload
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.course.create}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${user?.accessToken}`
        },
        credentials: 'include',
        body: formData
      });

      const responseData = await response.json();

      if (!response.ok) {
        toast.error(responseData.message || "Error creating course");
        console.error(responseData);
        return;
      }

      toast.success("Course created successfully!");
      setOpenModal(null);
      
      // Reset form
      setNewCourse({
        title: "",
        description: "",
        image_url: "",
        duration_hours: 1,
        category: "",
        type: "live",
        status: "draft",
        price: [],
        who_is_suitable_for: "",
        program_structure: "",
        intro_video_url: "",
        topics: [{
          title: "",
          subtopics: [{ title: "", content: "" }]
        }],
        trainers: [],
        hidden: false,
        hidden_from: 'all',
        free_trial: false,
        partner_yoga_enabled: false
      });

      setSelectedTrainers([]);
      setSelectedImage(null);
      setImagePreview(null);
      
      // Refresh course list from the beginning
      fetchCourses(true);
      
    } catch (error) {
      toast.error("Error creating course");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCourse = async () => {
    if (!selectedCourseId) return;
    
    try {
      setLoading(true);
      
      // Make API call to delete course
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.course.delete}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user?.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify({ id: selectedCourseId })
      });

      const responseData = await response.json();

      if (!response.ok) {
        toast.error(responseData.message || "Error deleting course");
        console.error(responseData);
        return;
      }

      toast.success("Course deleted successfully!");
      setOpenModal(null);
      setSelectedCourseId(null);
      
      // Refresh course list from the beginning
      fetchCourses(true);
      
    } catch (error) {
      toast.error("Error deleting course");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  // Modify handleViewCourse to navigate to the detail page
  const handleViewCourse = (courseId: string) => {
    navigate(`/admin/course-detail/${courseId}`);
  };

  const handleEditCourse = (courseId: string) => {
    const course = courses.find(course => course._id === courseId || course.id === courseId);
    if (course) {
      setSelectedCourseId(courseId);
      setEditCourse({
        title: course.title,
        description: course.description,
        type: course.type,
        status: course.status,
        duration_hours: course.duration_hours || 1,
        topics: course.topics || [{
          title: "",
          subtopics: [{ title: "", content: "" }]
        }],
        trainers: course.trainers || [],
        price: Array.isArray(course.price) ? course.price : [],
        // category may arrive as a populated { _id, name } object or a raw id string.
        category: (course.category as any)?._id || course.category || "",
        who_is_suitable_for: course.who_is_suitable_for || "",
        program_structure: course.program_structure || "",
        intro_video_url: course.intro_video_url || "",
        hidden: course.hidden || false,
        hidden_from: course.hidden_from || 'all',
        free_trial: course.free_trial || false,
        partner_yoga_enabled: course.partner_yoga_enabled || false
      });
      setEditSelectedImage(null);
      setEditImagePreview(course.image_url || null);
      setEditOriginalImageUrl(course.image_url || null);
      setOpenModal("edit");
    }
  };

  const handleCopyPublicLink = async (courseId: string) => {
    if (!user?.accessToken) {
      toast.error('Authentication required');
      return;
    }
    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.course.generateShareLink}/${courseId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.accessToken}`,
        },
        credentials: 'include',
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.message || 'Could not generate link');
      const rawUrl = body?.data?.url as string | undefined;
      const url = rawUrl ? rawUrl.replace(/^https?:\/\/[^/]+/, window.location.origin) : '';
      if (!url) throw new Error('No link returned');
      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(url);
        } catch {
          window.prompt('Copy this public course link', url);
        }
      } else {
        window.prompt('Copy this public course link', url);
      }
      toast.success('Public course link copied');
    } catch (error: any) {
      console.error('Public link error:', error);
      toast.error(error?.message || 'Could not copy public link');
    }
  };

  const handleEditImageSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error("Please select a valid image file");
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image size must be less than 5MB");
      event.target.value = '';
      return;
    }

    setEditSelectedImage(file);
    const reader = new FileReader();
    reader.onload = (e) => setEditImagePreview((e.target?.result as string) || null);
    reader.onerror = () => {
      toast.error("Failed to create image preview");
      setEditSelectedImage(null);
      event.target.value = '';
    };
    reader.readAsDataURL(file);
  };

  // Cancels the pending local selection and reverts to the course's saved image —
  // this does not delete the saved image itself (the backend never clears image_url
  // on an update where none is provided, so there is no "remove image" action here).
  const cancelEditImageChange = () => {
    setEditSelectedImage(null);
    setEditImagePreview(editOriginalImageUrl);
  };

  const handleUpdateCourse = async () => {
    if (!selectedCourseId || !editCourse.title.trim()) {
      toast.error("Course title is required");
      return;
    }

    if (!editCourse.description.trim()) {
      toast.error("Course description is required");
      return;
    }

    try {
      setLoading(true);

      // multipart/form-data, matching handleCreateCourse — this is what lets a newly
      // selected thumbnail (editSelectedImage) reach the backend as a real file upload.
      // When no new file was picked, `image` is simply omitted: the backend only
      // touches image_url when a file (or a non-empty image_url) is actually sent.
      const formData = new FormData();
      formData.append('title', editCourse.title);
      formData.append('description', markdownToHtml(editCourse.description));
      formData.append('duration_hours', editCourse.duration_hours.toString());
      formData.append('is_published', (editCourse.status === 'active').toString());
      formData.append('category', editCourse.category);
      formData.append('types', editCourse.type);
      formData.append('trainers', JSON.stringify(editCourse.trainers));
      formData.append('price', JSON.stringify(editCourse.price));
      formData.append('who_is_suitable_for', markdownToHtml(editCourse.who_is_suitable_for));
      formData.append('program_structure', markdownToHtml(editCourse.program_structure));
      formData.append('intro_video_url', (editCourse.intro_video_url || '').trim());
      formData.append('hidden', editCourse.hidden.toString());
      formData.append('hidden_from', editCourse.hidden ? (editCourse.hidden_from || 'all') : 'all');
      formData.append('free_trial', editCourse.free_trial.toString());
      formData.append('partner_yoga_enabled', (editCourse.partner_yoga_enabled ?? false).toString());
      if (editSelectedImage) {
        formData.append('image', editSelectedImage);
      }

      console.log("Update Course - Sending data:", {
        title: editCourse.title,
        duration_hours: editCourse.duration_hours,
        category: editCourse.category,
        types: editCourse.type,
        hasNewImage: !!editSelectedImage
      });

      // Make API call to update course
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.course.update}/${selectedCourseId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${user?.accessToken}`
        },
        credentials: 'include',
        body: formData
      });

      const responseData = await response.json();

      if (!response.ok) {
        toast.error(responseData.message || "Error updating course");
        console.error(responseData);
        return;
      }

      // TODO: Handle pricing plan updates via separate API endpoint

      toast.success("Course updated successfully!");
      setOpenModal(null);
      
      // Reset form
      setEditCourse({
        title: "",
        description: "",
        type: "live",
        status: "draft",
        duration_hours: 1,
        topics: [{
          title: "",
          subtopics: [{ title: "", content: "" }]
        }],
        trainers: [],
        price: [],
        category: "",
        who_is_suitable_for: "",
        program_structure: "",
        intro_video_url: "",
        hidden: false,
        hidden_from: 'all',
        free_trial: false,
        partner_yoga_enabled: false
      });
      setEditSelectedImage(null);
      setEditImagePreview(null);
      setEditOriginalImageUrl(null);

      // Refresh course list from the beginning
      fetchCourses(true);
      
    } catch (error) {
      toast.error("Error updating course");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  // Get course price for editing
  const fetchCoursePrice = async (courseId: string) => {
    try {
      const { data, error } = await supabase
        .from('pricing_plans')
        .select('price')
        .eq('course_id', courseId)
        .eq('is_active', true)
        .maybeSingle();

      if (error) {
        console.error("Error fetching course price:", error);
        return 0;
      }

      return data?.price || 0;
    } catch (error) {
      console.error("Error fetching course price:", error);
      return 0;
    }
  };

  const initializeEditCourse = async (courseId: string) => {
    try {
      const course = courses.find(c => c._id === courseId || c.id === courseId);
      if (!course) return;

      const price = await fetchCoursePrice(courseId);
      
      setEditCourse({
        title: course.title,
        description: course.description,
        type: course.type,
        status: course.status,
        duration_hours: course.duration_hours,
        topics: course.topics || [{
          title: "",
          subtopics: [{ title: "", content: "" }]
        }],
        trainers: course.trainers || [],
        price
      });
    } catch (error) {
      console.error("Error initializing edit course:", error);
    }
  };

  // Filter courses based on search term and tab selection
  const filteredCourses = courses.filter(course => 
    (course.title.toLowerCase().includes(searchTerm.toLowerCase()) || searchTerm === "") &&
    (tabView === "all" || 
      (tabView === "live" && course.type === "live") ||
      (tabView === "video" && course.type === "video") ||
      (tabView === "webinar" && course.type === "webinar") ||
      (tabView === "draft" && course.status === "draft"))
  );

  // Pagination
  const {
    currentPage,
    totalPages,
    paginatedData: paginatedCourses,
    goToPage,
    canGoNext,
    canGoPrevious,
    startIndex,
    endIndex,
    totalItems,
  } = usePagination({ data: filteredCourses, itemsPerPage: 10 });

  // Format date
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    }).format(date);
  };

  // Add new topic to course curriculum
  const addTopic = (isEdit = false) => {
    if (isEdit) {
      setEditCourse({
        ...editCourse,
        topics: [
          ...editCourse.topics,
          { title: "", subtopics: [{ title: "", content: "" }] }
        ]
      });
    } else {
      setNewCourse({
        ...newCourse,
        topics: [
          ...newCourse.topics,
          { title: "", subtopics: [{ title: "", content: "" }] }
        ]
      });
    }
  };

  // Add new subtopic to a topic
  const addSubtopic = (topicIndex: number, isEdit = false) => {
    if (isEdit) {
      const updatedTopics = [...editCourse.topics];
      updatedTopics[topicIndex].subtopics.push({ title: "", content: "" });
      setEditCourse({
        ...editCourse,
        topics: updatedTopics
      });
    } else {
      const updatedTopics = [...newCourse.topics];
      updatedTopics[topicIndex].subtopics.push({ title: "", content: "" });
      setNewCourse({
        ...newCourse,
        topics: updatedTopics
      });
    }
  };

  // Update topic title
  const updateTopicTitle = (topicIndex: number, title: string, isEdit = false) => {
    if (isEdit) {
      const updatedTopics = [...editCourse.topics];
      updatedTopics[topicIndex].title = title;
      setEditCourse({
        ...editCourse,
        topics: updatedTopics
      });
    } else {
      const updatedTopics = [...newCourse.topics];
      updatedTopics[topicIndex].title = title;
      setNewCourse({
        ...newCourse,
        topics: updatedTopics
      });
    }
  };

  // Update subtopic
  const updateSubtopic = (topicIndex: number, subtopicIndex: number, field: 'title' | 'content', value: string, isEdit = false) => {
    if (isEdit) {
      const updatedTopics = [...editCourse.topics];
      updatedTopics[topicIndex].subtopics[subtopicIndex][field] = value;
      setEditCourse({
        ...editCourse,
        topics: updatedTopics
      });
    } else {
      const updatedTopics = [...newCourse.topics];
      updatedTopics[topicIndex].subtopics[subtopicIndex][field] = value;
      setNewCourse({
        ...newCourse,
        topics: updatedTopics
      });
    }
  };

  // Remove topic
  const removeTopic = (topicIndex: number, isEdit = false) => {
    if (isEdit) {
      const updatedTopics = editCourse.topics.filter((_, index) => index !== topicIndex);
      setEditCourse({
        ...editCourse,
        topics: updatedTopics
      });
    } else {
      const updatedTopics = newCourse.topics.filter((_, index) => index !== topicIndex);
      setNewCourse({
        ...newCourse,
        topics: updatedTopics
      });
    }
  };

  // Remove subtopic
  const removeSubtopic = (topicIndex: number, subtopicIndex: number, isEdit = false) => {
    if (isEdit) {
      const updatedTopics = [...editCourse.topics];
      updatedTopics[topicIndex].subtopics = updatedTopics[topicIndex].subtopics.filter((_, index) => index !== subtopicIndex);
      setEditCourse({
        ...editCourse,
        topics: updatedTopics
      });
    } else {
      const updatedTopics = [...newCourse.topics];
      updatedTopics[topicIndex].subtopics = updatedTopics[topicIndex].subtopics.filter((_, index) => index !== subtopicIndex);
      setNewCourse({
        ...newCourse,
        topics: updatedTopics
      });
    }
  };

  return (
    <>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Courses</h1>
          <p className="text-sm text-gray-500">
            Create and manage your online courses
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button 
            variant="outline" 
            onClick={() => fetchCourses()}
            className="border-blue-500 text-blue-500 hover:bg-blue-500 hover:text-white transition-colors duration-200"
          >
            Refresh
          </Button>
          <Button 
            className="flex items-center gap-2 bg-blue-500 text-white hover:bg-blue-600 transition-colors duration-200" 
            onClick={() => {
              resetCreateForm();
              setOpenModal("create");
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Create Course</span>
          </Button>
        </div>
      </div>

      <Card className="mb-8">
        <CardHeader>
          <CardTitle className="text-xl">Course Management</CardTitle>
          <CardDescription>
            View, edit, and organize all your courses
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col md:flex-row justify-between mb-6 gap-4">
            <div className="relative w-full md:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <Input 
                placeholder="Search courses..." 
                className="pl-9" 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <Tabs defaultValue="all" className="w-full md:w-auto" onValueChange={setTabView}>
              <TabsList>
                <TabsTrigger value="all">All Courses</TabsTrigger>
                <TabsTrigger value="live">Live Courses</TabsTrigger>
                <TabsTrigger value="video">Video Courses</TabsTrigger>
                <TabsTrigger value="webinar">Webinars</TabsTrigger>
                <TabsTrigger value="draft">Drafts</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Course Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Trainers</TableHead>
                <TableHead>Batches</TableHead>
                <TableHead>Last Updated</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8">
                    Loading courses...
                  </TableCell>
                </TableRow>
              ) : paginatedCourses.length > 0 ? (
                paginatedCourses.map((course) => (
                  <TableRow key={course._id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-gray-500" />
                        {course.title}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge 
                        variant={course.type === "live" ? "default" : "secondary"} 
                        className="flex w-fit items-center gap-1 transition-colors duration-200"
                        style={course.type === "live" ? { 
                          backgroundColor: "#dbeafe", 
                          color: "#1e40af" 
                        } : {}}
                        onMouseEnter={(e) => {
                          if (course.type === "live") {
                            e.currentTarget.style.backgroundColor = "#bfdbfe";
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (course.type === "live") {
                            e.currentTarget.style.backgroundColor = "#dbeafe";
                          }
                        }}
                      >
                        {course.type === "live" ? (
                          <>
                            <Calendar className="h-3 w-3" />
                            Live
                          </>
                        ) : course.type === "webinar" ? (
                          <>
                            <ExternalLink className="h-3 w-3" />
                            Webinar
                          </>
                        ) : (
                          <>
                            <Video className="h-3 w-3" />
                            Video
                          </>
                        )}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={course.status === "active" ? "outline" : "secondary"}>
                        {course.status === "active" ? "Published" : "Draft"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        {course.trainers && course.trainers.length > 0 ? (
                          <Badge variant="secondary" className="text-xs">
                            {course.trainers[0].first_name} {course.trainers[0].last_name}
                            {course.trainers.length > 1 && ` +${course.trainers.length - 1} more`}
                          </Badge>
                        ) : (
                          <span className="text-gray-400 text-sm">No trainers</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-gray-500" />
                        {batchCounts[course._id] ?? 0}
                      </div>
                    </TableCell>
                    <TableCell>{formatDate(course.last_updated)}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                            <MoreVertical className="h-4 w-4" />
                            <span className="sr-only">Open menu</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleViewCourse(course._id)}>
                            <Eye className="mr-2 h-4 w-4" />
                            View Details
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleEditCourse(course._id)}>
                            <Pencil className="mr-2 h-4 w-4" />
                            Edit
                          </DropdownMenuItem>
                          {course.hidden && (
                            <DropdownMenuItem onClick={() => handleCopyPublicLink(course._id)}>
                              <LinkIcon className="mr-2 h-4 w-4" />
                              Copy Public Link
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem 
                            onClick={() => {
                              setSelectedCourseId(course._id);
                              setOpenModal("delete");
                            }}
                            className="text-red-600 focus:text-red-600"
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-gray-500">
                    No courses found. 
                    {searchTerm && (
                      <span> Try adjusting your search.</span>
                    )}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          {filteredCourses.length > 0 && (
            <PaginationControls
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={goToPage}
              canGoNext={canGoNext}
              canGoPrevious={canGoPrevious}
              startIndex={startIndex}
              endIndex={endIndex}
              totalItems={totalItems}
            />
          )}
        </CardContent>
      </Card>

      {/* Create Course Dialog */}
      <Dialog open={openModal === "create"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create New Course</DialogTitle>
            <DialogDescription>
              Fill out the form below to create a new course.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            <div className="space-y-2">
              <Label htmlFor="title">Course Title</Label>
              <Input 
                id="title" 
                value={newCourse.title}
                onChange={(e) => setNewCourse({...newCourse, title: e.target.value})}
                placeholder="e.g., Prenatal Yoga for Beginners"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="description">Course Description</Label>
              <div className="border rounded-md">
                <MDEditor
                  value={newCourse.description}
                  onChange={(value) => setNewCourse({...newCourse, description: value || ""})}
                  data-color-mode="light"
                  height={300}
                  textareaProps={{
                    placeholder: "Describe what your course covers... Use the toolbar above to format your text with bold, italics, bullet points, etc."
                  }}
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="course_image">Course Image</Label>
              <div className="space-y-4">
                {!imagePreview || !selectedImage ? (
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-gray-400 transition-colors">
                    <input
                      type="file"
                      id="course_image"
                      accept="image/*"
                      onChange={handleImageSelect}
                      className="hidden"
                      key={openModal === "create" ? "create-input" : "default-input"}
                    />
                    <label htmlFor="course_image" className="cursor-pointer">
                      <Upload className="mx-auto h-12 w-12 text-gray-400" />
                      <p className="mt-2 text-sm text-gray-600">
                        Click to upload an image
                      </p>
                      <p className="text-xs text-gray-500">
                        PNG, JPG, GIF up to 5MB
                      </p>
                    </label>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Show the preview */}
                    <div className="relative">
                      <div className="w-full h-48 bg-gray-100 rounded-lg border flex items-center justify-center">
                        <img
                          key={imagePreview} // Force re-render when URL changes
                          src={imagePreview}
                          alt="Course preview"
                          className="max-w-full max-h-full object-contain"
                          onLoad={() => console.log("Image loaded successfully")}
                          onError={(e) => {
                            console.error("Image failed to load:", e);
                            console.error("Image src:", imagePreview);
                            toast.error("Failed to load image preview");
                          }}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="absolute top-2 right-2"
                        onClick={removeImage}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                    
                    {/* Show upload area below for changing image */}
                    <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center hover:border-gray-400 transition-colors">
                      <input
                        type="file"
                        id="course_image_change"
                        accept="image/*"
                        onChange={handleImageSelect}
                        className="hidden"
                        key={`change-${openModal === "create" ? "create-input" : "default-input"}`}
                      />
                      <label htmlFor="course_image_change" className="cursor-pointer">
                        <Upload className="mx-auto h-8 w-8 text-gray-400" />
                        <p className="mt-1 text-sm text-gray-600">
                          Click to change image
                        </p>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="duration_hours">Duration (Hours)</Label>
              <Input 
                id="duration_hours" 
                type="number"
                min="1"
                max="1000"
                value={newCourse.duration_hours}
                onChange={(e) => setNewCourse({...newCourse, duration_hours: parseInt(e.target.value) || 1})}
                placeholder="Enter duration in hours"
                required
              />
            </div>
            
            <div className="space-y-2">
              <Label>Pricing Packages</Label>
              <div className="space-y-3">
                {(newCourse.price || []).map((pricing, index) => {
                  const durationType = pricing.durationType || 'monthly';
                  const maxDuration = durationType === 'daily' ? 30 : durationType === 'weekly' ? 12 : 12;
                  
                  return (
                    <div key={index} className="flex gap-2 items-end">
                      <div className="flex-1">
                        <Label htmlFor={`duration-type-${index}`}>Duration Type</Label>
                        <Select
                          value={durationType}
                          onValueChange={(value) => {
                            const currentPrice = newCourse.price || [];
                            const newPrice = [...currentPrice];
                            const newMaxDuration = value === 'daily' ? 30 : value === 'weekly' ? 12 : 12;
                            newPrice[index] = { 
                              ...newPrice[index], 
                              durationType: value as 'daily' | 'weekly' | 'monthly',
                              duration: Math.min(newPrice[index].duration || 1, newMaxDuration)
                            };
                            setNewCourse({...newCourse, price: newPrice});
                          }}
                        >
                          <SelectTrigger id={`duration-type-${index}`}>
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="daily">Daily</SelectItem>
                            <SelectItem value="weekly">Weekly</SelectItem>
                            <SelectItem value="monthly">Monthly</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex-1">
                        <Label htmlFor={`duration-${index}`}>Duration Value</Label>
                        <Select
                          value={String(pricing.duration || 1)}
                          onValueChange={(value) => {
                            const currentPrice = newCourse.price || [];
                            const newPrice = [...currentPrice];
                            newPrice[index] = { ...newPrice[index], duration: parseInt(value) };
                            setNewCourse({...newCourse, price: newPrice});
                          }}
                        >
                          <SelectTrigger id={`duration-${index}`}>
                            <SelectValue placeholder="Select duration" />
                          </SelectTrigger>
                          <SelectContent>
                            {Array.from({ length: maxDuration }, (_, i) => i + 1).map((num) => (
                              <SelectItem key={num} value={String(num)}>
                                {num}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex-1">
                        <Label htmlFor={`amount-${index}`}>Price (₹)</Label>
                        <Input
                          id={`amount-${index}`}
                          type="number"
                          min="0"
                          step="0.01"
                          value={pricing.amount}
                          onChange={(e) => {
                            const currentPrice = newCourse.price || [];
                            const newPrice = [...currentPrice];
                            newPrice[index] = { ...newPrice[index], amount: parseFloat(e.target.value) || 0 };
                            setNewCourse({...newCourse, price: newPrice});
                          }}
                          placeholder="Enter price"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const currentPrice = newCourse.price || [];
                          const newPrice = currentPrice.filter((_, i) => i !== index);
                          setNewCourse({...newCourse, price: newPrice});
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  );
                })}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const currentPrice = newCourse.price || [];
                    setNewCourse({
                      ...newCourse,
                      price: [...currentPrice, { duration: 1, durationType: 'monthly', amount: 0 }]
                    });
                  }}
                >
                  Add Pricing Package
                </Button>
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="who_is_suitable_for">Who is it suitable for?</Label>
              <div className="border rounded-md">
                <MDEditor
                  value={newCourse.who_is_suitable_for}
                  onChange={(value) => setNewCourse({...newCourse, who_is_suitable_for: value || ""})}
                  data-color-mode="light"
                  height={200}
                  textareaProps={{
                    placeholder: "Describe who this course is suitable for... Use the toolbar above to format your text with bold, italics, bullet points, etc."
                  }}
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="program_structure">Program Structure</Label>
              <div className="border rounded-md">
                <MDEditor
                  value={newCourse.program_structure}
                  onChange={(value) => setNewCourse({...newCourse, program_structure: value || ""})}
                  data-color-mode="light"
                  height={200}
                  textareaProps={{
                    placeholder: "Describe the program structure... Use the toolbar above to format your text with bold, italics, bullet points, etc."
                  }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="intro_video_url">Introduction Video</Label>
              <Input
                id="intro_video_url"
                type="url"
                value={newCourse.intro_video_url}
                onChange={(e) => setNewCourse({...newCourse, intro_video_url: e.target.value})}
                placeholder="https://www.youtube.com/watch?v=..."
              />
              <p className="text-xs text-muted-foreground">
                Paste a YouTube link. This video is shown to students on the course page before they purchase.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="category">Category</Label>
              <Select 
                onValueChange={(value) => setNewCourse({...newCourse, category: value})}
                value={newCourse.category}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map(category => (
                    <SelectItem key={category._id} value={category._id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="type">Course Type</Label>
                <Select 
                  onValueChange={(value) => setNewCourse({...newCourse, type: value})}
                  defaultValue={newCourse.type}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select course type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="live">Live Course</SelectItem>
                    <SelectItem value="video">Video Course</SelectItem>
                    <SelectItem value="webinar">Webinar Course</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="status">Initial Status</Label>
                <Select 
                  onValueChange={(value) => setNewCourse({...newCourse, status: value})}
                  defaultValue={newCourse.status}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="active">Published</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            
            <div className="flex items-center space-x-2 p-4 bg-amber-50 border border-amber-200 rounded-lg">
              <Checkbox
                id="hidden"
                checked={newCourse.hidden}
                onCheckedChange={(checked) => setNewCourse({...newCourse, hidden: !!checked})}
              />
              <div className="grid gap-1.5 leading-none">
                <Label
                  htmlFor="hidden"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                >
                  Hidden Course
                </Label>
                <p className="text-xs text-muted-foreground">
                  Hidden courses are not visible to students on the courses page. Only students enrolled by admin can access them.
                </p>
              </div>
            </div>

            {newCourse.hidden && (
              <div className="space-y-2 p-4 bg-amber-50/60 border border-amber-200 rounded-lg">
                <Label htmlFor="hidden_from">Hide this course from</Label>
                <Select
                  value={newCourse.hidden_from}
                  onValueChange={(value) => setNewCourse({ ...newCourse, hidden_from: value as 'all' | 'students' | 'trainers' })}
                >
                  <SelectTrigger id="hidden_from">
                    <SelectValue placeholder="Choose who it's hidden from" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Everyone (only admins can see it)</SelectItem>
                    <SelectItem value="students">Students (admins &amp; trainers can see it)</SelectItem>
                    <SelectItem value="trainers">Trainers (admins &amp; students can see it)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Choose who this hidden course should be hidden from. Admins can always see it.
                </p>
              </div>
            )}

            <div className="flex items-center space-x-2 p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
              <Checkbox
                id="free_trial"
                checked={newCourse.free_trial}
                onCheckedChange={(checked) => setNewCourse({...newCourse, free_trial: !!checked})}
              />
              <div className="grid gap-1.5 leading-none">
                <Label
                  htmlFor="free_trial"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                >
                  Free trial
                </Label>
                <p className="text-xs text-muted-foreground">
                  Lets users start a one-time 7-day free trial. Access is blocked after 7 days unless they purchase. Purchase reminders are sent on day 4, day 6 and 3 hours before it ends.
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2 p-4 bg-rose-50 border border-rose-200 rounded-lg">
              <Checkbox
                id="partner_yoga_enabled"
                checked={newCourse.partner_yoga_enabled}
                onCheckedChange={(checked) => setNewCourse({...newCourse, partner_yoga_enabled: !!checked})}
              />
              <div className="grid gap-1.5 leading-none">
                <Label
                  htmlFor="partner_yoga_enabled"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                >
                  Sunday Partner Yoga bonus
                </Label>
                <p className="text-xs text-muted-foreground">
                  Every Sunday at their batch time, paid students get the Partner Yoga bonus video — Routine 1 and Routine 2 alternately.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Assign Trainers</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-between">
                    {selectedTrainers.length > 0 ? `${selectedTrainers.length} trainer(s) selected` : "Select trainers"}
                    <ChevronDown className="h-4 w-4 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[300px] p-0" align="start">
                  <div className="p-2 space-y-2 max-h-[300px] overflow-y-auto">
                    {trainersLoading ? (
                      <div className="text-center text-sm text-gray-500">Loading trainers...</div>
                    ) : trainersError ? (
                      <div className="text-center text-sm text-red-500">Error loading trainers</div>
                    ) : trainers.length > 0 ? (
                      trainers.map(trainer => (
                        <div key={trainer.id} className="flex items-center space-x-2">
                          <Checkbox 
                            id={`trainer-${trainer.id}`}
                            checked={selectedTrainers.includes(trainer.id)}
                            onCheckedChange={() => handleTrainerToggle(trainer.id)}
                          />
                          <Label htmlFor={`trainer-${trainer.id}`} className="flex items-center space-x-2 cursor-pointer">
                            {trainer.first_name} {trainer.last_name}
                          </Label>
                        </div>
                      ))
                    ) : (
                      <div className="text-center text-sm text-gray-500">No trainers found</div>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </div>
          
          <DialogFooter>
            <Button type="button" onClick={handleCreateCourse} disabled={loading}>
              {loading ? 'Creating...' : 'Create Course'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Course Dialog */}
      <Dialog open={openModal === "delete"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Delete Course</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this course? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            <div className="space-y-2">
              <Label htmlFor="title">Course Title</Label>
              <Input 
                id="title" 
                value={getSelectedCourse()?.title || ""}
                disabled
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="description">Course Description</Label>
              <Textarea 
                id="description"
                value={getSelectedCourse()?.description || ""}
                disabled
              />
            </div>
          </div>
          
          <DialogFooter>
            <Button type="submit" onClick={handleDeleteCourse} disabled={loading} className="bg-red-500 text-white hover:bg-red-600">
              {loading ? 'Deleting...' : 'Delete Course'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Course Dialog */}
      <Dialog open={openModal === "view"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Course Details</DialogTitle>
            <DialogDescription>
              View all the details of the course.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            <div className="space-y-2">
              <Label htmlFor="title">Course Title</Label>
              <Input 
                id="title" 
                value={getSelectedCourse()?.title || ""}
                disabled
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="description">Course Description</Label>
              <Textarea 
                id="description"
                value={getSelectedCourse()?.description || ""}
                disabled
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="type">Course Type</Label>
              <Input 
                id="type" 
                value={getSelectedCourse()?.type || ""}
                disabled
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="status">Course Status</Label>
              <Input 
                id="status" 
                value={getSelectedCourse()?.status || ""}
                disabled
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="topics">Course Topics</Label>
              <Textarea 
                id="topics"
                value={getSelectedCourse()?.topics?.map(topic => topic.title).join('\n') || ""}
                disabled
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="trainers">Course Trainers</Label>
              <Textarea 
                id="trainers"
                value={getSelectedCourse()?.trainers?.map(trainer => trainer).join('\n') || ""}
                disabled
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="batches">Course Batches</Label>
              <Input 
                id="batches" 
                value={batchCounts[getSelectedCourse()?._id || '']?.toString() || "0"}
                disabled
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="last_updated">Course Last Updated</Label>
              <Input 
                id="last_updated" 
                value={getSelectedCourse()?.last_updated || ""}
                disabled
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Course Dialog */}
      <Dialog open={openModal === "edit"} onOpenChange={(open) => !open && setOpenModal(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Course</DialogTitle>
            <DialogDescription>
              Fill out the form below to edit the course.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            <div className="space-y-2">
              <Label htmlFor="title">Course Title</Label>
              <Input 
                id="title" 
                value={editCourse.title}
                onChange={(e) => setEditCourse({...editCourse, title: e.target.value})}
                placeholder="e.g., Prenatal Yoga for Beginners"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit_course_image">Course Image</Label>
              <div className="space-y-4">
                {!editImagePreview ? (
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-gray-400 transition-colors">
                    <input
                      type="file"
                      id="edit_course_image"
                      accept="image/*"
                      onChange={handleEditImageSelect}
                      className="hidden"
                    />
                    <label htmlFor="edit_course_image" className="cursor-pointer">
                      <Upload className="mx-auto h-12 w-12 text-gray-400" />
                      <p className="mt-2 text-sm text-gray-600">
                        Click to upload an image
                      </p>
                      <p className="text-xs text-gray-500">
                        PNG or JPG up to 5MB
                      </p>
                    </label>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="relative">
                      <div className="w-full h-48 bg-gray-100 rounded-lg border flex items-center justify-center">
                        <img
                          key={editImagePreview}
                          src={editImagePreview}
                          alt="Course preview"
                          className="max-w-full max-h-full object-contain"
                          onError={() => toast.error("Failed to load image preview")}
                        />
                      </div>
                      {editSelectedImage && (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          className="absolute top-2 right-2"
                          onClick={cancelEditImageChange}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>

                    <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center hover:border-gray-400 transition-colors">
                      <input
                        type="file"
                        id="edit_course_image_change"
                        accept="image/*"
                        onChange={handleEditImageSelect}
                        className="hidden"
                      />
                      <label htmlFor="edit_course_image_change" className="cursor-pointer">
                        <Upload className="mx-auto h-8 w-8 text-gray-400" />
                        <p className="mt-1 text-sm text-gray-600">
                          Click to change image
                        </p>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Course Description</Label>
              <div className="border rounded-md">
                <MDEditor
                  value={editCourse.description}
                  onChange={(value) => setEditCourse({...editCourse, description: value || ""})}
                  data-color-mode="light"
                  height={300}
                  textareaProps={{
                    placeholder: "Describe what your course covers... Use the toolbar above to format your text with bold, italics, bullet points, etc."
                  }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-category">Category</Label>
              <Select
                onValueChange={(value) => setEditCourse({...editCourse, category: value})}
                value={editCourse.category}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map(category => (
                    <SelectItem key={category._id} value={category._id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="type">Course Type</Label>
                <Select
                  onValueChange={(value) => setEditCourse({...editCourse, type: value})}
                  value={editCourse.type}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select course type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="live">Live Course</SelectItem>
                    <SelectItem value="video">Video Course</SelectItem>
                    <SelectItem value="webinar">Webinar Course</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="status">Course Status</Label>
                <Select 
                  onValueChange={(value) => setEditCourse({...editCourse, status: value})}
                  value={editCourse.status}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="active">Published</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            
            <div className="flex items-center space-x-2 p-4 bg-amber-50 border border-amber-200 rounded-lg">
              <Checkbox
                id="edit-hidden"
                checked={editCourse.hidden}
                onCheckedChange={(checked) => setEditCourse({...editCourse, hidden: !!checked})}
              />
              <div className="grid gap-1.5 leading-none">
                <Label
                  htmlFor="edit-hidden"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                >
                  Hidden Course
                </Label>
                <p className="text-xs text-muted-foreground">
                  Hidden courses are not visible to students on the courses page. Only students enrolled by admin can access them.
                </p>
              </div>
            </div>

            {editCourse.hidden && (
              <div className="space-y-2 p-4 bg-amber-50/60 border border-amber-200 rounded-lg">
                <Label htmlFor="edit-hidden_from">Hide this course from</Label>
                <Select
                  value={editCourse.hidden_from}
                  onValueChange={(value) => setEditCourse({ ...editCourse, hidden_from: value as 'all' | 'students' | 'trainers' })}
                >
                  <SelectTrigger id="edit-hidden_from">
                    <SelectValue placeholder="Choose who it's hidden from" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Everyone (only admins can see it)</SelectItem>
                    <SelectItem value="students">Students (admins &amp; trainers can see it)</SelectItem>
                    <SelectItem value="trainers">Trainers (admins &amp; students can see it)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Choose who this hidden course should be hidden from. Admins can always see it.
                </p>
              </div>
            )}

            <div className="flex items-center space-x-2 p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
              <Checkbox
                id="edit-free_trial"
                checked={editCourse.free_trial}
                onCheckedChange={(checked) => setEditCourse({...editCourse, free_trial: !!checked})}
              />
              <div className="grid gap-1.5 leading-none">
                <Label
                  htmlFor="edit-free_trial"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                >
                  Free trial
                </Label>
                <p className="text-xs text-muted-foreground">
                  Lets users start a one-time 7-day free trial. Access is blocked after 7 days unless they purchase. Purchase reminders are sent on day 4, day 6 and 3 hours before it ends.
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2 p-4 bg-rose-50 border border-rose-200 rounded-lg">
              <Checkbox
                id="edit-partner_yoga_enabled"
                checked={editCourse.partner_yoga_enabled}
                onCheckedChange={(checked) => setEditCourse({...editCourse, partner_yoga_enabled: !!checked})}
              />
              <div className="grid gap-1.5 leading-none">
                <Label
                  htmlFor="edit-partner_yoga_enabled"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                >
                  Sunday Partner Yoga bonus
                </Label>
                <p className="text-xs text-muted-foreground">
                  Every Sunday at their batch time, paid students get the Partner Yoga bonus video — Routine 1 and Routine 2 alternately.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="duration_hours">Duration (Hours)</Label>
              <Input 
                id="duration_hours" 
                type="number"
                min="1"
                max="1000"
                value={editCourse.duration_hours}
                onChange={(e) => setEditCourse({...editCourse, duration_hours: parseInt(e.target.value) || 1})}
                placeholder="Enter duration in hours"
                required
              />
            </div>
            
            <div className="space-y-2">
              <Label>Pricing Packages</Label>
              <div className="space-y-3">
                {(editCourse.price || []).map((pricing, index) => {
                  const durationType = pricing.durationType || 'monthly';
                  const maxDuration = durationType === 'daily' ? 30 : durationType === 'weekly' ? 12 : 12;
                  
                  return (
                    <div key={index} className="flex gap-2 items-end">
                      <div className="flex-1">
                        <Label htmlFor={`edit-duration-type-${index}`}>Duration Type</Label>
                        <Select
                          value={durationType}
                          onValueChange={(value) => {
                            const currentPrice = editCourse.price || [];
                            const newPrice = [...currentPrice];
                            const newMaxDuration = value === 'daily' ? 30 : value === 'weekly' ? 12 : 12;
                            newPrice[index] = { 
                              ...newPrice[index], 
                              durationType: value as 'daily' | 'weekly' | 'monthly',
                              duration: Math.min(newPrice[index].duration || 1, newMaxDuration)
                            };
                            setEditCourse({...editCourse, price: newPrice});
                          }}
                        >
                          <SelectTrigger id={`edit-duration-type-${index}`}>
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="daily">Daily</SelectItem>
                            <SelectItem value="weekly">Weekly</SelectItem>
                            <SelectItem value="monthly">Monthly</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex-1">
                        <Label htmlFor={`edit-duration-${index}`}>Duration Value</Label>
                        <Select
                          value={String(pricing.duration || 1)}
                          onValueChange={(value) => {
                            const currentPrice = editCourse.price || [];
                            const newPrice = [...currentPrice];
                            newPrice[index] = { ...newPrice[index], duration: parseInt(value) };
                            setEditCourse({...editCourse, price: newPrice});
                          }}
                        >
                          <SelectTrigger id={`edit-duration-${index}`}>
                            <SelectValue placeholder="Select duration" />
                          </SelectTrigger>
                          <SelectContent>
                            {Array.from({ length: maxDuration }, (_, i) => i + 1).map((num) => (
                              <SelectItem key={num} value={String(num)}>
                                {num}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex-1">
                        <Label htmlFor={`edit-amount-${index}`}>Price (₹)</Label>
                        <Input
                          id={`edit-amount-${index}`}
                          type="number"
                          min="0"
                          step="0.01"
                          value={pricing.amount}
                          onChange={(e) => {
                            const currentPrice = editCourse.price || [];
                            const newPrice = [...currentPrice];
                            newPrice[index] = { ...newPrice[index], amount: parseFloat(e.target.value) || 0 };
                            setEditCourse({...editCourse, price: newPrice});
                          }}
                          placeholder="Enter price"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const currentPrice = editCourse.price || [];
                          const newPrice = currentPrice.filter((_, i) => i !== index);
                          setEditCourse({...editCourse, price: newPrice});
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  );
                })}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const currentPrice = editCourse.price || [];
                    setEditCourse({
                      ...editCourse,
                      price: [...currentPrice, { duration: 1, durationType: 'monthly', amount: 0 }]
                    });
                  }}
                >
                  Add Pricing Package
                </Button>
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="edit_who_is_suitable_for">Who is it suitable for?</Label>
              <div className="border rounded-md">
                <MDEditor
                  value={editCourse.who_is_suitable_for}
                  onChange={(value) => setEditCourse({...editCourse, who_is_suitable_for: value || ""})}
                  data-color-mode="light"
                  height={200}
                  textareaProps={{
                    placeholder: "Describe who this course is suitable for... Use the toolbar above to format your text with bold, italics, bullet points, etc."
                  }}
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="edit_program_structure">Program Structure</Label>
              <div className="border rounded-md">
                <MDEditor
                  value={editCourse.program_structure}
                  onChange={(value) => setEditCourse({...editCourse, program_structure: value || ""})}
                  data-color-mode="light"
                  height={200}
                  textareaProps={{
                    placeholder: "Describe the program structure... Use the toolbar above to format your text with bold, italics, bullet points, etc."
                  }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit_intro_video_url">Introduction Video</Label>
              <Input
                id="edit_intro_video_url"
                type="url"
                value={editCourse.intro_video_url}
                onChange={(e) => setEditCourse({...editCourse, intro_video_url: e.target.value})}
                placeholder="https://www.youtube.com/watch?v=..."
              />
              <p className="text-xs text-muted-foreground">
                Paste a YouTube link. This video is shown to students on the course page before they purchase.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Course Topics</Label>
              <Textarea 
                id="topics"
                value={editCourse.topics.map(topic => topic.title).join('\n')}
                onChange={(e) => {
                  const topics = e.target.value.split('\n').map(title => ({
                    title,
                    subtopics: [{ title: "", content: "" }]
                  }));
                  setEditCourse({...editCourse, topics});
                }}
                placeholder="Enter each topic on a new line"
              />
            </div>
            
            <div className="space-y-2">
              <Label>Assign Trainers</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-between">
                    {editCourse.trainers.length > 0 ? `${editCourse.trainers.length} trainer(s) selected` : "Select trainers"}
                    <ChevronDown className="h-4 w-4 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[300px] p-0" align="start">
                  <div className="p-2 space-y-2 max-h-[300px] overflow-y-auto">
                    {trainersLoading ? (
                      <div className="text-center text-sm text-gray-500">Loading trainers...</div>
                    ) : trainersError ? (
                      <div className="text-center text-sm text-red-500">Error loading trainers</div>
                    ) : trainers.length > 0 ? (
                      trainers.map(trainer => (
                        <div key={trainer.id} className="flex items-center space-x-2">
                          <Checkbox 
                            id={`edit-trainer-${trainer.id}`}
                            checked={editCourse.trainers.includes(trainer.id)}
                            onCheckedChange={() => handleTrainerToggle(trainer.id, true)}
                          />
                          <Label htmlFor={`edit-trainer-${trainer.id}`} className="flex items-center space-x-2 cursor-pointer">
                            {trainer.first_name} {trainer.last_name}
                          </Label>
                        </div>
                      ))
                    ) : (
                      <div className="text-center text-sm text-gray-500">No trainers found</div>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </div>
          
          <DialogFooter>
            <Button type="submit" onClick={handleUpdateCourse} disabled={loading}>
              {loading ? 'Updating...' : 'Update Course'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default Courses;
