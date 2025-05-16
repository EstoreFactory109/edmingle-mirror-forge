
import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import AdminLayout from "@/components/admin/AdminLayout";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";

// Import components
import { CourseDetailHeader } from "@/components/admin/courses/CourseDetailHeader";
import { DetailsTab } from "@/components/admin/courses/tabs/DetailsTab";
import { CurriculumTab } from "@/components/admin/courses/tabs/CurriculumTab";
import { BatchesTab, Batch } from "@/components/admin/courses/tabs/BatchesTab";
import { PricingTab } from "@/components/admin/courses/tabs/PricingTab";
import { LearnersTab } from "@/components/admin/courses/tabs/LearnersTab";
import { DripTab } from "@/components/admin/courses/tabs/DripTab";

interface Course {
  id: string;
  title: string;
  description: string;
  image_url: string | null;
  is_published: boolean;
  duration_hours: number | null;
  created_at: string;
  updated_at: string;
}

interface Curriculum {
  id: string;
  name: string;
  sections_count: number;
}

interface PricingPlan {
  id: string;
  name: string;
  type: string;
  price: number;
  expiry: string | null;
}

interface Learner {
  id: string;
  name: string;
  contact: string;
  enrolled_on: string;
  attendance: number;
  progress: number;
}

const CourseDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("details");
  const [course, setCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [curriculum, setCurriculum] = useState<Curriculum[]>([]);
  const [pricingPlans, setPricingPlans] = useState<PricingPlan[]>([]);
  const [learners, setLearners] = useState<Learner[]>([]);

  const fetchCourseData = async () => {
    if (!id) return;
    
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('courses')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        toast.error("Error loading course");
        console.error(error);
        return;
      }

      setCourse(data);

      // Fetch batches
      const { data: batchesData, error: batchesError } = await supabase
        .from('batches')
        .select('id, title, start_date, end_date, max_students, zoom_meeting_id, zoom_meeting_password, zoom_join_url, zoom_start_url, zoom_recurring_meeting_id, schedule, courses(id, title)')
        .eq('course_id', id);
        
      if (batchesError) {
        console.error("Error fetching batches:", batchesError);
        toast.error("Error loading batch data");
      } else if (batchesData) {
        // Get enrollment counts for each batch
        const batchesWithEnrollments = await Promise.all(batchesData.map(async (batch) => {
          const { count } = await supabase
            .from('enrollments')
            .select('id', { count: 'exact' })
            .eq('batch_id', batch.id);
            
          // Create a properly structured batch object
          return {
            id: batch.id,
            title: batch.title || "Unnamed Batch",
            courseName: batch.courses?.title || "Unknown Course",
            courseId: batch.courses?.id || "",
            startDate: batch.start_date,
            endDate: batch.end_date,
            schedule: batch.schedule || "No schedule defined",
            enrolledStudents: count || 0,
            maxStudents: batch.max_students,
            hasZoom: Boolean(batch.zoom_recurring_meeting_id || batch.zoom_meeting_id),
            zoomId: batch.zoom_meeting_id,
            zoomPassword: batch.zoom_meeting_password,
            zoomJoinUrl: batch.zoom_join_url,
            zoomStartUrl: batch.zoom_start_url
          };
        }));
        
        setBatches(batchesWithEnrollments);
      }
      
      // Fetch curriculum data
      try {
        const { data: curriculumData, error: curriculumError } = await supabase
          .from('curriculum')
          .select('id, name, sections_count')
          .eq('course_id', id);
          
        if (!curriculumError && curriculumData) {
          const formattedCurriculum = curriculumData.map(item => ({
            id: item.id,
            name: item.name,
            sections_count: item.sections_count || 0
          }));
          
          setCurriculum(formattedCurriculum);
        } else {
          console.error("Error fetching curriculum:", curriculumError);
          setCurriculum([]);
        }
      } catch (error) {
        console.error("Error fetching curriculum:", error);
        setCurriculum([]);
      }
      
      // Fetch pricing plans
      const { data: pricingData, error: pricingError } = await supabase
        .from('pricing_plans')
        .select('*')
        .eq('course_id', id);
        
      if (!pricingError && pricingData) {
        const formattedPricingPlans = pricingData.map(plan => ({
          id: plan.id,
          name: plan.name || "Standard Plan",
          type: plan.is_active ? "Active" : "Inactive",
          price: plan.price || 0,
          expiry: null // We don't have this field in the database, so default to null
        }));
        
        setPricingPlans(formattedPricingPlans);
      }
      
      // Fetch enrolled learners
      try {
        const { data: enrollmentsData, error: enrollmentsError } = await supabase
          .from('enrollments')
          .select(`
            id,
            student_id,
            created_at,
            profiles!inner(first_name, last_name, contact_number)
          `);
          
        if (!enrollmentsError && enrollmentsData && enrollmentsData.length > 0) {
          const formattedLearners = enrollmentsData.map(enrollment => {
            const profile = enrollment.profiles;
            return {
              id: enrollment.id,
              name: `${profile.first_name} ${profile.last_name}`,
              contact: profile.contact_number || "N/A",
              enrolled_on: new Date(enrollment.created_at).toLocaleDateString(),
              attendance: 0, // Default values
              progress: 0 // Default values
            };
          });
          
          setLearners(formattedLearners);
        } else {
          setLearners([]);
        }
      } catch (error) {
        console.error("Error fetching learners:", error);
        setLearners([]);
      }
    } catch (error) {
      console.error("Error fetching course:", error);
      toast.error("Error loading course data");
    } finally {
      setLoading(false);
    }
  };
  
  useEffect(() => {
    fetchCourseData();
  }, [id]);

  // Setup necessary bucket for course assets
  useEffect(() => {
    const setupStorage = async () => {
      try {
        // Check if the bucket exists
        const { data: buckets } = await supabase.storage.listBuckets();
        const bucketExists = buckets?.some(bucket => bucket.name === 'course-assets');
        
        if (!bucketExists) {
          console.log("Creating course-assets bucket");
          // Create the bucket
          await supabase.storage.createBucket('course-assets', {
            public: true
          });
        }
      } catch (error) {
        console.error("Error setting up storage bucket:", error);
      }
    };
    
    setupStorage();
  }, []);

  if (loading) {
    return (
      <AdminLayout>
        <div className="p-4 md:p-6 w-full max-w-6xl mx-auto">
          <div className="text-center py-12">
            <p className="text-lg text-gray-500">Loading course details...</p>
          </div>
        </div>
      </AdminLayout>
    );
  }

  if (!course) {
    return (
      <AdminLayout>
        <div className="p-4 md:p-6 w-full max-w-6xl mx-auto">
          <div className="text-center py-12">
            <p className="text-lg text-gray-500">Course not found</p>
          </div>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="p-4 md:p-6 w-full max-w-6xl mx-auto">
        {/* Header */}
        <CourseDetailHeader courseTitle={course.title} />

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="w-full overflow-x-auto flex flex-nowrap md:grid md:grid-cols-6 mb-6 md:mb-8">
            <TabsTrigger value="details" className="flex-shrink-0">Details</TabsTrigger>
            <TabsTrigger value="curriculum" className="flex-shrink-0">Curriculum</TabsTrigger>
            <TabsTrigger value="batches" className="flex-shrink-0">Batches</TabsTrigger>
            <TabsTrigger value="pricing" className="flex-shrink-0">Pricing</TabsTrigger>
            <TabsTrigger value="learners" className="flex-shrink-0">Learners</TabsTrigger>
            <TabsTrigger value="drip" className="flex-shrink-0">Drip</TabsTrigger>
          </TabsList>

          {/* Details Tab */}
          <TabsContent value="details" className="space-y-6">
            <DetailsTab 
              courseId={course.id} 
              courseData={course} 
              onUpdateSuccess={fetchCourseData}
            />
          </TabsContent>

          {/* Curriculum Tab */}
          <TabsContent value="curriculum" className="space-y-6">
            <CurriculumTab curriculum={curriculum} courseId={course.id} />
          </TabsContent>

          {/* Batches Tab */}
          <TabsContent value="batches" className="space-y-6">
            <BatchesTab batches={batches} courseTitle={course.title} courseId={course.id} />
          </TabsContent>

          {/* Pricing Tab */}
          <TabsContent value="pricing" className="space-y-6">
            <PricingTab 
              courseId={course.id} 
              pricingPlans={pricingPlans} 
              isPublished={course.is_published || false}
              onUpdateSuccess={fetchCourseData}
            />
          </TabsContent>

          {/* Learners Tab */}
          <TabsContent value="learners" className="space-y-6">
            <LearnersTab batches={batches} learners={learners} />
          </TabsContent>

          {/* Drip Tab */}
          <TabsContent value="drip" className="space-y-6">
            <DripTab initialReleaseType="enrollment" />
          </TabsContent>
        </Tabs>
      </div>
    </AdminLayout>
  );
};

export default CourseDetail;
