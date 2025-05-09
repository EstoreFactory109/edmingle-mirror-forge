
import { useState } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, ChevronDown, FileExport } from 'lucide-react';
import { format } from 'date-fns';

const PaymentTransactions = () => {
  const [startDate] = useState(new Date());
  const [endDate] = useState(new Date());
  const [filter] = useState('Day');

  const formattedDateRange = `${format(startDate, 'dd MMM, yyyy')} to ${format(endDate, 'dd MMM, yyyy')}`;
  
  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header with page title and export button */}
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Payments Transactions</h1>
          <Button className="bg-blue-600 hover:bg-blue-700">
            <FileExport className="mr-2 h-4 w-4" />
            Export
          </Button>
        </div>

        {/* Date range selector */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Button variant="outline" size="icon">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm">{formattedDateRange}</span>
            <Button variant="outline" size="icon">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          
          {/* Filter dropdown */}
          <div className="relative">
            <select 
              className="appearance-none bg-white border border-gray-300 rounded-md px-4 py-2 pr-8 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              value={filter}
              onChange={(e) => console.log(e.target.value)}
            >
              <option value="Day">Day</option>
              <option value="Week">Week</option>
              <option value="Month">Month</option>
              <option value="Year">Year</option>
            </select>
            <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none">
              <ChevronDown className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        {/* No records display */}
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-md shadow">
          <p className="text-2xl text-gray-400 font-light">There are no records.</p>
        </div>
      </div>
    </AdminLayout>
  );
};

export default PaymentTransactions;
