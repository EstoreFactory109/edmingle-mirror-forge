
import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import AdminLayout from '@/components/admin/AdminLayout';
import { CurriculumEditor } from '@/components/admin/curriculum/CurriculumEditor';
import { checkIfTableExists, createBucketIfNotExists } from '@/integrations/supabase/helpers';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

const CurriculumDetail = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const curriculumName = searchParams.get('name') || 'Curriculum';
  const courseId = searchParams.get('courseId');

  useEffect(() => {
    if (!id) {
      toast.error("No curriculum ID provided");
      setError("Missing curriculum ID");
      setIsLoading(false);
      return;
    }

    // Check if curriculum exists first
    const validateCurriculum = async () => {
      try {
        const { data, error } = await supabase
          .from('curriculum')
          .select('id, name')
          .eq('id', id)
          .single();
          
        if (error) {
          console.error("Error fetching curriculum:", error);
          toast.error("Curriculum not found");
          setError("Curriculum not found");
          setIsLoading(false);
          return false;
        }
        
        console.log("Curriculum found:", data);
        return true;
      } catch (e) {
        console.error("Error validating curriculum:", e);
        return false;
      }
    };

    // Check if curriculum_materials table exists
    const setupCurriculumResources = async () => {
      try {
        setIsLoading(true);
        
        // First make sure the curriculum exists
        const curriculumExists = await validateCurriculum();
        if (!curriculumExists) {
          return;
        }
        
        console.log("Setting up curriculum resources for ID:", id);
        
        // Check if the materials table exists
        const materialsTableExists = await checkIfTableExists('curriculum_materials');
        console.log("Materials table exists:", materialsTableExists);
        
        if (!materialsTableExists) {
          console.warn('curriculum_materials table does not exist. This should be created through SQL migrations.');
          toast.warning('Some features may not work properly. Please contact support.');
        }
        
        // Create the course-materials bucket if it doesn't exist
        const bucketCreated = await createBucketIfNotExists('course-materials');
        console.log("Course materials bucket created/exists:", bucketCreated);
        
        setIsLoading(false);
      } catch (error) {
        console.error('Error setting up curriculum resources:', error);
        toast.error('Failed to set up curriculum resources');
        setError("Failed to load curriculum resources");
        setIsLoading(false);
      }
    };

    setupCurriculumResources();
  }, [id]);

  if (error) {
    return (
      <AdminLayout>
        <div className="container mx-auto p-6">
          <div className="flex flex-col items-center justify-center h-64">
            <p className="text-lg text-red-500 mb-4">{error}</p>
            <button 
              onClick={() => navigate(-1)} 
              className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
            >
              Go Back
            </button>
          </div>
        </div>
      </AdminLayout>
    );
  }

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
