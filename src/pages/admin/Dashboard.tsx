import { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { 
  Calendar, 
  Clock, 
  Eye, 
  Star, 
  Users, 
  AlertCircle,
  CheckCircle2,
  XCircle,
  BadgePercent
} from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  ResponsiveContainer,
  Tooltip
} from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent
} from '@/components/ui/chart';

// Sample chart data
const enrollmentData = [
  { name: '7 Apr', value: 0 },
  { name: '9 Apr', value: 0 },
  { name: '11 Apr', value: 0 },
  { name: '13 Apr', value: 0 },
  { name: '15 Apr', value: 0 },
  { name: '17 Apr', value: 0 },
  { name: '19 Apr', value: 0 },
  { name: '21 Apr', value: 0 },
  { name: '23 Apr', value: 0 },
  { name: '25 Apr', value: 0 },
  { name: '27 Apr', value: 0 },
  { name: '29 Apr', value: 0 },
  { name: '1 May', value: 0 },
  { name: '3 May', value: 0 },
  { name: '5 May', value: 0 },
  { name: '7 May', value: 0 },
];

const usersData = [
  { name: '27 Apr', value: 0 },
  { name: '29 Apr', value: 0 },
  { name: '1 May', value: 0 },
  { name: '3 May', value: 0 },
  { name: '5 May', value: 0 },
];

const Dashboard = () => {
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalCourses: 0,
    totalBatches: 0,
    totalEnrollments: 0,
    activeUsers: 0
  });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'enrollments' | 'sales'>('enrollments');
  const [currentDate, setCurrentDate] = useState('07-05-2025');
  
  const { user } = useAuth();
  const firstName = user?.user_metadata?.first_name || 'User';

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
          totalEnrollments: enrollmentsCount || 0,
          activeUsers: 0
        });
      } catch (error) {
        console.error('Error fetching dashboard stats:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardStats();
  }, []);

  const performanceMetrics = [
    {
      title: 'Average time spent',
      value: '00m 00s',
      percentage: '0%',
      icon: <Clock className="h-5 w-5 text-gray-500" />,
      comparison: 'compared to last week'
    },
    {
      title: 'Total views',
      value: '0',
      percentage: '0%',
      icon: <Eye className="h-5 w-5 text-gray-500" />,
      comparison: 'compared to last week'
    },
    {
      title: 'Average rating',
      value: '0',
      percentage: '0%',
      icon: <Star className="h-5 w-5 text-gray-500" />,
      comparison: 'compared to last week'
    },
    {
      title: 'Average attendance',
      value: '0%',
      percentage: '0%',
      icon: <BadgePercent className="h-5 w-5 text-gray-500" />,
      comparison: 'compared to last week'
    }
  ];

  const sessionStats = [
    {
      title: 'Sessions scheduled',
      value: '0',
      icon: <Clock className="h-6 w-6 text-blue-500" />,
      bgColor: 'bg-blue-50'
    },
    {
      title: 'Sessions Cancelled',
      value: '0',
      icon: <XCircle className="h-6 w-6 text-red-500" />,
      bgColor: 'bg-red-50'
    },
    {
      title: 'Total sign-ins',
      value: '0 (0% in-time)',
      icon: <CheckCircle2 className="h-6 w-6 text-green-500" />,
      bgColor: 'bg-green-50'
    },
    {
      title: 'Not signed-in',
      value: '0',
      icon: <AlertCircle className="h-6 w-6 text-orange-500" />,
      bgColor: 'bg-orange-50'
    },
    {
      title: 'Average attendance',
      value: '0',
      icon: <BadgePercent className="h-6 w-6 text-purple-500" />,
      bgColor: 'bg-purple-50'
    }
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Welcome section */}
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="bg-yellow-100 p-2 rounded-full">
              <span className="text-yellow-500 text-xl">👋</span>
            </div>
            <div>
              <h1 className="text-2xl font-bold">Welcome {firstName}!</h1>
              <p className="text-gray-500">Let's begin your journey to training excellence.</p>
            </div>
          </div>
          <Button>
            <Calendar className="mr-2 h-4 w-4" /> Schedule session
          </Button>
        </div>
        
        {/* Weekly Performance */}
        <div className="space-y-4">
          <h2 className="text-lg font-medium">Weekly Performance (Last 7 Days)</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {performanceMetrics.map((metric, index) => (
              <Card key={index} className="overflow-hidden">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm text-gray-500 flex items-center">
                      {metric.title} 
                      <AlertCircle className="ml-1 h-3 w-3 text-gray-400" />
                    </h3>
                  </div>
                  <div className="mt-2">
                    <div className="flex items-center">
                      <span className="text-xl font-semibold">{metric.value}</span>
                      <span className="ml-2 text-sm text-gray-500">{metric.percentage}</span>
                    </div>
                    <p className="text-xs text-gray-500">{metric.comparison}</p>
                  </div>
                  <div className="mt-4">
                    <div className="h-1 w-full bg-gray-100 rounded-full overflow-hidden">
                      <div className="bg-green-500 h-full" style={{ width: '0%' }}></div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        {/* Activity Charts */}
        <div className="grid gap-6 md:grid-cols-3">
          {/* Daily active users */}
          <Card className="md:col-span-1">
            <CardContent className="p-4">
              <h3 className="text-base font-medium">Daily active users</h3>
              <div className="mt-2">
                <div className="flex items-baseline">
                  <span className="text-3xl font-bold">0</span>
                  <span className="ml-2 text-sm text-gray-500">Avg of last 10 days</span>
                </div>
              </div>
              <div className="h-40 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={usersData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} />
                    <YAxis hide={true} />
                    <Line 
                      type="monotone" 
                      dataKey="value" 
                      stroke="#8884d8" 
                      dot={false}
                      activeDot={{ r: 6 }} 
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Enrollments Chart */}
          <Card className="md:col-span-2">
            <CardContent className="p-4">
              <div className="flex justify-between">
                <h3 className="text-base font-medium">Enrollments</h3>
                <div className="flex gap-2">
                  <Button 
                    size="sm" 
                    variant={activeTab === 'enrollments' ? 'default' : 'outline'}
                    onClick={() => setActiveTab('enrollments')}
                  >
                    Enrollments
                  </Button>
                  <Button 
                    size="sm" 
                    variant={activeTab === 'sales' ? 'default' : 'outline'}
                    onClick={() => setActiveTab('sales')}
                  >
                    Sales
                  </Button>
                </div>
              </div>
              <div className="mt-2">
                <div className="flex items-baseline">
                  <span className="text-3xl font-bold">0</span>
                  <span className="ml-2 text-sm text-gray-500">Last 30 days</span>
                </div>
              </div>
              <div className="h-64 mt-4">
                <ChartContainer
                  config={{
                    enrollments: {
                      color: "#8884d8",
                    },
                  }}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={enrollmentData} margin={{ left: -10 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis 
                        dataKey="name" 
                        axisLine={false} 
                        tickLine={false}
                        tick={{ fontSize: 10 }}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 10 }}
                      />
                      {/* Updated tooltip implementation */}
                      <Tooltip content={(props) => {
                        if (props.active && props.payload && props.payload.length) {
                          return (
                            <div className="bg-white p-2 border border-gray-200 rounded shadow text-xs">
                              <p className="font-medium">{props.label}</p>
                              <p className="text-blue-600">{`Value: ${props.payload[0].value}`}</p>
                            </div>
                          );
                        }
                        return null;
                      }} />
                      <Line 
                        type="monotone" 
                        dataKey="value"
                        name="enrollments" 
                        stroke="var(--color-enrollments, #8884d8)" 
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 6 }} 
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </ChartContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Today's Sessions */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium">Today's Sessions <span className="text-sm bg-gray-100 px-2 py-1 rounded-full">0</span></h2>
            
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon">
                <span className="sr-only">Previous day</span>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div className="flex items-center border rounded px-3 py-1">
                <span className="text-sm">{currentDate}</span>
                <CalendarIcon className="ml-2 h-4 w-4" />
              </div>
              <Button variant="outline" size="icon">
                <span className="sr-only">Next day</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="icon">
                <span className="sr-only">Refresh</span>
                <RefreshCcw className="h-4 w-4" />
              </Button>
              <Button variant="outline" className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4" />
                <span>View Calendar</span>
              </Button>
              <Button variant="outline" className="flex items-center gap-2">
                <CalendarCheck className="h-4 w-4" />
                <span>Mark as holiday</span>
              </Button>
            </div>
          </div>

          {/* Session Statistics */}
          <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {sessionStats.map((stat, index) => (
              <Card key={index}>
                <CardContent className="p-4 flex flex-col items-center">
                  <div className={`${stat.bgColor} p-2 rounded-full mb-2`}>
                    {stat.icon}
                  </div>
                  <h3 className="text-sm text-center text-gray-500">{stat.title}</h3>
                  <span className="text-lg font-semibold">{stat.value}</span>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Sessions Table */}
          <Card>
            <CardContent className="p-0">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-3 px-4 text-sm">#</th>
                    <th className="text-left py-3 px-4 text-sm">Sessions</th>
                    <th className="text-left py-3 px-4 text-sm">
                      Attendance 
                      <AlertCircle className="inline-block ml-1 h-3 w-3" />
                    </th>
                    <th className="text-left py-3 px-4 text-sm">Status</th>
                    <th className="text-left py-3 px-4 text-sm">Topics</th>
                    <th className="text-left py-3 px-4 text-sm">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-gray-400">
                      <div className="flex flex-col items-center">
                        <MailIcon className="h-16 w-16 text-gray-200 mb-2" />
                        <p>No data</p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>

        {/* Footer with Edmingle Logo */}
        <div className="flex justify-end items-center mt-8 text-xs text-gray-400">
          <span>Powered by</span>
          <span className="ml-1 font-semibold text-blue-600">edmingle</span>
        </div>
      </div>
    </AdminLayout>
  );
};

// Missing icons from the image
const ChevronLeft = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 18l-6-6 6-6" />
  </svg>
);

const ChevronRight = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 18l6-6-6-6" />
  </svg>
);

const CalendarIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
    <line x1="16" y1="2" x2="16" y2="6"></line>
    <line x1="8" y1="2" x2="8" y2="6"></line>
    <line x1="3" y1="10" x2="21" y2="10"></line>
  </svg>
);

const CalendarDays = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
    <line x1="16" x2="16" y1="2" y2="6" />
    <line x1="8" x2="8" y1="2" y2="6" />
    <line x1="3" x2="21" y1="10" y2="10" />
    <path d="M8 14h.01" />
    <path d="M12 14h.01" />
    <path d="M16 14h.01" />
    <path d="M8 18h.01" />
    <path d="M12 18h.01" />
    <path d="M16 18h.01" />
  </svg>
);

const CalendarCheck = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
    <line x1="16" x2="16" y1="2" y2="6" />
    <line x1="8" x2="8" y1="2" y2="6" />
    <line x1="3" x2="21" y1="10" y2="10" />
    <path d="m9 16 2 2 4-4" />
  </svg>
);

const RefreshCcw = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 2v6h6" />
    <path d="M21 12A9 9 0 0 0 6 5.3L3 8" />
    <path d="M21 22v-6h-6" />
    <path d="M3 12a9 9 0 0 0 15 6.7l3-2.7" />
  </svg>
);

const MailIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="20" height="16" x="2" y="4" rx="2" />
    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
  </svg>
);

export default Dashboard;
