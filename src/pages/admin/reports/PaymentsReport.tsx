
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, ChevronDown, FileText } from 'lucide-react';
import { format, parseISO, isValid } from 'date-fns';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";

const PaymentsReport = () => {
  const [startDate] = useState(new Date());
  const [endDate] = useState(new Date());
  const [filter] = useState('Day');
  const [selectedCourse, setSelectedCourse] = useState('All Courses');

  const formattedDateRange = `${format(startDate, 'dd/MM/yyyy')} - ${format(endDate, 'dd/MM/yyyy')}`;
  
  // Dummy data for the summary cards
  const summaryData = {
    totalPayments: '₹ 0',
    numberOfPayments: 0,
    averageTransactionValue: '₹ 0',
  };
  
  // Improved dummy data for the chart with proper date objects
  const chartData = Array.from({ length: 30 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - 30 + i + 1);
    return {
      date: format(date, 'yyyy-MM-dd'),
      value: Math.floor(Math.random() * 1000),
    };
  });

  // Safe date formatter function for the chart
  const safeDateFormatter = (dateStr) => {
    try {
      if (!dateStr) return '';
      const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
      if (!isValid(date)) return '';
      return format(date, 'dd-MM');
    } catch (error) {
      console.error("Date formatting error:", error);
      return '';
    }
  };

  // Course options
  const courseOptions = ['All Courses', 'Course 1', 'Course 2', 'Course 3'];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Payments Reports</h1>
        <div className="flex items-center space-x-2">
          <div className="relative">
            <select 
              className="appearance-none bg-white border border-gray-300 rounded-md px-3 py-1 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
            >
              {courseOptions.map(option => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
            <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none">
              <ChevronDown className="h-4 w-4 text-gray-400" />
            </div>
          </div>
          <input 
            type="date" 
            className="border rounded-md px-3 py-1 text-sm"
            value={format(startDate, 'yyyy-MM-dd')}
            readOnly
          />
          <span className="text-sm">to</span>
          <input 
            type="date"
            className="border rounded-md px-3 py-1 text-sm"
            value={format(endDate, 'yyyy-MM-dd')}
            readOnly
          />
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-lg border">
          <h3 className="text-sm text-gray-600">Total Payments</h3>
          <p className="text-2xl font-semibold text-blue-600">{summaryData.totalPayments}</p>
        </div>
        <div className="bg-white p-4 rounded-lg border border-green-100 bg-green-50">
          <h3 className="text-sm text-gray-600">No. of Payments</h3>
          <p className="text-2xl font-semibold">{summaryData.numberOfPayments}</p>
        </div>
        <div className="bg-white p-4 rounded-lg border border-orange-100 bg-orange-50">
          <h3 className="text-sm text-gray-600">Avg. Transaction Value</h3>
          <p className="text-2xl font-semibold text-orange-600">{summaryData.averageTransactionValue}</p>
        </div>
      </div>

      {/* Chart Section */}
      <div className="bg-white p-4 rounded-lg border">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm text-gray-600">Payments over time</h3>
          <div className="flex items-center space-x-2">
            <Button variant="outline" size="sm" className="text-xs">
              <ChevronLeft className="h-3 w-3 mr-1" />
              Prev
            </Button>
            <Button variant="outline" size="sm" className="text-xs">
              Next
              <ChevronRight className="h-3 w-3 ml-1" />
            </Button>
            <div className="relative">
              <select 
                className="appearance-none bg-white border border-gray-300 rounded-md px-3 py-1 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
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
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis 
                dataKey="date" 
                tick={{ fontSize: 12 }} 
                tickFormatter={safeDateFormatter}
              />
              <YAxis tick={{ fontSize: 12 }} />
              <Line
                type="monotone"
                dataKey="value"
                stroke="#8884d8"
                strokeWidth={2}
                dot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-white rounded-lg border">
        <div className="p-4 border-b flex items-center justify-between">
          <h3 className="text-sm font-medium">All Transactions</h3>
          <div className="flex items-center space-x-2">
            <Button variant="outline" size="sm" className="text-xs flex items-center gap-1">
              <span>Columns</span>
            </Button>
            <Button variant="outline" size="sm" className="text-xs flex items-center gap-1">
              <FileText className="h-3 w-3 mr-1" />
              <span>Export</span>
            </Button>
          </div>
        </div>
        <div className="p-4">
          <div className="border rounded-md overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[80px]">Sr. No.</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Learner's Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Mobile</TableHead>
                  <TableHead>Registration no.</TableHead>
                  <TableHead>Receipt No.</TableHead>
                  <TableHead>Payment mode</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {/* No data state */}
                <TableRow>
                  <TableCell colSpan={8} className="h-40 text-center">
                    <div className="flex flex-col items-center justify-center py-8">
                      <div className="bg-gray-100 p-4 rounded-full mb-2">
                        <FileText className="h-6 w-6 text-gray-400" />
                      </div>
                      <p className="text-gray-500">No data</p>
                    </div>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PaymentsReport;
