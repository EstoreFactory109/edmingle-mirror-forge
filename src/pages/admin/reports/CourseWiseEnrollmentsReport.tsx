
import React, { useState } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { format } from 'date-fns';

const CourseWiseEnrollmentsReport = () => {
  const [startDate, setStartDate] = useState(new Date());
  const [endDate, setEndDate] = useState(new Date());
  const [selectedCounsellor, setSelectedCounsellor] = useState('');
  const [viewMode, setViewMode] = useState('Day');

  // Counsellor options (dummy data)
  const counsellorOptions = ['Select Counsellor', 'Counsellor 1', 'Counsellor 2', 'Counsellor 3'];

  const handleDateChange = (direction: 'prev' | 'next') => {
    // This would be implemented to change the date range based on the direction
    console.log(`Changing date ${direction}`);
  };

  return (
    <AdminLayout>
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
              09 May, 2025 to 09 May, 2025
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
                onChange={(e) => setViewMode(e.target.value)}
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
                onChange={(e) => setSelectedCounsellor(e.target.value)}
              >
                {counsellorOptions.map(option => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </div>
          </div>
          
          <Button variant="default" className="bg-blue-600 hover:bg-blue-700">Actions</Button>
        </div>
        
        {/* No Records Message */}
        <div className="flex items-center justify-center h-96 bg-white rounded-lg border">
          <div className="text-center">
            <p className="text-xl text-gray-400">There are no records.</p>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
};

export default CourseWiseEnrollmentsReport;
