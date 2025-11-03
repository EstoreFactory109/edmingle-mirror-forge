
import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { CurriculumEditor } from '@/components/admin/curriculum/CurriculumEditor';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { useAppSelector } from '@/store/hooks';

const CurriculumDetail = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const curriculumName = searchParams.get('name') || 'Curriculum';
  const courseId = searchParams.get('courseId');
  const user = useAppSelector(state => state.user.user);

  useEffect(() => {
    if (!id) {
      toast.error("No curriculum ID provided");
      setError("Missing curriculum ID");
      setIsLoading(false);
      return;
    }

    // Check if curriculum exists first
    const validateCurriculum = async () => {
      if (!user?.accessToken) {
        toast.error("Authentication required");
        setError("Authentication required");
        setIsLoading(false);
        return false;
      }

      try {
        const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.getById}/${id}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${user.accessToken}`
          },
          credentials: 'include'
        });

        const responseData = await response.json();
        
        if (!response.ok) {
          console.error("Error fetching curriculum:", responseData);
          toast.error("Curriculum not found");
          setError("Curriculum not found");
          setIsLoading(false);
          return false;
        }
        
        console.log("Curriculum found:", responseData.data);
        return true;
      } catch (e) {
        console.error("Error validating curriculum:", e);
        toast.error("Error validating curriculum");
        setError("Error validating curriculum");
        setIsLoading(false);
        return false;
      }
    };

    // Setup curriculum resources
    const setupCurriculumResources = async () => {
      try {
        setIsLoading(true);
        
        // First make sure the curriculum exists
        const curriculumExists = await validateCurriculum();
        if (!curriculumExists) {
          return;
        }
        
        console.log("Curriculum resources setup complete for ID:", id);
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
      <div className="container mx-auto p-6">
        <div className="flex flex-col items-center justify-center h-64">
          <p className="text-lg text-red-500 mb-4">{error}</p>
          <button 
            onClick={() => {
              // Try to go back, fallback to courses if no history
              if (courseId) {
                navigate(`/admin/courses/${courseId}`);
              } else if (window.history.length > 1) {
                navigate(-1);
              } else {
                navigate('/admin/courses');
              }
            }} 
            className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex items-center justify-center h-64">
          <p className="text-lg text-gray-500">Loading curriculum data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6">
      <div className="text-center py-12">
        <h2 className="text-2xl font-bold mb-4">Curriculum Management</h2>
        <p className="text-lg text-gray-600 mb-6">
          The curriculum management interface is currently being migrated from Supabase to MongoDB API.
        </p>
        <p className="text-gray-500 mb-8">
          Curriculum "{curriculumName}" has been created successfully. 
          The detailed curriculum editor will be available soon.
        </p>
        <button
          onClick={() => navigate(`/admin/course-detail/${courseId}`)}
          className="px-6 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
        >
          Back to Course Details
        </button>
      </div>
    </div>
  );
};

export default CurriculumDetail;
