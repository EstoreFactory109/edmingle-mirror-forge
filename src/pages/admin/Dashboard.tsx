
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, BookOpen, Calendar, DollarSign } from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import { supabase } from '@/integrations/supabase/client';

const Dashboard = () => {
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalCourses: 0,
    totalBatches: 0,
    totalEnrollments: 0
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardStats = async () => {
      try {
        setLoading(true);
        
        // Fetch users count
        const { count: usersCount, error: usersError } = await supabase
          .from('profiles')
          .select('*', { count: 'exact', head: true });
          
        // Fetch courses count
        const { count: coursesCount, error: coursesError } = await supabase
          .from('courses')
          .select('*', { count: 'exact', head: true });
          
        // Fetch batches count
        const { count: batchesCount, error: batchesError } = await supabase
          .from('batches')
          .select('*', { count: 'exact', head: true });
          
        // Fetch enrollments count
        const { count: enrollmentsCount, error: enrollmentsError } = await supabase
          .from('enrollments')
          .select('*', { count: 'exact', head: true });

        if (usersError || coursesError || batchesError || enrollmentsError) {
          console.error('Error fetching dashboard stats:', 
            usersError || coursesError || batchesError || enrollmentsError);
          return;
        }

        setStats({
          totalUsers: usersCount || 0,
          totalCourses: coursesCount || 0,
          totalBatches: batchesCount || 0,
          totalEnrollments: enrollmentsCount || 0
        });
      } catch (error) {
        console.error('Error fetching dashboard stats:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardStats();
  }, []);

  const statCards = [
    {
      title: 'Total Users',
      value: stats.totalUsers,
      icon: <Users className="h-8 w-8 text-blue-500" />,
      color: 'bg-blue-50'
    },
    {
      title: 'Total Courses',
      value: stats.totalCourses,
      icon: <BookOpen className="h-8 w-8 text-green-500" />,
      color: 'bg-green-50'
    },
    {
      title: 'Active Batches',
      value: stats.totalBatches,
      icon: <Calendar className="h-8 w-8 text-yellow-500" />,
      color: 'bg-yellow-50'
    },
    {
      title: 'Total Enrollments',
      value: stats.totalEnrollments,
      icon: <DollarSign className="h-8 w-8 text-purple-500" />,
      color: 'bg-purple-50'
    }
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Admin Dashboard</h1>
        
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {statCards.map((card, index) => (
            <Card key={index}>
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium text-gray-500">
                  {card.title}
                </CardTitle>
                <div className={`p-2 rounded-lg ${card.color}`}>
                  {card.icon}
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {loading ? '...' : card.value}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Recent activities and other dashboard widgets can be added here */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Recent Enrollments</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <p className="text-gray-500">Loading...</p>
              ) : stats.totalEnrollments === 0 ? (
                <p className="text-gray-500">No enrollments yet</p>
              ) : (
                <p className="text-gray-500">Enrollment data will be displayed here</p>
              )}
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader>
              <CardTitle>Popular Courses</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <p className="text-gray-500">Loading...</p>
              ) : stats.totalCourses === 0 ? (
                <p className="text-gray-500">No courses yet</p>
              ) : (
                <p className="text-gray-500">Course popularity data will be displayed here</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
};

export default Dashboard;
