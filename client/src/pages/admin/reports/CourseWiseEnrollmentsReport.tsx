
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import AdminLayout from '@/components/admin/AdminLayout';
import { useCourseWiseEnrollmentsData } from '@/hooks/useReportsData';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { supabase } from '@/integrations/supabase/client';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { DataGrid } from '@/components/ui/data-grid';
import { GridColDef } from '@/components/ui/data-grid';
import { Download } from 'lucide-react';

interface ChartData {
  courseName: string;
  enrollments: number;
  color: string;
}

interface Counsellor {
  id: string;
  name: string;
}

const randomColorGenerator = () => {
  const letters = '0123456789ABCDEF';
  let color = '#';
  for (let i = 0; i < 6; i++) {
    color += letters[Math.floor(Math.random() * 16)];
  }
  return color;
};

const getDataGrid = (data: ChartData[]) => {
  const columns: GridColDef[] = [
    { 
      field: 'courseName', 
      headerName: 'Course Name', 
      width: 300,
      accessorKey: 'courseName' 
    },
    { 
      field: 'enrollments', 
      headerName: 'Enrollments', 
      width: 150,
      accessorKey: 'enrollments' 
    },
  ];

  return {
    columns,
    data: data.map((item, index) => ({
      id: index,
      ...item,
    })),
  };
};

const renderCounsellorOptions = (counsellors: Counsellor[] | null): React.ReactNode => {
  if (!counsellors || counsellors.length === 0) {
    return (
      <SelectItem key="no-counsellors" value="none">
        No counsellors available
      </SelectItem>
    );
  }

  return counsellors.map((counsellor) => (
    <SelectItem key={counsellor.id} value={counsellor.id}>
      {counsellor.name}
    </SelectItem>
  ));
};

const CourseWiseEnrollmentsReport = () => {
  const [fromDate, setFromDate] = useState<Date | undefined>(new Date(new Date().setDate(new Date().getDate() - 30)));
  const [toDate, setToDate] = useState<Date | undefined>(new Date());
  const [counsellorId, setCounsellorId] = useState<string | undefined>();
  const [counsellors, setCounsellors] = useState<Counsellor[] | null>(null);
  const [chartData, setChartData] = useState<ChartData[]>([]);
  
  // Use the correct hook
  const { data: courseWiseEnrollments, isLoading, refetch: refreshCourseWiseEnrollments } = 
    useCourseWiseEnrollmentsData(fromDate || new Date(), toDate || new Date(), counsellorId);

  useEffect(() => {
    const fetchCounsellors = async () => {
      try {
        // Fixed: Changed 'counsellor' to 'admin' and 'trainer'
        const { data, error } = await supabase
          .from('profiles')
          .select('id, first_name, last_name')
          .in('role', ['admin', 'trainer']);

        if (error) {
          console.error('Error fetching counsellors:', error);
          return;
        }

        setCounsellors(
          data.map((item) => ({
            id: item.id,
            name: `${item.first_name} ${item.last_name}`,
          }))
        );
      } catch (error) {
        console.error('Error fetching counsellors:', error);
      }
    };

    fetchCounsellors();
  }, []);

  useEffect(() => {
    if (courseWiseEnrollments?.courseEnrollments) {
      const newData = courseWiseEnrollments.courseEnrollments.map((item: any) => ({
        courseName: item.courseName,
        enrollments: item.enrollmentsCount,
        color: randomColorGenerator(),
      }));
      
      setChartData(newData);
    }
  }, [courseWiseEnrollments]);

  useEffect(() => {
    if (fromDate && toDate) {
      refreshCourseWiseEnrollments();
    }
  }, [fromDate, toDate, counsellorId, refreshCourseWiseEnrollments]);

  const handleDownload = () => {
    if (!chartData.length) return;

    let csvContent = 'Course Name,Enrollments\n';
    chartData.forEach(item => {
      csvContent += `"${item.courseName}",${item.enrollments}\n`;
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'course_wise_enrollments.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const customTickFormatter = (value: any) => {
    const maxLength = 20; // Max characters to show
    const str = String(value);
    return str.length > maxLength ? `${str.substring(0, maxLength)}...` : str;
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Course-wise Enrollments Report</CardTitle>
        <CardDescription>View enrollment counts for each course</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col md:flex-row gap-4 mb-6">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-1">Date Range</label>
            <DateRangePicker
              from={fromDate}
              to={toDate}
              onFromChange={setFromDate}
              onToChange={setToDate}
            />
          </div>
          <div className="w-full md:w-48">
            <label className="block text-sm font-medium text-gray-700 mb-1">Counsellor</label>
            <Select
              value={counsellorId}
              onValueChange={(value) => setCounsellorId(value !== 'none' ? value : undefined)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select Counsellor" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">All Counsellors</SelectItem>
                {renderCounsellorOptions(counsellors)}
              </SelectContent>
            </Select>
          </div>
          <div className="w-full md:w-auto self-end">
            <Button
              variant="outline"
              onClick={handleDownload}
              disabled={!chartData.length}
              className="w-full md:w-auto"
            >
              <Download className="mr-2 h-4 w-4" />
              Export CSV
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="h-72 flex items-center justify-center">
            <p className="text-gray-500">Loading report data...</p>
          </div>
        ) : chartData.length > 0 ? (
          <>
            <div className="h-72 mb-6">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    dataKey="courseName"
                    angle={-45}
                    textAnchor="end"
                    height={80}
                    tickFormatter={customTickFormatter}
                  />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="enrollments" fill="#8884d8" name="Enrollments" />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-6">
              {chartData.length > 0 && (
                <DataGrid
                  columns={getDataGrid(chartData).columns}
                  data={getDataGrid(chartData).data}
                />
              )}
            </div>
          </>
        ) : (
          <div className="h-72 flex items-center justify-center">
            <p className="text-gray-500">No enrollment data available for the selected filters.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default CourseWiseEnrollmentsReport;
