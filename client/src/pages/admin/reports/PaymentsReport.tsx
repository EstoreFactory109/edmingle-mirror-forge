
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FileText, ChevronLeft, ChevronRight } from 'lucide-react';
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
  usePaymentsData, 
  usePaymentStats, 
  useAllPaymentsTest,
  exportToCSV
} from '@/hooks/usePaymentsData';

const PaymentsReport = () => {
  const [selectedCourse, setSelectedCourse] = useState('All Courses');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Fetch payments data using React Query with pagination
  const { data: paymentsData, isLoading: paymentsLoading, error: paymentsError } = usePaymentsData(
    new Date('2024-01-01'), 
    new Date('2025-12-31'),
    currentPage,
    pageSize
  );
  const { data: statsData, isLoading: statsLoading, error: statsError } = usePaymentStats(new Date('2024-01-01'), new Date('2025-12-31'));
  
  // Test hook to check if there are any payments at all
  const { data: allPaymentsTest, isLoading: allPaymentsTestLoading, error: allPaymentsTestError } = useAllPaymentsTest();

  // Debug logging
  console.log('PaymentsReport - paymentsData:', paymentsData);
  console.log('PaymentsReport - statsData:', statsData);
  console.log('PaymentsReport - allPaymentsTest:', allPaymentsTest);
  console.log('PaymentsReport - paymentsLoading:', paymentsLoading);
  console.log('PaymentsReport - statsLoading:', statsLoading);
  console.log('PaymentsReport - paymentsError:', paymentsError);
  console.log('PaymentsReport - statsError:', statsError);
  console.log('PaymentsReport - allPaymentsTestError:', allPaymentsTestError);



  // Handle export click
  const handleExportClick = () => {
    if (paymentsData?.payments && paymentsData.payments.length > 0) {
      const exportData = paymentsData.payments.map((payment: any, index: number) => ({
        SrNo: index + 1,
        Date: format(new Date(payment.createdAt), 'dd/MM/yyyy'),
        LearnerName: payment.student_id ? `${payment.student_id.first_name} ${payment.student_id.last_name}` : 'N/A',
        Email: payment.student_id?.email || 'N/A',
        Amount: `₹${payment.amount}`,
        PaymentMethod: payment.payment_method,
        Status: payment.status,
        TransactionId: payment.razorpay_payment_id || 'N/A'
      }));
      exportToCSV(exportData, 'payments_report');
    } else {
      console.log('No data to export');
    }
  };

  // Pagination handlers
  const handlePageChange = (newPage: number) => {
    setCurrentPage(newPage);
  };

  const handlePageSizeChange = (newPageSize: number) => {
    setPageSize(newPageSize);
    setCurrentPage(1); // Reset to first page when changing page size
  };

  // Calculate pagination info
  const totalPages = paymentsData?.totalPages || 0;
  const totalCount = paymentsData?.totalCount || 0;
  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalCount);

  // Prepare data for the UI
  const summaryData = statsData ? {
    totalPayments: `₹${statsData.completedAmount?.toFixed(2) || '0'}`,
    numberOfPayments: statsData.completedCount || 0,
    averageTransactionValue: statsData.completedCount > 0 ? `₹${(statsData.completedAmount / statsData.completedCount).toFixed(2)}` : '₹0',
  } : {
    totalPayments: '₹0',
    numberOfPayments: 0,
    averageTransactionValue: '₹0',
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
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-lg border">
          <h3 className="text-sm text-gray-600">Total Payments</h3>
          <p className="text-2xl font-semibold text-blue-600">{summaryData.totalPayments}</p>
        </div>
        <div className="p-4 rounded-lg border border-green-100 bg-green-50">
          <h3 className="text-sm text-gray-600">No. of Payments</h3>
          <p className="text-2xl font-semibold">{summaryData.numberOfPayments}</p>
        </div>
        <div className="p-4 rounded-lg border border-orange-100 bg-orange-50">
          <h3 className="text-sm text-gray-600">Avg. Transaction Value</h3>
          <p className="text-2xl font-semibold text-orange-600">{summaryData.averageTransactionValue}</p>
        </div>
      </div>


      {/* Transactions Table */}
      <div className="bg-white rounded-lg border">
        <div className="p-4 border-b flex items-center justify-between">
          <h3 className="text-sm font-medium">All Transactions</h3>
          <div className="flex items-center space-x-2">
            <div className="flex items-center space-x-2">
              <span className="text-sm text-gray-600">Show:</span>
              <select 
                value={pageSize}
                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                className="border border-gray-300 rounded px-2 py-1 text-sm"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>
            <Button variant="outline" size="sm" className="text-xs flex items-center gap-1">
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
                  <TableHead>Date</TableHead>
                  <TableHead>Learner's Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Payment Mode</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paymentsLoading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center">
                      <div className="flex flex-col items-center justify-center py-8">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                        <p className="mt-2 text-gray-500">Loading data...</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paymentsError ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center">
                      <div className="flex flex-col items-center justify-center py-8">
                        <div className="bg-red-100 p-4 rounded-full mb-2">
                          <span className="text-red-600 text-xl">!</span>
                        </div>
                        <p className="text-gray-500">Error loading data.</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paymentsData?.payments && paymentsData.payments.length > 0 ? (
                  paymentsData.payments.map((payment: any, index: number) => (
                    <TableRow key={payment._id}>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell>{format(new Date(payment.createdAt), 'dd/MM/yyyy')}</TableCell>
                      <TableCell>
                        {payment.student_id ? `${payment.student_id.first_name} ${payment.student_id.last_name}` : 'N/A'}
                      </TableCell>
                      <TableCell>{payment.student_id?.email || 'N/A'}</TableCell>
                      <TableCell>₹{payment.amount}</TableCell>
                      <TableCell className="capitalize">{payment.payment_method}</TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded-full text-xs ${
                          payment.status === 'completed' ? 'bg-green-100 text-green-800' :
                          payment.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                          payment.status === 'failed' ? 'bg-red-100 text-red-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {payment.status}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                <TableRow>
                  <TableCell colSpan={7} className="h-40 text-center">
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
        
        {/* Pagination Controls */}
        {totalCount > 0 && (
          <div className="p-4 border-t flex items-center justify-between">
            <div className="text-sm text-gray-600">
              Showing {startItem} to {endItem} of {totalCount} results
            </div>
            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className="flex items-center gap-1"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              
              <div className="flex items-center space-x-1">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pageNum;
                  if (totalPages <= 5) {
                    pageNum = i + 1;
                  } else if (currentPage <= 3) {
                    pageNum = i + 1;
                  } else if (currentPage >= totalPages - 2) {
                    pageNum = totalPages - 4 + i;
                  } else {
                    pageNum = currentPage - 2 + i;
                  }
                  
                  return (
                    <Button
                      key={pageNum}
                      variant={currentPage === pageNum ? "default" : "outline"}
                      size="sm"
                      onClick={() => handlePageChange(pageNum)}
                      className="w-8 h-8 p-0"
                    >
                      {pageNum}
                    </Button>
                  );
                })}
              </div>
              
              <Button
                variant="outline"
                size="sm"
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="flex items-center gap-1"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PaymentsReport;
