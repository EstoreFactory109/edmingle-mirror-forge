import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { useAppSelector } from '@/store/hooks';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Users, Calendar, Clock, Search, MapPin, Video, CalendarDays } from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';

interface Batch {
  _id: string;
  title: string;
  course_id: {
    _id: string;
    title: string;
    description: string;
    price: number;
  };
  start_date: string;
  end_date: string;
  max_students: number;
  students: Array<{
    _id: string;
    first_name: string;
    last_name: string;
    email: string;
  }>;
  trainer_id: string;
  zoom_join_url?: string;
  zoom_start_url?: string;
  createdAt: string;
}

const TrainerBatches = () => {
  const { user } = useAuth();
  const reduxUser = useAppSelector(state => state.user.user);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const courseFilter = searchParams.get('course');
  
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [batchCount, setBatchCount] = useState<number>(0);

  useEffect(() => {
    if (user) {
      console.log('Fetching batches from new API, course filter:', courseFilter);
      fetchBatches();
      fetchBatchCount();
    }
  }, [user, courseFilter]);

  const fetchBatches = async (statusFilter?: string) => {
    try {
      setLoading(true);
      
      if (!reduxUser?.accessToken) {
        toast.error('Please log in to access your batches');
        return;
      }
      
      // Use different endpoint based on course filter and status
      let endpoint = API_ENDPOINTS.trainer.batches.getAll;
      
      if (courseFilter) {
        endpoint = `${API_ENDPOINTS.trainer.batches.getByCourse}/${courseFilter}`;
      } else if (statusFilter === 'active') {
        endpoint = API_ENDPOINTS.trainer.batches.getActive;
      } else if (statusFilter === 'upcoming') {
        endpoint = API_ENDPOINTS.trainer.batches.getUpcoming;
      }
      
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${reduxUser.accessToken}`
        },
        credentials: 'include'
      });

      const data = await response.json();
      
      console.log('=== NEW BATCHES API RESPONSE ===');
      console.log('Response status:', response.status);
      console.log('Response data:', data);
      console.log('Course filter:', courseFilter);
      console.log('Status filter:', statusFilter);
      console.log('Endpoint used:', endpoint);
      
      if (response.status===200) {
        const fetchedBatches = data.data || [];
        console.log('=== BATCHES DATA RECEIVED ===');
        console.log('Raw batches data:', fetchedBatches);
        console.log('Number of batches:', fetchedBatches.length);
        if (fetchedBatches.length > 0) {
          console.log('First batch structure:', fetchedBatches[0]);
          console.log('Batch fields:', Object.keys(fetchedBatches[0]));
        }
        
        setBatches(fetchedBatches);
        
        if (fetchedBatches.length === 0) {
          if (courseFilter) {
            toast.info('No batches found for this course');
          } else if (statusFilter) {
            toast.info(`No ${statusFilter} batches found`);
          } else {
            toast.info('No batches assigned yet');
          }
        } else {
          toast.success(`Found ${fetchedBatches.length} batch${fetchedBatches.length > 1 ? 'es' : ''}`);
        }
      } else {
        if (response.status === 401) {
          toast.error('Please log in again to access your batches');
        } else {
          toast.error(data.message || 'Failed to fetch batches');
        }
      }
    } catch (error) {
      console.error('Error fetching batches:', error);
      toast.error('Failed to fetch batches');
    } finally {
      setLoading(false);
    }
  };

  const fetchBatchCount = async () => {
    try {
      if (!reduxUser?.accessToken) {
        return;
      }
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.trainer.batches.getCount}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${reduxUser.accessToken}`
        },
        credentials: 'include'
      });

      const data = await response.json();
      
      if (response.ok && data.success) {
        // Handle both direct number and object with count property
        const count = typeof data.data === 'object' && data.data !== null 
          ? data.data.count || data.data.total || 0 
          : data.data || 0;
        setBatchCount(count);
        console.log('Batch count:', count);
        console.log('Raw count data:', data.data);
      }
    } catch (error) {
      console.error('Error fetching batch count:', error);
    }
  };

  const filteredBatches = Array.isArray(batches) ? batches.filter(batch => {
    try {
      const title = batch?.title || '';
      const courseTitle = batch?.course_id?.title || '';
      
      const matchesSearch = 
        title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        courseTitle.toLowerCase().includes(searchTerm.toLowerCase());
      
      // Determine batch status based on dates
      const now = new Date();
      const startDate = new Date(batch.start_date);
      const endDate = new Date(batch.end_date);
      
      let batchStatus = 'upcoming';
      if (now >= startDate && now <= endDate) {
        batchStatus = 'active';
      } else if (now > endDate) {
        batchStatus = 'completed';
      }
      
      const matchesStatus = filterStatus === 'all' || batchStatus === filterStatus;
      
      return matchesSearch && matchesStatus;
    } catch (error) {
      console.error('Error filtering batch:', batch, error);
      return false;
    }
  }) : [];

  const getBatchStatus = (batch: Batch) => {
    const now = new Date();
    const startDate = new Date(batch.start_date);
    const endDate = new Date(batch.end_date);
    
    if (now >= startDate && now <= endDate) {
      return 'active';
    } else if (now > endDate) {
      return 'completed';
    } else {
      return 'upcoming';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800';
      case 'upcoming':
        return 'bg-blue-100 text-blue-800';
      case 'completed':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  const formatTime = (time: string) => {
    return new Date(`2000-01-01T${time}`).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  if (loading) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">My Batches</h1>
          <p className="text-gray-600 mt-2">Loading your batches...</p>
        </div>
        
        {/* Loading skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-lg border border-gray-200 p-6 animate-pulse">
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <div className="h-6 bg-gray-200 rounded mb-2"></div>
                  <div className="h-4 bg-gray-200 rounded w-2/3"></div>
                </div>
                <div className="h-6 w-16 bg-gray-200 rounded"></div>
              </div>
              <div className="space-y-3">
                <div className="h-4 bg-gray-200 rounded"></div>
                <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                <div className="h-4 bg-gray-200 rounded w-1/2"></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">My Batches</h1>
            <p className="text-gray-600 mt-2">
              Manage your assigned teaching batches
              {batchCount > 0 && (
                <span className="ml-2 text-sm bg-pregnancy101-primary text-white px-3 py-1 rounded-full">
                  {typeof batchCount === 'number' ? batchCount : 0} total batches
                </span>
              )}
            </p>
          </div>
        </div>
        
        {/* Data Summary */}
        {batches.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => setFilterStatus('all')}>
              <CardContent className="p-6">
                <div className="flex items-center">
                  <div className="p-3 bg-pregnancy101-light rounded-lg">
                    <Users className="h-6 w-6 text-pregnancy101-primary" />
                  </div>
                  <div className="ml-4">
                    <p className="text-sm font-medium text-gray-500">Total Batches</p>
                    <p className="text-2xl font-bold text-gray-900">{Array.isArray(batches) ? batches.length : 0}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            
            <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => setFilterStatus('active')}>
              <CardContent className="p-6">
                <div className="flex items-center">
                  <div className="p-3 bg-green-100 rounded-lg">
                    <Calendar className="h-6 w-6 text-green-600" />
                  </div>
                  <div className="ml-4">
                    <p className="text-sm font-medium text-gray-500">Active</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {Array.isArray(batches) ? batches.filter(b => getBatchStatus(b) === 'active').length : 0}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
            
            <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => setFilterStatus('upcoming')}>
              <CardContent className="p-6">
                <div className="flex items-center">
                  <div className="p-3 bg-yellow-100 rounded-lg">
                    <Clock className="h-6 w-6 text-yellow-600" />
                  </div>
                  <div className="ml-4">
                    <p className="text-sm font-medium text-gray-500">Upcoming</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {Array.isArray(batches) ? batches.filter(b => getBatchStatus(b) === 'upcoming').length : 0}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
            
            <Card className="hover:shadow-lg transition-shadow cursor-pointer">
              <CardContent className="p-6">
                <div className="flex items-center">
                  <div className="p-3 bg-blue-100 rounded-lg">
                    <Users className="h-6 w-6 text-blue-600" />
                  </div>
                  <div className="ml-4">
                    <p className="text-sm font-medium text-gray-500">Total Students</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {Array.isArray(batches) ? batches.reduce((sum, b) => sum + (b.students?.length || 0), 0) : 0}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* Filters */}
      <Card className="mb-6">
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
                <Input
                  type="text"
                  placeholder="Search batches by title or course..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
            
            <div className="flex gap-2">
              <Button
                variant={filterStatus === 'all' ? 'default' : 'outline'}
                size="sm"
                className={filterStatus === 'all' ? 'bg-pregnancy101-primary hover:bg-pregnancy101-dark' : ''}
                onClick={() => {
                  setFilterStatus('all');
                  fetchBatches();
                }}
              >
                All
              </Button>
              <Button
                variant={filterStatus === 'active' ? 'default' : 'outline'}
                size="sm"
                className={filterStatus === 'active' ? 'bg-green-600 hover:bg-green-700' : ''}
                onClick={() => {
                  setFilterStatus('active');
                  fetchBatches('active');
                }}
              >
                Active
              </Button>
              <Button
                variant={filterStatus === 'upcoming' ? 'default' : 'outline'}
                size="sm"
                className={filterStatus === 'upcoming' ? 'bg-yellow-600 hover:bg-yellow-700' : ''}
                onClick={() => {
                  setFilterStatus('upcoming');
                  fetchBatches('upcoming');
                }}
              >
                Upcoming
              </Button>
              <Button
                variant={filterStatus === 'completed' ? 'default' : 'outline'}
                size="sm"
                className={filterStatus === 'completed' ? 'bg-gray-600 hover:bg-gray-700' : ''}
                onClick={() => {
                  setFilterStatus('completed');
                  fetchBatches(); // Completed batches will be filtered client-side
                }}
              >
                Completed
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

     

      {/* Batches Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredBatches.length > 0 ? (
          filteredBatches.map((batch) => {
            console.log('Rendering batch:', batch.title, batch);
            return (
            <Card key={batch._id} className="hover:shadow-xl transition-all duration-300 border border-gray-200 hover:border-pregnancy101-primary/20 hover:-translate-y-1">
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <CardTitle className="text-lg font-bold text-gray-900 mb-1">{batch.title}</CardTitle>
                    <p className="text-sm text-gray-600">{batch.course_id.title}</p>
                  </div>
                  <Badge className={`${getStatusColor(getBatchStatus(batch))} font-medium`}>
                    {getBatchStatus(batch)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center text-gray-500">
                      <Calendar className="h-4 w-4 mr-2" />
                      Duration
                    </span>
                    <span className="font-semibold text-gray-900">
                      {formatDate(batch.start_date)} - {formatDate(batch.end_date)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center text-gray-500">
                      <Users className="h-4 w-4 mr-2" />
                      Students
                    </span>
                    <span className="font-semibold text-gray-900">
                      {batch.students.length} / {batch.max_students}
                    </span>
                  </div>

                  {batch.zoom_join_url && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center text-gray-500">
                        <Video className="h-4 w-4 mr-2" />
                        Meeting
                      </span>
                      <Badge variant="outline" className="border-green-200 text-green-700 bg-green-50">
                        Zoom Enabled
                      </Badge>
                    </div>
                  )}
                </div>

                <div className="mt-6 pt-4 border-t border-gray-100">
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 border-pregnancy101-primary text-pregnancy101-primary hover:bg-pregnancy101-light"
                      onClick={() => navigate(`/trainer/attendance?batch=${batch._id}`)}
                    >
                      Attendance
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 border-pregnancy101-primary text-pregnancy101-primary hover:bg-pregnancy101-light"
                      onClick={() => navigate(`/trainer/schedule?batch=${batch._id}`)}
                    >
                      <CalendarDays className="h-4 w-4 mr-1" />
                      Schedule
                    </Button>
                  </div>
                  
                  {(batch.zoom_start_url || batch.zoom_join_url) && (
                    <Button
                      size="sm"
                      className="w-full mt-2 bg-pregnancy101-primary hover:bg-pregnancy101-dark text-white"
                      onClick={() => window.open(batch.zoom_start_url || batch.zoom_join_url, '_blank')}
                    >
                      <Video className="h-4 w-4 mr-1" />
                      Start Meeting
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
            );
          })
        ) : (
          <div className="col-span-full">
            <Card className="border-dashed border-2 border-gray-300">
              <CardContent className="text-center py-12">
                <Users className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
                  {searchTerm || filterStatus !== 'all' 
                    ? 'No batches found' 
                    : 'No batches assigned'}
                </h3>
                <p className="text-gray-500 mb-4">
                  {searchTerm 
                    ? `No batches match your search "${searchTerm}"`
                    : 'You haven\'t been assigned to any batches yet. Contact your administrator.'
                  }
                </p>
                {searchTerm && (
                  <Button
                    variant="outline"
                    onClick={() => setSearchTerm('')}
                    className="mt-2"
                  >
                    Clear Search
                  </Button>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
};

export default TrainerBatches;
