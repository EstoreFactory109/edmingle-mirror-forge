
import React, { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import AdminLayout from '@/components/admin/AdminLayout';
import { CurriculumEditor } from '@/components/admin/curriculum/CurriculumEditor';
import { supabase } from '@/integrations/supabase/client';

const CurriculumDetail = () => {
  const { id } = useParams<{ id: string }>();

  useEffect(() => {
    // Check if curriculum_materials table exists, if not we need to create it
    const checkAndCreateTable = async () => {
      try {
        // Try to query the table to check if it exists
        const { error } = await supabase
          .from('curriculum_materials')
          .select('id')
          .limit(1);

        // If we get a relation does not exist error, we need to create the table
        if (error && error.message.includes('relation "curriculum_materials" does not exist')) {
          console.warn('curriculum_materials table does not exist. This should be created through SQL migrations.');
        }
      } catch (error) {
        console.error('Error checking curriculum_materials table:', error);
      }
    };

    checkAndCreateTable();
  }, []);

  return (
    <AdminLayout>
      <CurriculumEditor />
    </AdminLayout>
  );
};

export default CurriculumDetail;
