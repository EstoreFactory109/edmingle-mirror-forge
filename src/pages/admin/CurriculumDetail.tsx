
import React, { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import AdminLayout from '@/components/admin/AdminLayout';
import { CurriculumEditor } from '@/components/admin/curriculum/CurriculumEditor';
import { checkIfTableExists, createBucketIfNotExists } from '@/integrations/supabase/helpers';

const CurriculumDetail = () => {
  const { id } = useParams<{ id: string }>();

  useEffect(() => {
    // Check if curriculum_materials table exists
    const setupCurriculumResources = async () => {
      try {
        // Check if the materials table exists
        const materialsTableExists = await checkIfTableExists('curriculum_materials');
        
        if (!materialsTableExists) {
          console.warn('curriculum_materials table does not exist. This should be created through SQL migrations.');
        }
        
        // Create the course-materials bucket if it doesn't exist
        await createBucketIfNotExists('course-materials');
      } catch (error) {
        console.error('Error setting up curriculum resources:', error);
      }
    };

    setupCurriculumResources();
  }, []);

  return (
    <AdminLayout>
      <CurriculumEditor />
    </AdminLayout>
  );
};

export default CurriculumDetail;
