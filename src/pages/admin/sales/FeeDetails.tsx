
import { useState } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Search, Filter, ChevronLeft, ChevronRight, ChevronDown, FileExport } from 'lucide-react';
import { format } from 'date-fns';

const FeeDetails = () => {
  const [currentDate] = useState(new Date());
  const [searchValue, setSearchValue] = useState('');
  
  return (
    <AdminLayout>
      <div className="space-y-4">
        {/* Header with page title */}
        <h1 className="text-2xl font-bold">Fee Details</h1>

        {/* Search and filter bar */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex flex-1">
            <input
              type="text"
              placeholder="Enter Name, Email, Reg. No. or contact to search"
              className="flex-1 px-4 py-2 border border-gray-300 rounded-l-md focus:outline-none focus:ring-1 focus:ring-blue-500"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
            />
            <Button className="rounded-l-none bg-blue-600 hover:bg-blue-700">
              <Search className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex gap-2">
            <Button className="bg-green-600 hover:bg-green-700">
              Send Reminder
            </Button>
            <Button variant="outline" className="flex items-center">
              <Filter className="mr-2 h-4 w-4" />
              More Filters
            </Button>
            <Button variant="outline">
              Clear Filters
            </Button>
            <Button className="bg-blue-600 hover:bg-blue-700">
              <FileExport className="mr-2 h-4 w-4" />
              Export
            </Button>
          </div>
        </div>

        {/* Filter options */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 py-4 border-t border-b">
          <div>
            <p className="text-sm font-medium text-center mb-1">As On</p>
            <p className="text-base text-center">{format(currentDate, 'dd MMM yyyy')}</p>
          </div>
          <div>
            <p className="text-sm font-medium text-center mb-1">Student Status</p>
            <p className="text-base text-center">All Students</p>
          </div>
          <div>
            <p className="text-sm font-medium text-center mb-1">Payment Status</p>
            <p className="text-base text-center">All</p>
          </div>

          {/* Selectors with OR separator */}
          <div className="flex items-center justify-center gap-2">
            <div className="flex-1">
              <p className="text-sm font-medium text-center mb-1">Select Package</p>
              <div className="relative">
                <select 
                  className="w-full appearance-none bg-white border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option>Course Package</option>
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none">
                  <ChevronDown className="h-4 w-4 text-gray-400" />
                </div>
              </div>
              <p className="text-xs text-blue-600 text-center mt-1 cursor-pointer">Show Archived Pkg.</p>
            </div>
            
            <div className="text-gray-500 font-medium">OR</div>
            
            <div className="flex-1">
              <p className="text-sm font-medium text-center mb-1">Select Batch</p>
              <div className="relative">
                <select 
                  className="w-full appearance-none bg-white border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option>Select a Batch</option>
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none">
                  <ChevronDown className="h-4 w-4 text-gray-400" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* No records message */}
        <div className="flex flex-col items-center justify-center py-20">
          <p className="text-xl text-gray-400 font-light">There are no records for the selected filter criteria.</p>
        </div>

        {/* Pagination */}
        <div className="flex flex-col md:flex-row justify-between items-center mt-4">
          <p className="text-sm text-gray-500">Total Records: 0</p>
          
          <div className="flex items-center gap-4">
            <div className="flex items-center">
              <span className="text-sm text-gray-500 mr-2">Per Page</span>
              <div className="relative">
                <select 
                  className="appearance-none bg-white border border-gray-300 rounded-md px-3 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option>50</option>
                  <option>100</option>
                  <option>200</option>
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none">
                  <ChevronDown className="h-4 w-4 text-gray-400" />
                </div>
              </div>
            </div>
            
            <div className="flex items-center space-x-1">
              <Button variant="outline" size="icon" className="w-8 h-8" disabled>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="px-3 py-1 text-sm">0</span>
              <Button variant="outline" size="icon" className="w-8 h-8" disabled>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
};

export default FeeDetails;
