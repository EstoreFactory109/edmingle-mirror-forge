import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Users, Calendar, Clock, Search, MapPin, Video } from 'lucide-react';
import { toast } from 'sonner';

interface Batch {
  id: string;
  name: string;
  course_id: string;
  course_name: string;
  start_date: string;
  end_date: string;
  start_time: string;
  end_time: string;
  mode: string;
  status: string;
  total_students: number;
  max_students: number;
  schedule_days: string[];
}

const TrainerBatches = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const courseFilter = searchParams.get('course');
  
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  useEffect(() => {
    if (user) {
      fetchBatches();
    }
  }, [user, courseFilter]);

  const fetchBatches = async () => {
    try {
      setLoading(true);
      
      let query = supabase
        .from('batches')
        .select(`
          *,
          courses (name)
        `)
        .eq('trainer_id', user?.id);

      if (courseFilter) {
        query = query.eq('course_id', courseFilter);
      }

      const { data: batchesData, error } = await query;

      if (error) throw error;

      // Fetch student counts for each batch
      const batchesWithStats = await Promise.all(
        (batchesData || []).map(async (batch) => {
          const { count: studentCount } = await supabase
            .from('enrollments')
            .select('*', { count: 'exact', head: true })
            .eq('batch_id', batch.id);

          return {
            ...batch,
            course_name: batch.courses?.name || '',
            total_students: studentCount || 0,
            max_students: batch.max_students || 30,
            schedule_days: batch.schedule ? JSON.parse(batch.schedule) : []
          };
        })
      );

      setBatches(batchesWithStats);
    } catch (error) {
      console.error('Error fetching batches:', error);
      toast.error('Failed to load batches');
    } finally {
      setLoading(false);
    }
  };

  const filteredBatches = batches.filter(batch => {
    const matchesSearch = 
      batch.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      batch.course_name.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesStatus = filterStatus === 'all' || batch.status === filterStatus;
    
    return matchesSearch && matchesStatus;
  });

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
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-pregnancy101-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading batches...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">My Batches</h1>
        <p className="text-gray-600 mt-2">Manage your assigned teaching batches</p>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-col md:flex-row gap-4">
        <div className="flex-1">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
            <Input
              type="text"
              placeholder="Search batches..."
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
            onClick={() => setFilterStatus('all')}
          >
            All
          </Button>
          <Button
            variant={filterStatus === 'active' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus('active')}
          >
            Active
          </Button>
          <Button
            variant={filterStatus === 'upcoming' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus('upcoming')}
          >
            Upcoming
          </Button>
          <Button
            variant={filterStatus === 'completed' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus('completed')}
          >
            Completed
          </Button>
        </div>
      </div>

      {/* Batches Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredBatches.length > 0 ? (
          filteredBatches.map((batch) => (
            <Card key={batch.id} className="hover:shadow-lg transition-shadow">
              <CardHeader>
                <div className="flex justify-between items-start">
                  <div>
                    <CardTitle className="text-lg">{batch.name}</CardTitle>
                    <p className="text-sm text-gray-500 mt-1">{batch.course_name}</p>
                  </div>
                  <Badge className={getStatusColor(batch.status)}>
                    {batch.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center text-gray-500">
                      <Calendar className="h-4 w-4 mr-1" />
                      Duration
                    </span>
                    <span className="font-medium">
                      {formatDate(batch.start_date)} - {formatDate(batch.end_date)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center text-gray-500">
                      <Clock className="h-4 w-4 mr-1" />
                      Time
                    </span>
                    <span className="font-medium">
                      {formatTime(batch.start_time)} - {formatTime(batch.end_time)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center text-gray-500">
                      <Users className="h-4 w-4 mr-1" />
                      Students
                    </span>
                    <span className="font-medium">
                      {batch.total_students} / {batch.max_students}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center text-gray-500">
                      <MapPin className="h-4 w-4 mr-1" />
                      Mode
                    </span>
                    <Badge variant="outline">{batch.mode}</Badge>
                  </div>

                  {batch.schedule_days.length > 0 && (
                    <div className="text-sm">
                      <span className="text-gray-500">Schedule: </span>
                      <span className="font-medium">
                        {batch.schedule_days.join(', ')}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => navigate(`/trainer/attendance?batch=${batch.id}`)}
                  >
                    Attendance
                  </Button>
                  <Button
                    size="sm"
                    className="flex-1"
                    onClick={() => navigate(`/trainer/schedule?batch=${batch.id}`)}
                  >
                    <Video className="h-4 w-4 mr-1" />
                    Sessions
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <div className="col-span-full text-center py-12">
            <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">
              {searchTerm || filterStatus !== 'all' 
                ? 'No batches found matching your criteria' 
                : 'No batches assigned yet'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default TrainerBatches;
