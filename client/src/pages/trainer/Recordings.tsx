import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Video, Calendar, Clock, Search, Download, Eye, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

interface Recording {
  id: string;
  batch_id: string;
  batch_name: string;
  course_name: string;
  title: string;
  description?: string;
  recording_url: string;
  duration: number;
  recorded_date: string;
  views: number;
  size?: string;
}

const TrainerRecordings = () => {
  const { user } = useAuth();
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBatch, setSelectedBatch] = useState<string>('all');
  const [batches, setBatches] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    if (user) {
      fetchBatches();
      fetchRecordings();
    }
  }, [user, selectedBatch]);

  const fetchBatches = async () => {
    try {
      const { data, error } = await supabase
        .from('batches')
        .select('id, name')
        .eq('trainer_id', user?.id);

      if (error) throw error;
      setBatches(data || []);
    } catch (error) {
      console.error('Error fetching batches:', error);
    }
  };

  const fetchRecordings = async () => {
    try {
      setLoading(true);
      
      let query = supabase
        .from('recordings')
        .select(`
          *,
          batches (
            name,
            trainer_id,
            courses (name)
          )
        `);

      if (selectedBatch !== 'all') {
        query = query.eq('batch_id', selectedBatch);
      }

      const { data: recordingsData, error } = await query;

      if (error) {
        console.error('Recordings table not found:', error);
        // Return empty array if table doesn't exist
        setRecordings([]);
        return;
      }

      // Filter for trainer's recordings
      const trainerRecordings = (recordingsData || [])
        .filter(recording => recording.batches?.trainer_id === user?.id)
        .map(recording => ({
          id: recording.id,
          batch_id: recording.batch_id,
          batch_name: recording.batches?.name || '',
          course_name: recording.batches?.courses?.name || '',
          title: recording.title || 'Untitled Recording',
          description: recording.description,
          recording_url: recording.recording_url,
          duration: recording.duration || 0,
          recorded_date: recording.created_at,
          views: recording.views || 0,
          size: recording.size
        }));

      setRecordings(trainerRecordings);
    } catch (error) {
      console.error('Error fetching recordings:', error);
      toast.error('Failed to load recordings');
    } finally {
      setLoading(false);
    }
  };

  const filteredRecordings = recordings.filter(recording =>
    recording.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    recording.description?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    recording.course_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    recording.batch_name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}h ${mins}m`;
    }
    return `${mins}m`;
  };

  const handleDelete = async (recordingId: string) => {
    if (!confirm('Are you sure you want to delete this recording?')) return;

    try {
      const { error } = await supabase
        .from('recordings')
        .delete()
        .eq('id', recordingId);

      if (error) throw error;
      
      toast.success('Recording deleted successfully');
      fetchRecordings();
    } catch (error) {
      console.error('Error deleting recording:', error);
      toast.error('Failed to delete recording');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-pregnancy101-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading recordings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Class Recordings</h1>
        <p className="text-gray-600 mt-2">Manage and view your class recordings</p>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-col md:flex-row gap-4">
        <div className="flex-1">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
            <Input
              type="text"
              placeholder="Search recordings..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>
        
        <select
          value={selectedBatch}
          onChange={(e) => setSelectedBatch(e.target.value)}
          className="px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-pregnancy101-primary"
        >
          <option value="all">All Batches</option>
          {batches.map(batch => (
            <option key={batch.id} value={batch.id}>
              {batch.name}
            </option>
          ))}
        </select>
      </div>

      {/* Recordings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredRecordings.length > 0 ? (
          filteredRecordings.map((recording) => (
            <Card key={recording.id} className="hover:shadow-lg transition-shadow">
              <CardHeader>
                <div className="flex justify-between items-start">
                  <Video className="h-8 w-8 text-pregnancy101-primary" />
                  <Badge variant="secondary">
                    <Eye className="h-3 w-3 mr-1" />
                    {recording.views} views
                  </Badge>
                </div>
                <CardTitle className="text-lg mt-2">{recording.title}</CardTitle>
                <p className="text-sm text-gray-500">{recording.course_name}</p>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-600 mb-4">
                  {recording.description || 'No description available'}
                </p>
                
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center text-gray-500">
                      <Calendar className="h-4 w-4 mr-1" />
                      Recorded
                    </span>
                    <span className="font-medium">{formatDate(recording.recorded_date)}</span>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="flex items-center text-gray-500">
                      <Clock className="h-4 w-4 mr-1" />
                      Duration
                    </span>
                    <span className="font-medium">{formatDuration(recording.duration)}</span>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500">Batch</span>
                    <span className="font-medium text-sm">{recording.batch_name}</span>
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => window.open(recording.recording_url, '_blank')}
                  >
                    <Eye className="h-4 w-4 mr-1" />
                    View
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => {
                      // TODO: Implement download functionality
                      toast.info('Download feature coming soon');
                    }}
                  >
                    <Download className="h-4 w-4 mr-1" />
                    Download
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => handleDelete(recording.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <div className="col-span-full text-center py-12">
            <Video className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">
              {searchTerm || selectedBatch !== 'all'
                ? 'No recordings found matching your criteria' 
                : 'No recordings available yet'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default TrainerRecordings;
