
import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

// Import custom hooks
import { useCourseDetails } from "@/hooks/useCourseDetails";
import { useBatchesData, Batch } from "@/hooks/useBatchesData";
import { useCurriculumData } from "@/hooks/useCurriculumData";
import { usePricingPlans } from "@/hooks/usePricingPlans";
import { useLearnersData } from "@/hooks/useLearnersData";
import { useStorageSetup } from "@/hooks/useStorageSetup";

// Import components
import { CourseDetailHeader } from "@/components/admin/courses/CourseDetailHeader";
import { DetailsTab } from "@/components/admin/courses/tabs/DetailsTab";
import { CurriculumTab } from "@/components/admin/courses/tabs/CurriculumTab";
import { BatchesTab } from "@/components/admin/courses/tabs/BatchesTab";
import { PricingTab } from "@/components/admin/courses/tabs/PricingTab";
import { LearnersTab } from "@/components/admin/courses/tabs/LearnersTab";
import { DripTab } from "@/components/admin/courses/tabs/DripTab";

const CourseDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("details");
  
  // Use custom hooks
  const { course, loading: courseLoading, refetchCourse } = useCourseDetails(id);
  const { batches, refetchBatches } = useBatchesData(id);
  const { curriculum } = useCurriculumData(id);
  const { pricingPlans, refetchPricingPlans } = usePricingPlans(id);
  const { learners } = useLearnersData(id);
  
  // Setup storage bucket for course assets
  useStorageSetup();

  const handleUpdateSuccess = () => {
    refetchCourse();
    refetchBatches();
    refetchPricingPlans();
  };

  if (courseLoading) {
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
              onUpdateSuccess={handleUpdateSuccess}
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
              onUpdateSuccess={handleUpdateSuccess}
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
