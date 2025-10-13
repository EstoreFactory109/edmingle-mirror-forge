
import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { ArrowLeft, BookOpen, Calendar, Users, Video, Clock, DollarSign } from "lucide-react";

// Import custom hooks
import { useCourseDetails } from "@/hooks/useCourseDetails";
import { useBatchesData, Batch } from "@/hooks/useBatchesData";
import { useCurriculumData } from "@/hooks/useCurriculumData";
import { useStorageSetup } from "@/hooks/useStorageSetup";

// Import components
import { CourseDetailHeader } from "@/components/admin/courses/CourseDetailHeader";
import { DetailsTab } from "@/components/admin/courses/tabs/DetailsTab";
import { CurriculumTab } from "@/components/admin/courses/tabs/CurriculumTab";
import { BatchesTab } from "@/components/admin/courses/tabs/BatchesTab";
import { SectionsTab } from "@/components/admin/courses/tabs/SectionsTab";
import { MaterialsTab } from "@/components/admin/courses/tabs/MaterialsTab";

const CourseDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("details");
  
  // Use custom hooks
  const { course, loading: courseLoading, refetchCourse } = useCourseDetails(id);
  const { batches, refetchBatches } = useBatchesData(id, true); // Use API instead of Supabase
  const { curriculum } = useCurriculumData(id, course);
  
  // Setup storage bucket for course assets
  useStorageSetup();

  const handleUpdateSuccess = () => {
    refetchCourse();
    refetchBatches();
  };

  if (courseLoading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="p-4 md:p-6 w-full max-w-6xl mx-auto">
          <div className="text-center py-12">
            <p className="text-lg text-gray-500">Loading course details...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="p-4 md:p-6 w-full max-w-6xl mx-auto">
          <div className="text-center py-12">
            <p className="text-lg text-gray-500">Course not found</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="p-4 md:p-6 w-full max-w-6xl mx-auto">
        {/* Header with back button */}
        <div className="mb-6">
          <Button 
            variant="ghost" 
            onClick={() => navigate('/admin/courses')}
            className="mb-4"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Courses
          </Button>
          
          {/* Course Info Header */}
          <div className="bg-white rounded-lg shadow-sm border p-6">
            <div className="flex items-start justify-between">
              <div className="flex items-start space-x-4">
                {course.image_url ? (
                  <img 
                    src={course.image_url} 
                    alt={course.title}
                    className="w-16 h-16 rounded-lg object-cover"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-lg bg-gray-200 flex items-center justify-center">
                    <BookOpen className="h-8 w-8 text-gray-400" />
                  </div>
                )}
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">{course.title}</h1>
                  <p className="text-gray-600 mt-1">{course.description}</p>
                  
                  {/* Course Details */}
                  <div className="flex flex-wrap gap-4 mt-4">
                    <div className="flex items-center text-sm text-gray-500">
                      {course.types === 'live' ? (
                        <Calendar className="h-4 w-4 mr-1" />
                      ) : (
                        <Video className="h-4 w-4 mr-1" />
                      )}
                      {course.types === 'live' ? 'Live Course' : 'Video Course'}
                    </div>
                    <div className="flex items-center text-sm text-gray-500">
                      <Clock className="h-4 w-4 mr-1" />
                      {course.duration_hours} hours
                    </div>
                    <div className="flex items-center text-sm text-gray-500">
                      <Users className="h-4 w-4 mr-1" />
                      {course.trainers?.length || 0} trainer(s)
                    </div>
                  </div>
                  
                  {/* Trainers */}
                  {course.trainers && course.trainers.length > 0 && (
                    <div className="mt-4">
                      <p className="text-sm font-medium text-gray-700 mb-2">Assigned Trainers:</p>
                      <div className="flex flex-wrap gap-2">
                        {course.trainers.map((trainer, index) => (
                          <span 
                            key={index}
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800"
                          >
                            {trainer.first_name} {trainer.last_name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              
              {/* Right Side - Status Badge and Price */}
              <div className="flex flex-col items-end space-y-4">
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                  course.is_published 
                    ? 'bg-green-100 text-green-800' 
                    : 'bg-yellow-100 text-yellow-800'
                }`}>
                  {course.is_published ? 'Published' : 'Draft'}
                </span>
                
                {/* Price Section */}
                <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl shadow-sm min-w-[200px]">
                  <div className="text-center">
                    <div className="flex items-center justify-center mb-2">
                      <DollarSign className="h-5 w-5 mr-2 text-blue-600" />
                      <span className="text-xs font-medium text-blue-700 uppercase tracking-wide">Course Price</span>
                    </div>
                    <div className="text-3xl font-bold text-blue-900 mb-1">₹{course.price || 0}</div>
                    <div className="text-xs text-blue-600">One-time payment</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>


        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="w-full overflow-x-auto flex flex-nowrap md:grid md:grid-cols-5 mb-6 md:mb-8">
            <TabsTrigger value="details" className="flex-shrink-0">Details</TabsTrigger>
            <TabsTrigger value="curriculum" className="flex-shrink-0">Curriculum</TabsTrigger>
            <TabsTrigger value="sections" className="flex-shrink-0">Sections</TabsTrigger>
            <TabsTrigger value="materials" className="flex-shrink-0">Materials</TabsTrigger>
            <TabsTrigger value="batches" className="flex-shrink-0">Batches</TabsTrigger>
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
            <CurriculumTab 
              curriculum={curriculum} 
              courseId={course._id || course.id} 
              onUpdateSuccess={handleUpdateSuccess} 
            />
          </TabsContent>

          {/* Sections Tab */}
          <TabsContent value="sections" className="space-y-6">
            <SectionsTab 
              courseId={course._id || course.id} 
              curriculum={curriculum} 
              onUpdateSuccess={handleUpdateSuccess} 
            />
          </TabsContent>

          {/* Materials Tab */}
          <TabsContent value="materials" className="space-y-6">
            <MaterialsTab 
              courseId={course._id || course.id} 
              curriculum={curriculum} 
              onUpdateSuccess={handleUpdateSuccess} 
            />
          </TabsContent>

          {/* Batches Tab */}
          <TabsContent value="batches" className="space-y-6">
            <BatchesTab batches={batches} courseTitle={course.title} courseId={course.id} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default CourseDetail;
