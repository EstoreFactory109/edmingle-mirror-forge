
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, ChevronDown, FileText } from 'lucide-react';
import { format } from 'date-fns';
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
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { 
  useSalesData, 
  getDateRange, 
  getNextDateRange, 
  getPreviousDateRange, 
  formatDateRange,
  exportToCSV
} from '@/hooks/useReportsData';

const SalesReport = () => {
  const [viewMode, setViewMode] = useState<'Day' | 'Week' | 'Month' | 'Year'>('Day');
  const [dateRange, setDateRange] = useState(() => getDateRange(viewMode, new Date()));
  const [visibleColumns, setVisibleColumns] = useState({
    date: true,
    learnerName: true,
    email: true,
    mobile: true,
    courseName: true,
    country: true,
    state: true,
    invoiceId: true,
    totalAmount: true
  });

  // Fetch sales data using React Query
  const { data: salesData, isLoading, error } = useSalesData(dateRange.startDate, dateRange.endDate);

  // Handle date navigation
  const handlePrevious = () => {
    setDateRange(getPreviousDateRange(viewMode, dateRange));
  };

  const handleNext = () => {
    setDateRange(getNextDateRange(viewMode, dateRange));
  };

  // Handle view mode change
  const handleViewModeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newViewMode = e.target.value as 'Day' | 'Week' | 'Month' | 'Year';
    setViewMode(newViewMode);
    setDateRange(getDateRange(newViewMode, new Date()));
  };

  // Handle column visibility toggle
  const handleColumnsClick = () => {
    // In a real implementation, this would show a dropdown/modal to toggle columns
    console.log('Columns button clicked');
  };

  // Handle export click
  const handleExportClick = () => {
    if (salesData?.transactions && salesData.transactions.length > 0) {
      const exportData = salesData.transactions.map((transaction, index) => ({
        SrNo: index + 1,
        Date: format(new Date(transaction.payment_date), 'dd/MM/yyyy'),
        LearnerName: transaction.userName || 'N/A',
        Email: transaction.email || 'N/A',
        Mobile: transaction.mobile || 'N/A',
        InvoiceID: transaction.transaction_id || 'N/A',
        TotalAmount: `${transaction.currency} ${transaction.amount}`
      }));
      exportToCSV(exportData, 'sales_report');
    } else {
      console.log('No data to export');
    }
  };

  // Prepare data for the UI
  const summaryData = salesData?.summary || {
    totalSales: '₹ 0',
    totalPaid: '₹ 0',
    totalOutstanding: '₹ 0',
    totalOverdue: '₹ 0'
  };

  const chartData = salesData?.chartData || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Total Sales</h1>
        <div className="flex items-center space-x-2">
          <input 
            type="date" 
            className="border rounded-md px-3 py-1 text-sm"
            value={format(dateRange.startDate, 'yyyy-MM-dd')}
            onChange={(e) => {
              const newStartDate = new Date(e.target.value);
              setDateRange({...dateRange, startDate: newStartDate});
            }}
          />
          <span className="text-sm">to</span>
          <input 
            type="date"
            className="border rounded-md px-3 py-1 text-sm"
            value={format(dateRange.endDate, 'yyyy-MM-dd')}
            onChange={(e) => {
              const newEndDate = new Date(e.target.value);
              setDateRange({...dateRange, endDate: newEndDate});
            }}
          />
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-lg border">
          <h3 className="text-sm text-gray-600">Total Sales</h3>
          <p className="text-2xl font-semibold text-blue-600">{`₹ ${summaryData.totalSales}`}</p>
        </div>
        <div className="bg-white p-4 rounded-lg border border-green-100 bg-green-50">
          <h3 className="text-sm text-gray-600">Total Paid</h3>
          <p className="text-2xl font-semibold text-green-600">{`₹ ${summaryData.totalPaid}`}</p>
        </div>
        <div className="bg-white p-4 rounded-lg border border-orange-100 bg-orange-50">
          <h3 className="text-sm text-gray-600">Total Outstanding</h3>
          <p className="text-2xl font-semibold text-orange-600">{`₹ ${summaryData.totalOutstanding}`}</p>
        </div>
        <div className="bg-white p-4 rounded-lg border border-red-100 bg-red-50">
          <h3 className="text-sm text-gray-600">Total Overdue</h3>
          <p className="text-2xl font-semibold text-red-600">{`₹ ${summaryData.totalOverdue}`}</p>
        </div>
      </div>

      {/* Chart Section */}
      <div className="bg-white p-4 rounded-lg border">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm text-gray-600">Sales over time</h3>
          <div className="flex items-center space-x-2">
            <Button variant="outline" size="sm" className="text-xs" onClick={handlePrevious}>
              <ChevronLeft className="h-3 w-3 mr-1" />
              Prev
            </Button>
            <Button variant="outline" size="sm" className="text-xs" onClick={handleNext}>
              Next
              <ChevronRight className="h-3 w-3 ml-1" />
            </Button>
            <div className="relative">
              <select 
                className="appearance-none bg-white border border-gray-300 rounded-md px-3 py-1 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                value={viewMode}
                onChange={handleViewModeChange}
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
                tickFormatter={(value) => format(new Date(value), 'dd-MM')} 
              />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip 
                formatter={(value) => [`₹ ${value}`, 'Sales']}
                labelFormatter={(label) => format(new Date(label), 'dd MMM, yyyy')}
              />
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
            <Button 
              variant="outline" 
              size="sm" 
              className="text-xs flex items-center gap-1" 
              onClick={handleColumnsClick}
            >
              <span>Columns</span>
            </Button>
            <Button 
              variant="outline" 
              size="sm" 
              className="text-xs flex items-center gap-1"
              onClick={handleExportClick}
            >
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
                  {visibleColumns.date && <TableHead>Date</TableHead>}
                  {visibleColumns.learnerName && <TableHead>Learner name</TableHead>}
                  {visibleColumns.email && <TableHead>Email</TableHead>}
                  {visibleColumns.mobile && <TableHead>Mobile</TableHead>}
                  {visibleColumns.courseName && <TableHead>Course Name</TableHead>}
                  {visibleColumns.country && <TableHead>Country</TableHead>}
                  {visibleColumns.state && <TableHead>State</TableHead>}
                  {visibleColumns.invoiceId && <TableHead>Invoice ID</TableHead>}
                  {visibleColumns.totalAmount && <TableHead>Total Amount</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-40 text-center">
                      <div className="flex flex-col items-center justify-center py-8">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                        <p className="mt-2 text-gray-500">Loading data...</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : error ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-40 text-center">
                      <div className="flex flex-col items-center justify-center py-8">
                        <div className="bg-red-100 p-4 rounded-full mb-2">
                          <span className="text-red-600 text-xl">!</span>
                        </div>
                        <p className="text-gray-500">Error loading data.</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : salesData?.transactions && salesData.transactions.length > 0 ? (
                  salesData.transactions.map((transaction, index) => (
                    <TableRow key={transaction.id}>
                      <TableCell>{index + 1}</TableCell>
                      {visibleColumns.date && <TableCell>{format(new Date(transaction.payment_date), 'dd/MM/yyyy')}</TableCell>}
                      {visibleColumns.learnerName && <TableCell>{transaction.userName || 'N/A'}</TableCell>}
                      {visibleColumns.email && <TableCell>{transaction.email || 'N/A'}</TableCell>}
                      {visibleColumns.mobile && <TableCell>{transaction.mobile || 'N/A'}</TableCell>}
                      {visibleColumns.courseName && <TableCell>N/A</TableCell>}
                      {visibleColumns.country && <TableCell>India</TableCell>}
                      {visibleColumns.state && <TableCell>N/A</TableCell>}
                      {visibleColumns.invoiceId && <TableCell>{transaction.transaction_id || 'N/A'}</TableCell>}
                      {visibleColumns.totalAmount && (
                        <TableCell>{`${transaction.currency} ${parseFloat(transaction.amount).toFixed(2)}`}</TableCell>
                      )}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={10} className="h-40 text-center">
                      <div className="flex flex-col items-center justify-center py-8">
                        <div className="bg-gray-100 p-4 rounded-full mb-2">
                          <FileText className="h-6 w-6 text-gray-400" />
                        </div>
                        <p className="text-gray-500">No data</p>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SalesReport;
