import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { 
  BarChart3, Users, Calendar, TrendingUp, 
  Download, Filter, FileText, PieChart 
} from 'lucide-react';
import { toast } from 'sonner';

interface ReportData {
  totalStudents: number;
  totalBatches: number;
  totalCourses: number;
  totalClasses: number;
  averageAttendance: number;
  completionRate: number;
  studentProgress: {
    batchName: string;
    progress: number;
    students: number;
  }[];
  attendanceTrend: {
    date: string;
    attendance: number;
  }[];
}

const TrainerReports = () => {
  const { user } = useAuth();
  const [reportData, setReportData] = useState<ReportData>({
    totalStudents: 0,
    totalBatches: 0,
    totalCourses: 0,
    totalClasses: 0,
    averageAttendance: 0,
    completionRate: 0,
    studentProgress: [],
    attendanceTrend: []
  });
  const [loading, setLoading] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState('month');
  const [selectedBatch, setSelectedBatch] = useState<string>('all');
  const [batches, setBatches] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    if (user) {
      fetchBatches();
      fetchReportData();
    }
  }, [user, selectedPeriod, selectedBatch]);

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

  const fetchReportData = async () => {
    try {
      setLoading(true);

      // Fetch trainer's batches
      let batchQuery = supabase
        .from('batches')
        .select('*, courses(name)')
        .eq('trainer_id', user?.id);

      if (selectedBatch !== 'all') {
        batchQuery = batchQuery.eq('id', selectedBatch);
      }

      const { data: batchesData, error: batchError } = await batchQuery;
      if (batchError) throw batchError;

      const batchIds = batchesData?.map(b => b.id) || [];
      const uniqueCourses = new Set(batchesData?.map(b => b.course_id) || []);

      // Fetch total students
      const { count: studentCount } = await supabase
        .from('enrollments')
        .select('*', { count: 'exact', head: true })
        .in('batch_id', batchIds);

      // Fetch total classes/meetings
      const { count: classCount } = await supabase
        .from('batch_meetings')
        .select('*', { count: 'exact', head: true })
        .in('batch_id', batchIds);

      // Fetch attendance data for average calculation
      const { data: attendanceData } = await supabase
        .from('attendance')
        .select('*')
        .in('batch_id', batchIds);

      // Calculate average attendance
      let averageAttendance = 0;
      if (attendanceData && classCount) {
        const presentCount = attendanceData.filter(a => a.status === 'present').length;
        averageAttendance = Math.round((presentCount / (studentCount || 1)) * 100);
      }

      // Fetch student progress by batch
      const studentProgress = await Promise.all(
        (batchesData || []).map(async (batch) => {
          const { count: enrolled } = await supabase
            .from('enrollments')
            .select('*', { count: 'exact', head: true })
            .eq('batch_id', batch.id);

          // Calculate progress based on completed vs total classes
          const { count: totalMeetings } = await supabase
            .from('batch_meetings')
            .select('*', { count: 'exact', head: true })
            .eq('batch_id', batch.id);

          const { count: completedMeetings } = await supabase
            .from('batch_meetings')
            .select('*', { count: 'exact', head: true })
            .eq('batch_id', batch.id)
            .lte('meeting_date', new Date().toISOString().split('T')[0]);

          const progress = totalMeetings ? Math.round((completedMeetings || 0) / totalMeetings * 100) : 0;

          return {
            batchName: batch.name,
            progress,
            students: enrolled || 0
          };
        })
      );

      // Fetch attendance trend (last 7 meetings)
      const { data: recentMeetings } = await supabase
        .from('batch_meetings')
        .select('id, meeting_date')
        .in('batch_id', batchIds)
        .lte('meeting_date', new Date().toISOString().split('T')[0])
        .order('meeting_date', { ascending: false })
        .limit(7);

      const attendanceTrend = await Promise.all(
        (recentMeetings || []).reverse().map(async (meeting) => {
          const { count: present } = await supabase
            .from('attendance')
            .select('*', { count: 'exact', head: true })
            .eq('meeting_id', meeting.id)
            .eq('status', 'present');

          return {
            date: meeting.meeting_date,
            attendance: studentCount ? Math.round((present || 0) / studentCount * 100) : 0
          };
        })
      );

      setReportData({
        totalStudents: studentCount || 0,
        totalBatches: batchesData?.length || 0,
        totalCourses: uniqueCourses.size,
        totalClasses: classCount || 0,
        averageAttendance,
        completionRate: 0, // TODO: Calculate based on course completion
        studentProgress,
        attendanceTrend
      });

    } catch (error) {
      console.error('Error fetching report data:', error);
      toast.error('Failed to load report data');
    } finally {
      setLoading(false);
    }
  };

  const exportReport = () => {
    toast.info('Export feature coming soon');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-pregnancy101-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Generating reports...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6 flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Performance Reports</h1>
          <p className="text-gray-600 mt-2">Track your teaching performance and student progress</p>
        </div>
        <Button onClick={exportReport}>
          <Download className="h-4 w-4 mr-2" />
          Export Report
        </Button>
      </div>

      {/* Filters */}
      <div className="mb-6 flex gap-4">
        <select
          value={selectedPeriod}
          onChange={(e) => setSelectedPeriod(e.target.value)}
          className="px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-pregnancy101-primary"
        >
          <option value="week">Last Week</option>
          <option value="month">Last Month</option>
          <option value="quarter">Last Quarter</option>
          <option value="year">Last Year</option>
        </select>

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

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Students</CardTitle>
            <Users className="h-4 w-4 text-pregnancy101-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{reportData.totalStudents}</div>
            <p className="text-xs text-gray-500">Across all batches</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Batches</CardTitle>
            <BarChart3 className="h-4 w-4 text-pregnancy101-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{reportData.totalBatches}</div>
            <p className="text-xs text-gray-500">Currently teaching</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Classes</CardTitle>
            <Calendar className="h-4 w-4 text-pregnancy101-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{reportData.totalClasses}</div>
            <p className="text-xs text-gray-500">Scheduled sessions</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg. Attendance</CardTitle>
            <TrendingUp className="h-4 w-4 text-pregnancy101-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{reportData.averageAttendance}%</div>
            <p className="text-xs text-gray-500">Overall attendance rate</p>
          </CardContent>
        </Card>
      </div>

      {/* Student Progress by Batch */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center">
            <PieChart className="h-5 w-5 mr-2" />
            Student Progress by Batch
          </CardTitle>
        </CardHeader>
        <CardContent>
          {reportData.studentProgress.length > 0 ? (
            <div className="space-y-4">
              {reportData.studentProgress.map((batch, index) => (
                <div key={index}>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-medium">{batch.batchName}</span>
                    <span className="text-sm text-gray-500">{batch.students} students</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-pregnancy101-primary h-2 rounded-full"
                      style={{ width: `${batch.progress}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">{batch.progress}% completed</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500 text-center py-4">No batch data available</p>
          )}
        </CardContent>
      </Card>

      {/* Attendance Trend */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <TrendingUp className="h-5 w-5 mr-2" />
            Attendance Trend
          </CardTitle>
        </CardHeader>
        <CardContent>
          {reportData.attendanceTrend.length > 0 ? (
            <div className="space-y-2">
              {reportData.attendanceTrend.map((data, index) => (
                <div key={index} className="flex items-center justify-between">
                  <span className="text-sm">
                    {new Date(data.date).toLocaleDateString('en-US', { 
                      month: 'short', 
                      day: 'numeric' 
                    })}
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="w-32 bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-pregnancy101-primary h-2 rounded-full"
                        style={{ width: `${data.attendance}%` }}
                      />
                    </div>
                    <span className="text-sm font-medium w-12 text-right">
                      {data.attendance}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500 text-center py-4">No attendance data available</p>
          )}
        </CardContent>
      </Card>

      {/* Additional Reports */}
      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <Button
          variant="outline"
          className="h-auto py-4 flex flex-col items-center gap-2"
          onClick={() => toast.info('Detailed student report coming soon')}
        >
          <FileText className="h-5 w-5" />
          <span>Generate Student Report</span>
        </Button>
        <Button
          variant="outline"
          className="h-auto py-4 flex flex-col items-center gap-2"
          onClick={() => toast.info('Course completion report coming soon')}
        >
          <BarChart3 className="h-5 w-5" />
          <span>Course Completion Report</span>
        </Button>
      </div>
    </div>
  );
};

export default TrainerReports;
