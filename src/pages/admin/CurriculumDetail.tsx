
import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import AdminLayout from '@/components/admin/AdminLayout';
import { CurriculumEditor } from '@/components/admin/curriculum/CurriculumEditor';
import { checkIfTableExists, createBucketIfNotExists } from '@/integrations/supabase/helpers';
import { toast } from 'sonner';

const CurriculumDetail = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const [isLoading, setIsLoading] = useState(true);
  const curriculumName = searchParams.get('name') || 'Curriculum';
  const courseId = searchParams.get('courseId');

  useEffect(() => {
    if (!id) {
      toast.error("No curriculum ID provided");
      return;
    }

    // Check if curriculum_materials table exists
    const setupCurriculumResources = async () => {
      try {
        setIsLoading(true);
        
        // Check if the materials table exists
        const materialsTableExists = await checkIfTableExists('curriculum_materials');
        
        if (!materialsTableExists) {
          console.warn('curriculum_materials table does not exist. This should be created through SQL migrations.');
          toast.warning('Some features may not work properly. Please contact support.');
        }
        
        // Create the course-materials bucket if it doesn't exist
        await createBucketIfNotExists('course-materials');
        
        setIsLoading(false);
      } catch (error) {
        console.error('Error setting up curriculum resources:', error);
        toast.error('Failed to set up curriculum resources');
        setIsLoading(false);
      }
    };

    setupCurriculumResources();
  }, [id]);

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="container mx-auto p-6">
          <div className="flex items-center justify-center h-64">
            <p className="text-lg text-gray-500">Loading curriculum data...</p>
          </div>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <CurriculumEditor />
    </AdminLayout>
  );
};

export default CurriculumDetail;
