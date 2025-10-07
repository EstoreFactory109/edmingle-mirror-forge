import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Users, Calendar, Check, X, Clock, Download, Search } from 'lucide-react';
import { toast } from 'sonner';

interface Student {
  id: string;
  user_id: string;
  first_name: string;
  last_name: string;
  email: string;
}

interface AttendanceRecord {
  id: string;
  student_id: string;
  batch_id: string;
  meeting_id: string;
  status: 'present' | 'absent' | 'late';
  marked_at: string;
}

interface Meeting {
  id: string;
  batch_id: string;
  meeting_date: string;
  meeting_time: string;
  topic?: string;
}

const TrainerAttendance = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const batchFilter = searchParams.get('batch');
  
  const [batches, setBatches] = useState<{ id: string; name: string; course_name: string }[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<string>(batchFilter || '');
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [selectedMeeting, setSelectedMeeting] = useState<string>('');
  const [students, setStudents] = useState<Student[]>([]);
  const [attendance, setAttendance] = useState<{ [key: string]: AttendanceRecord }>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      fetchBatches();
    }
  }, [user]);

  useEffect(() => {
    if (selectedBatch) {
      fetchMeetings();
      fetchStudents();
    }
  }, [selectedBatch]);

  useEffect(() => {
    if (selectedMeeting && selectedBatch) {
      fetchAttendance();
    }
  }, [selectedMeeting]);

  const fetchBatches = async () => {
    try {
      const { data, error } = await supabase
        .from('batches')
        .select('id, name, courses(name)')
        .eq('trainer_id', user?.id);

      if (error) throw error;

      const formattedBatches = (data || []).map(batch => ({
        id: batch.id,
        name: batch.name,
        course_name: batch.courses?.name || ''
      }));

      setBatches(formattedBatches);
      
      // Set initial batch if provided in URL
      if (batchFilter && formattedBatches.some(b => b.id === batchFilter)) {
        setSelectedBatch(batchFilter);
      }
    } catch (error) {
      console.error('Error fetching batches:', error);
      toast.error('Failed to load batches');
    }
  };

  const fetchMeetings = async () => {
    try {
      const { data, error } = await supabase
        .from('batch_meetings')
        .select('*')
        .eq('batch_id', selectedBatch)
        .order('meeting_date', { ascending: false })
        .order('meeting_time', { ascending: false });

      if (error) throw error;
      setMeetings(data || []);
      
      // Auto-select today's meeting if exists
      const today = new Date().toISOString().split('T')[0];
      const todaysMeeting = data?.find(m => m.meeting_date === today);
      if (todaysMeeting) {
        setSelectedMeeting(todaysMeeting.id);
      }
    } catch (error) {
      console.error('Error fetching meetings:', error);
      toast.error('Failed to load meetings');
    }
  };

  const fetchStudents = async () => {
    try {
      setLoading(true);
      
      const { data: enrollments, error } = await supabase
        .from('enrollments')
        .select(`
          user_id,
          users (
            id,
            first_name,
            last_name,
            email
          )
        `)
        .eq('batch_id', selectedBatch);

      if (error) throw error;

      const studentsData = enrollments?.map(enrollment => ({
        id: enrollment.user_id,
        user_id: enrollment.user_id,
        first_name: enrollment.users?.first_name || '',
        last_name: enrollment.users?.last_name || '',
        email: enrollment.users?.email || ''
      })) || [];

      setStudents(studentsData);
    } catch (error) {
      console.error('Error fetching students:', error);
      toast.error('Failed to load students');
    } finally {
      setLoading(false);
    }
  };

  const fetchAttendance = async () => {
    try {
      const { data, error } = await supabase
        .from('attendance')
        .select('*')
        .eq('batch_id', selectedBatch)
        .eq('meeting_id', selectedMeeting);

      if (error) throw error;

      const attendanceMap: { [key: string]: AttendanceRecord } = {};
      (data || []).forEach(record => {
        attendanceMap[record.student_id] = record;
      });

      setAttendance(attendanceMap);
    } catch (error) {
      console.error('Error fetching attendance:', error);
      toast.error('Failed to load attendance');
    }
  };

  const markAttendance = async (studentId: string, status: 'present' | 'absent' | 'late') => {
    try {
      setSaving(true);
      
      const existingRecord = attendance[studentId];
      
      if (existingRecord) {
        // Update existing record
        const { error } = await supabase
          .from('attendance')
          .update({
            status,
            marked_at: new Date().toISOString()
          })
          .eq('id', existingRecord.id);

        if (error) throw error;
      } else {
        // Create new record
        const { error } = await supabase
          .from('attendance')
          .insert({
            student_id: studentId,
            batch_id: selectedBatch,
            meeting_id: selectedMeeting,
            status,
            marked_at: new Date().toISOString()
          });

        if (error) throw error;
      }

      // Refresh attendance
      await fetchAttendance();
      toast.success('Attendance marked successfully');
    } catch (error) {
      console.error('Error marking attendance:', error);
      toast.error('Failed to mark attendance');
    } finally {
      setSaving(false);
    }
  };

  const getAttendanceStats = () => {
    const total = students.length;
    const present = Object.values(attendance).filter(a => a.status === 'present').length;
    const absent = Object.values(attendance).filter(a => a.status === 'absent').length;
    const late = Object.values(attendance).filter(a => a.status === 'late').length;
    
    return { total, present, absent, late };
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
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

  const stats = getAttendanceStats();

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Attendance Management</h1>
        <p className="text-gray-600 mt-2">Mark and manage student attendance for your classes</p>
      </div>

      {/* Batch and Meeting Selection */}
      <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Select Batch
          </label>
          <select
            value={selectedBatch}
            onChange={(e) => {
              setSelectedBatch(e.target.value);
              setSelectedMeeting('');
              setAttendance({});
            }}
            className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-pregnancy101-primary"
          >
            <option value="">Choose a batch...</option>
            {batches.map(batch => (
              <option key={batch.id} value={batch.id}>
                {batch.name} - {batch.course_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Select Class/Meeting
          </label>
          <select
            value={selectedMeeting}
            onChange={(e) => setSelectedMeeting(e.target.value)}
            disabled={!selectedBatch}
            className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-pregnancy101-primary disabled:bg-gray-100"
          >
            <option value="">Choose a meeting...</option>
            {meetings.map(meeting => (
              <option key={meeting.id} value={meeting.id}>
                {formatDate(meeting.meeting_date)} - {formatTime(meeting.meeting_time)}
                {meeting.topic && ` - ${meeting.topic}`}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Attendance Stats */}
      {selectedMeeting && (
        <div className="mb-6 grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">Total Students</p>
                  <p className="text-2xl font-bold">{stats.total}</p>
                </div>
                <Users className="h-8 w-8 text-gray-400" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">Present</p>
                  <p className="text-2xl font-bold text-green-600">{stats.present}</p>
                </div>
                <Check className="h-8 w-8 text-green-400" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">Absent</p>
                  <p className="text-2xl font-bold text-red-600">{stats.absent}</p>
                </div>
                <X className="h-8 w-8 text-red-400" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">Late</p>
                  <p className="text-2xl font-bold text-yellow-600">{stats.late}</p>
                </div>
                <Clock className="h-8 w-8 text-yellow-400" />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Student List */}
      {selectedMeeting && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Student Attendance</CardTitle>
            <Button
              variant="outline"
              size="sm"
              onClick={() => toast.info('Export feature coming soon')}
            >
              <Download className="h-4 w-4 mr-1" />
              Export
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-pregnancy101-primary mx-auto"></div>
              </div>
            ) : students.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-3 px-4">Student Name</th>
                      <th className="text-left py-3 px-4">Email</th>
                      <th className="text-center py-3 px-4">Status</th>
                      <th className="text-center py-3 px-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map(student => {
                      const record = attendance[student.id];
                      return (
                        <tr key={student.id} className="border-b hover:bg-gray-50">
                          <td className="py-3 px-4">
                            {student.first_name} {student.last_name}
                          </td>
                          <td className="py-3 px-4 text-gray-600">
                            {student.email}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {record ? (
                              <Badge
                                className={
                                  record.status === 'present'
                                    ? 'bg-green-100 text-green-800'
                                    : record.status === 'absent'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-yellow-100 text-yellow-800'
                                }
                              >
                                {record.status}
                              </Badge>
                            ) : (
                              <Badge variant="outline">Not Marked</Badge>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex justify-center gap-2">
                              <Button
                                size="sm"
                                variant={record?.status === 'present' ? 'default' : 'outline'}
                                onClick={() => markAttendance(student.id, 'present')}
                                disabled={saving}
                              >
                                <Check className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant={record?.status === 'absent' ? 'destructive' : 'outline'}
                                onClick={() => markAttendance(student.id, 'absent')}
                                disabled={saving}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant={record?.status === 'late' ? 'secondary' : 'outline'}
                                onClick={() => markAttendance(student.id, 'late')}
                                disabled={saving}
                              >
                                <Clock className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-8 text-gray-500">
                No students enrolled in this batch
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {!selectedMeeting && selectedBatch && (
        <Card>
          <CardContent className="text-center py-12">
            <Calendar className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">Please select a class/meeting to mark attendance</p>
          </CardContent>
        </Card>
      )}

      {!selectedBatch && (
        <Card>
          <CardContent className="text-center py-12">
            <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">Please select a batch to get started</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default TrainerAttendance;
