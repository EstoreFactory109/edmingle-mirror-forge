import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { BookOpen, Clock, Users, Search, Calendar } from 'lucide-react';
import { toast } from 'sonner';

interface Course {
  id: string;
  name: string;
  description: string;
  category: string;
  duration: string;
  total_batches: number;
  total_students: number;
  created_at: string;
}

const TrainerCourses = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (user) {
      fetchCourses();
    }
  }, [user]);

  const fetchCourses = async () => {
    try {
      setLoading(true);
      
      // Fetch unique courses assigned to trainer through batches
      const { data: batches, error } = await supabase
        .from('batches')
        .select(`
          courses (
            id,
            name,
            description,
            category,
            duration,
            created_at
          )
        `)
        .eq('trainer_id', user?.id);

      if (error) throw error;

      // Extract unique courses
      const uniqueCourses = new Map();
      batches?.forEach(batch => {
        if (batch.courses && !uniqueCourses.has(batch.courses.id)) {
          uniqueCourses.set(batch.courses.id, batch.courses);
        }
      });

      // Convert to array and fetch additional stats
      const coursesArray = Array.from(uniqueCourses.values());
      
      // Fetch batch and student counts for each course
      const coursesWithStats = await Promise.all(
        coursesArray.map(async (course) => {
          // Get batch count
          const { count: batchCount } = await supabase
            .from('batches')
            .select('*', { count: 'exact', head: true })
            .eq('course_id', course.id)
            .eq('trainer_id', user?.id);

          // Get student count
          const { data: courseBatches } = await supabase
            .from('batches')
            .select('id')
            .eq('course_id', course.id)
            .eq('trainer_id', user?.id);

          let studentCount = 0;
          if (courseBatches && courseBatches.length > 0) {
            const batchIds = courseBatches.map(b => b.id);
            const { count } = await supabase
              .from('enrollments')
              .select('*', { count: 'exact', head: true })
              .in('batch_id', batchIds);
            studentCount = count || 0;
          }

          return {
            ...course,
            total_batches: batchCount || 0,
            total_students: studentCount
          };
        })
      );

      setCourses(coursesWithStats);
    } catch (error) {
      console.error('Error fetching courses:', error);
      toast.error('Failed to load courses');
    } finally {
      setLoading(false);
    }
  };

  const filteredCourses = courses.filter(course =>
    course.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    course.description?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    course.category?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-pregnancy101-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading courses...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">My Courses</h1>
        <p className="text-gray-600 mt-2">Manage and view the courses you're teaching</p>
      </div>

      {/* Search Bar */}
      <div className="mb-6">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
          <Input
            type="text"
            placeholder="Search courses..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {/* Courses Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredCourses.length > 0 ? (
          filteredCourses.map((course) => (
            <Card key={course.id} className="hover:shadow-lg transition-shadow cursor-pointer">
              <CardHeader>
                <CardTitle className="flex items-start justify-between">
                  <span className="text-lg">{course.name}</span>
                  <BookOpen className="h-5 w-5 text-pregnancy101-primary" />
                </CardTitle>
                <p className="text-sm text-gray-500">{course.category}</p>
              </CardHeader>
              <CardContent>
                <p className="text-gray-600 mb-4 line-clamp-2">
                  {course.description || 'No description available'}
                </p>
                
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center text-gray-500">
                      <Clock className="h-4 w-4 mr-1" />
                      Duration
                    </span>
                    <span className="font-medium">{course.duration || 'N/A'}</span>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="flex items-center text-gray-500">
                      <Users className="h-4 w-4 mr-1" />
                      Batches
                    </span>
                    <span className="font-medium">{course.total_batches}</span>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="flex items-center text-gray-500">
                      <Users className="h-4 w-4 mr-1" />
                      Students
                    </span>
                    <span className="font-medium">{course.total_students}</span>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="flex items-center text-gray-500">
                      <Calendar className="h-4 w-4 mr-1" />
                      Added
                    </span>
                    <span className="font-medium">{formatDate(course.created_at)}</span>
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full"
                    onClick={() => navigate(`/trainer/batches?course=${course.id}`)}
                  >
                    View Batches
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <div className="col-span-full text-center py-12">
            <BookOpen className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">
              {searchTerm ? 'No courses found matching your search' : 'No courses assigned yet'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default TrainerCourses;
