
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, Download, BarChart } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { 
  useCourseWiseEnrollmentsData, 
  useCounsellors, 
  getDateRange, 
  getNextDateRange, 
  getPreviousDateRange, 
  formatDateRange,
  exportToCSV,
  Counsellor
} from '@/hooks/useReportsData';
import { useToast } from '@/hooks/use-toast';

const CourseWiseEnrollmentsReport = () => {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<'Day' | 'Week' | 'Month'>('Day');
  const [selectedCounsellor, setSelectedCounsellor] = useState('');
  const [dateRange, setDateRange] = useState(() => getDateRange(viewMode, selectedDate));
  const { toast } = useToast();

  // Fetch course-wise enrollments data
  const { data: courseData, isLoading: isLoadingCourses, error: coursesError } = 
    useCourseWiseEnrollmentsData(dateRange.startDate, dateRange.endDate, selectedCounsellor);
  
  // Fetch counsellors (admin/trainer users)
  const { data: counsellors, isLoading: isLoadingCounsellors } = useCounsellors();

  // Handle date navigation
  const handleDateChange = (direction: 'prev' | 'next') => {
    if (direction === 'prev') {
      const newDateRange = getPreviousDateRange(viewMode, dateRange);
      setDateRange(newDateRange);
      setSelectedDate(newDateRange.startDate);
    } else {
      const newDateRange = getNextDateRange(viewMode, dateRange);
      setDateRange(newDateRange);
      setSelectedDate(newDateRange.startDate);
    }
  };

  // Handle view mode change
  const handleViewModeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newViewMode = e.target.value as 'Day' | 'Week' | 'Month';
    setViewMode(newViewMode);
    setDateRange(getDateRange(newViewMode, selectedDate));
  };

  // Handle counsellor selection change
  const handleCounsellorChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedCounsellor(e.target.value);
  };

  // Handle export action
  const handleExportClick = () => {
    if (courseData?.courseEnrollments && courseData.courseEnrollments.length > 0) {
      const exportData = courseData.courseEnrollments.map((course: any, index: number) => ({
        SrNo: index + 1,
        CourseName: course.courseName,
        EnrollmentsCount: course.enrollmentsCount,
        BatchesCount: course.batchesData.length
      }));
      exportToCSV(exportData, 'course_wise_enrollments');
      toast({
        title: "Export Successful",
        description: "Course enrollments data has been exported to CSV",
      });
    } else {
      toast({
        title: "Export Failed",
        description: "No data available to export",
        variant: "destructive",
      });
    }
  };
  
  // Format date range for display
  const displayDateRange = formatDateRange(dateRange);

  // Helper function to render counsellor options safely with proper type annotation
  const renderCounsellorOptions = (): React.ReactNode => {
    if (isLoadingCounsellors) {
      return <option value="">Loading counselors...</option>;
    }
    
    if (!counsellors || !Array.isArray(counsellors) || counsellors.length === 0) {
      return <option value="">No counselors available</option>;
    }
    
    return counsellors.map((counsellor: Counsellor) => (
      <option key={counsellor.id} value={counsellor.id}>
        {counsellor.name}
      </option>
    ));
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Course wise Enrollments</h1>
        
        <div className="flex items-center space-x-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => handleDateChange('prev')}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm whitespace-nowrap">
            {displayDateRange}
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={() => handleDateChange('next')}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        
        <div className="flex items-center space-x-2">
          <div className="relative">
            <select 
              className="appearance-none bg-white border border-gray-300 rounded-md px-3 py-1 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              value={viewMode}
              onChange={handleViewModeChange}
            >
              <option value="Day">Day</option>
              <option value="Week">Week</option>
              <option value="Month">Month</option>
            </select>
          </div>
          <div className="relative">
            <select 
              className="appearance-none bg-white border border-gray-300 rounded-md px-3 py-1 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              value={selectedCounsellor}
              onChange={handleCounsellorChange}
              disabled={isLoadingCounsellors}
            >
              <option value="">All Counsellors</option>
              {renderCounsellorOptions()}
            </select>
          </div>
        </div>
        
        <Button 
          variant="default" 
          className="bg-blue-600 hover:bg-blue-700"
          onClick={handleExportClick}
        >
          <Download className="h-4 w-4 mr-2" />
          Export
        </Button>
      </div>
      
      {/* Course Enrollments Table */}
      {isLoadingCourses ? (
        <div className="flex items-center justify-center h-96 bg-white rounded-lg border">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-gray-500">Loading data...</p>
          </div>
        </div>
      ) : coursesError ? (
        <div className="flex items-center justify-center h-96 bg-white rounded-lg border">
          <div className="text-center">
            <div className="bg-red-100 p-4 rounded-full mb-4 mx-auto inline-block">
              <span className="text-red-600 text-xl">!</span>
            </div>
            <p className="text-gray-500">Error loading data.</p>
          </div>
        </div>
      ) : courseData?.courseEnrollments && courseData.courseEnrollments.length > 0 ? (
        <div className="bg-white rounded-lg border">
          <div className="p-4 border-b">
            <h3 className="text-sm font-medium">
              Course Enrollments ({courseData.totalCourses} courses, {courseData.totalEnrollments} total enrollments)
            </h3>
          </div>
          <div className="p-4">
            <div className="border rounded-md overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[80px]">Sr. No.</TableHead>
                    <TableHead>Course Name</TableHead>
                    <TableHead>Enrollments</TableHead>
                    <TableHead>Batches</TableHead>
                    <TableHead>Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {courseData.courseEnrollments.map((course: any, index: number) => (
                    <TableRow key={course.courseId || index}>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell>{course.courseName}</TableCell>
                      <TableCell>{course.enrollmentsCount}</TableCell>
                      <TableCell>{course.batchesData?.length || 0}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="sm">
                          <BarChart className="h-4 w-4 mr-1" />
                          View Details
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center h-96 bg-white rounded-lg border">
          <div className="text-center">
            <p className="text-xl text-gray-400">There are no records.</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default CourseWiseEnrollmentsReport;
