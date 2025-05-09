
import React, { useState } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { FileText } from 'lucide-react';
import { format } from 'date-fns';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const AttendanceReport = () => {
  const [startDate] = useState(new Date());
  const [endDate] = useState(new Date());
  const [selectedBatch, setSelectedBatch] = useState('');
  const [activeTab, setActiveTab] = useState('detailed');
  
  // Batch options (dummy data)
  const batchOptions = ['Select Batch', 'Batch 1', 'Batch 2', 'Batch 3'];

  const handleGetReport = () => {
    console.log('Getting report for:', {
      startDate,
      endDate,
      selectedBatch,
    });
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Attendance Report</h1>
        
        {/* Controls Section */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label htmlFor="batch" className="block text-sm font-medium text-gray-700 mb-1">Select Batch</label>
            <div className="relative">
              <select 
                id="batch"
                className="appearance-none w-full bg-white border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                value={selectedBatch}
                onChange={(e) => setSelectedBatch(e.target.value)}
              >
                {batchOptions.map(option => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </div>
          </div>
          
          <div>
            <label htmlFor="startDate" className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
            <input 
              id="startDate"
              type="date" 
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
              value={format(startDate, 'yyyy-MM-dd')}
              readOnly
            />
          </div>
          
          <div>
            <label htmlFor="endDate" className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
            <input 
              id="endDate"
              type="date"
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
              value={format(endDate, 'yyyy-MM-dd')}
              readOnly
            />
            <p className="text-xs text-gray-500 mt-1">Reports available only for one month</p>
          </div>
          
          <div className="flex space-x-2">
            <Button onClick={handleGetReport} className="bg-blue-600 hover:bg-blue-700">Get Report</Button>
            <Button variant="outline">Export</Button>
          </div>
        </div>
        
        {/* Tabs */}
        <Tabs defaultValue="detailed" className="w-full">
          <TabsList className="border-b border-gray-200 w-full justify-start">
            <TabsTrigger value="detailed" className="rounded-none border-b-2 border-transparent data-[state=active]:border-blue-600">Detailed View</TabsTrigger>
            <TabsTrigger value="classes" className="rounded-none border-b-2 border-transparent data-[state=active]:border-blue-600">Classes List</TabsTrigger>
          </TabsList>
          
          <TabsContent value="detailed" className="pt-4">
            <div className="flex items-center justify-center h-64 bg-white rounded-lg border">
              <div className="text-center">
                <p className="text-lg text-gray-500">Select a Class.</p>
              </div>
            </div>
          </TabsContent>
          
          <TabsContent value="classes" className="pt-4">
            <div className="flex items-center justify-center h-64 bg-white rounded-lg border">
              <div className="text-center">
                <p className="text-lg text-gray-500">Select a Class.</p>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </AdminLayout>
  );
};

export default AttendanceReport;
