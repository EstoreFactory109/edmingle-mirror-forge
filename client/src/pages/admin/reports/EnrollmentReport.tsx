import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { FileText, ChevronLeft, ChevronRight, Trash2, AlertTriangle, Edit, Plus, Clock, MoreVertical, Search } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { useAppSelector } from '@/store/hooks';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useEnrollmentsData, 
  useEnrollmentStats,
  exportToCSV
} from '@/hooks/useEnrollmentData';
import {
  usePaymentStats
} from '@/hooks/usePaymentsData';

const EnrollmentReport = () => {
  const navigate = useNavigate();
  const [selectedCourse, setSelectedCourse] = useState('All Courses');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchTerm, setSearchTerm] = useState('');
  const [allEnrollments, setAllEnrollments] = useState<any[]>([]);
  const [isLoadingAllData, setIsLoadingAllData] = useState(false);
  
  // Deletion state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [enrollmentToDelete, setEnrollmentToDelete] = useState<any>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [selectedEnrollments, setSelectedEnrollments] = useState<string[]>([]);
  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);
  
  // Edit state
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [enrollmentToEdit, setEnrollmentToEdit] = useState<any>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    status: '',
    payment_status: '',
    expire_date: ''
  });

  // Expire state
  const [expireDialogOpen, setExpireDialogOpen] = useState(false);
  const [enrollmentToExpire, setEnrollmentToExpire] = useState<any>(null);
  const [isExpiring, setIsExpiring] = useState(false);
  
  // Get user from Redux store
  const user = useAppSelector(state => state.user.user);

  // Fetch enrollments data using React Query with pagination
  const { data: enrollmentsData, isLoading: enrollmentsLoading, error: enrollmentsError } = useEnrollmentsData(
    new Date('2024-01-01'), 
    new Date('2025-12-31'),
    currentPage,
    pageSize
  );
  const { data: statsData, isLoading: statsLoading, error: statsError } = useEnrollmentStats(new Date('2024-01-01'), new Date('2025-12-31'));
  const { data: paymentStatsData, isLoading: paymentStatsLoading, error: paymentStatsError } = usePaymentStats(new Date('2024-01-01'), new Date('2025-12-31'));

  // Debug logging
  console.log('EnrollmentReport - enrollmentsData:', enrollmentsData);
  console.log('EnrollmentReport - statsData:', statsData);
  console.log('EnrollmentReport - enrollmentsLoading:', enrollmentsLoading);
  console.log('EnrollmentReport - statsLoading:', statsLoading);
  console.log('EnrollmentReport - enrollmentsError:', enrollmentsError);
  console.log('EnrollmentReport - statsError:', statsError);
  
  // Log enrollments with missing student data for debugging
  if (enrollmentsData?.enrollments) {
    const enrollmentsWithMissingStudent = enrollmentsData.enrollments.filter((e: any) => !e.student_id || (!e.student_id?.first_name && !e.student_id?.last_name));
    if (enrollmentsWithMissingStudent.length > 0) {
      console.warn(`Found ${enrollmentsWithMissingStudent.length} enrollments with missing student data:`, enrollmentsWithMissingStudent);
    }
  }

  // Fetch all enrollments for search
  const fetchAllEnrollments = async () => {
    if (!user?.accessToken) return;
    
    setIsLoadingAllData(true);
    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.enrollment.getAll}?startDate=2024-01-01&endDate=2025-12-31&limit=1000`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${user.accessToken}`,
          'Content-Type': 'application/json'
        },
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error('Failed to fetch all enrollments');
      }

      const data = await response.json();
      setAllEnrollments(data.data?.enrollments || []);
    } catch (error) {
      console.error('Error fetching all enrollments:', error);
      toast.error('Failed to load all enrollments for search');
    } finally {
      setIsLoadingAllData(false);
    }
  };

  // Load all enrollments when search is initiated
  useEffect(() => {
    if (searchTerm && allEnrollments.length === 0 && !isLoadingAllData) {
      fetchAllEnrollments();
    }
  }, [searchTerm]);

  // Filter enrollments based on search term
  const displayEnrollments = searchTerm 
    ? allEnrollments.filter((enrollment: any) => {
        const studentName = `${enrollment.student_id?.first_name || ''} ${enrollment.student_id?.last_name || ''}`.toLowerCase();
        const email = (enrollment.student_id?.email || '').toLowerCase();
        const courseName = (enrollment.course_id?.title || '').toLowerCase();
        const status = (enrollment.status || '').toLowerCase();
        const paymentStatus = (enrollment.payment_status || '').toLowerCase();
        const searchLower = searchTerm.toLowerCase();
        
        return studentName.includes(searchLower) ||
               email.includes(searchLower) ||
               courseName.includes(searchLower) ||
               status.includes(searchLower) ||
               paymentStatus.includes(searchLower);
      })
    : (enrollmentsData?.enrollments || []);

  // Handle export click
  const handleExportClick = () => {
    const dataToExport = searchTerm ? displayEnrollments : (enrollmentsData?.enrollments || []);
    if (dataToExport && dataToExport.length > 0) {
      const exportData = dataToExport.map((enrollment: any, index: number) => {
        const firstName = enrollment.student_id?.first_name || '';
        const lastName = enrollment.student_id?.last_name || '';
        const fullName = `${firstName} ${lastName}`.trim() || 'N/A';
        return {
          SrNo: index + 1,
          Date: format(new Date(enrollment.createdAt), 'dd/MM/yyyy'),
          StudentName: fullName,
          Email: enrollment.student_id?.email?.trim() || 'N/A',
          CourseName: enrollment.course_id?.title || 'N/A',
          Status: enrollment.status,
          PaymentStatus: enrollment.payment_status,
          ExpireDate: enrollment.expire_date ? format(new Date(enrollment.expire_date), 'dd/MM/yyyy') : 'N/A',
        };
      });
      exportToCSV(exportData, 'enrollments_report');
    } else {
      console.log('No data to export');
    }
  };

  // Handle single enrollment deletion
  const handleDeleteEnrollment = (enrollment: any) => {
    setEnrollmentToDelete(enrollment);
    setDeleteDialogOpen(true);
  };

  // Handle enrollment expiration
  const handleExpireEnrollment = (enrollment: any) => {
    setEnrollmentToExpire(enrollment);
    setExpireDialogOpen(true);
  };

  // Confirm enrollment expiration
  const confirmExpireEnrollment = async () => {
    if (!enrollmentToExpire || !user?.accessToken) return;

    setIsExpiring(true);
    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.enrollment.expire}/${enrollmentToExpire._id}/expire`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.accessToken}`
        },
        credentials: 'include',
      });

      if (!response.ok) {
        const data = await response.json();
        toast.error(data.message || 'Failed to expire enrollment');
        setIsExpiring(false);
        return;
      }

      toast.success('Enrollment expired successfully');
      setExpireDialogOpen(false);
      setEnrollmentToExpire(null);
      // Refresh the data
      window.location.reload();
    } catch (error) {
      console.error('Error expiring enrollment:', error);
      toast.error('Failed to expire enrollment');
    } finally {
      setIsExpiring(false);
    }
  };

  // Handle edit enrollment
  const handleEditEnrollment = (enrollment: any) => {
    setEnrollmentToEdit(enrollment);
    setEditForm({
      status: enrollment.status || '',
      payment_status: enrollment.payment_status || '',
      expire_date: enrollment.expire_date 
        ? format(new Date(enrollment.expire_date), 'yyyy-MM-dd')
        : ''
    });
    setEditDialogOpen(true);
  };

  // Handle edit form change
  const handleEditFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setEditForm(prev => ({ ...prev, [name]: value }));
  };

  // Confirm edit enrollment
  const confirmEditEnrollment = async () => {
    if (!enrollmentToEdit || !user?.accessToken) return;

    setIsEditing(true);
    try {
      // Update status if changed
      if (editForm.status !== enrollmentToEdit.status) {
        const statusResponse = await fetch(`${API_BASE_URL}${API_ENDPOINTS.enrollment.updateStatus}/${enrollmentToEdit._id}/status`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${user.accessToken}`
          },
          credentials: 'include',
          body: JSON.stringify({ status: editForm.status })
        });

        if (!statusResponse.ok) {
          const data = await statusResponse.json();
          toast.error(data.message || 'Failed to update enrollment status');
          setIsEditing(false);
          return;
        }
      }

      // Update payment status if changed
      if (editForm.payment_status !== enrollmentToEdit.payment_status) {
        const paymentStatusResponse = await fetch(`${API_BASE_URL}${API_ENDPOINTS.enrollment.updatePaymentStatus}/${enrollmentToEdit._id}/payment-status`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${user.accessToken}`
          },
          credentials: 'include',
          body: JSON.stringify({ paymentStatus: editForm.payment_status })
        });

        if (!paymentStatusResponse.ok) {
          const data = await paymentStatusResponse.json();
          toast.error(data.message || 'Failed to update payment status');
          setIsEditing(false);
          return;
        }
      }

      // Update expire_date if changed
      const oldExpireDate = enrollmentToEdit.expire_date 
        ? format(new Date(enrollmentToEdit.expire_date), 'yyyy-MM-dd')
        : '';
      if (editForm.expire_date && editForm.expire_date !== oldExpireDate) {
        const expireDateResponse = await fetch(`${API_BASE_URL}${API_ENDPOINTS.enrollment.update}/${enrollmentToEdit._id}/expire-date`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${user.accessToken}`
          },
          credentials: 'include',
          body: JSON.stringify({ expire_date: editForm.expire_date })
        });

        if (!expireDateResponse.ok) {
          const data = await expireDateResponse.json();
          toast.error(data.message || 'Failed to update expire date');
          setIsEditing(false);
          return;
        }
      }

      toast.success('Enrollment updated successfully');
      setEditDialogOpen(false);
      setEnrollmentToEdit(null);
      // Refresh the data
      window.location.reload();
    } catch (error) {
      console.error('Error updating enrollment:', error);
      toast.error('Failed to update enrollment');
    } finally {
      setIsEditing(false);
    }
  };

  // Confirm single enrollment deletion
  const confirmDeleteEnrollment = async () => {
    if (!enrollmentToDelete || !user?.accessToken) return;

    setIsDeleting(true);
    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.enrollment.delete}/${enrollmentToDelete._id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.accessToken}`
        },
        credentials: 'include'
      });

      const data = await response.json();

      if (response.ok) {
        toast.success('Enrollment deleted successfully');
        setDeleteDialogOpen(false);
        setEnrollmentToDelete(null);
        // Refresh the data
        window.location.reload(); // Simple refresh for now
      } else {
        toast.error(data.message || 'Failed to delete enrollment');
      }
    } catch (error) {
      console.error('Error deleting enrollment:', error);
      toast.error('Failed to delete enrollment');
    } finally {
      setIsDeleting(false);
    }
  };

  // Handle bulk deletion
  const handleBulkDelete = () => {
    if (selectedEnrollments.length === 0) {
      toast.error('Please select enrollments to delete');
      return;
    }
    setBulkDeleteDialogOpen(true);
  };

  // Confirm bulk deletion
  const confirmBulkDelete = async () => {
    if (!selectedEnrollments.length || !user?.accessToken) return;

    setIsDeleting(true);
    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.enrollment.deleteBulk}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify({ enrollmentIds: selectedEnrollments })
      });

      const data = await response.json();

      if (response.ok) {
        toast.success(`Successfully deleted ${data.data?.deletedCount || selectedEnrollments.length} enrollments`);
        setBulkDeleteDialogOpen(false);
        setSelectedEnrollments([]);
        // Refresh the data
        window.location.reload(); // Simple refresh for now
      } else {
        toast.error(data.message || 'Failed to delete enrollments');
      }
    } catch (error) {
      console.error('Error deleting enrollments:', error);
      toast.error('Failed to delete enrollments');
    } finally {
      setIsDeleting(false);
    }
  };

  // Handle checkbox selection
  const handleSelectEnrollment = (enrollmentId: string) => {
    setSelectedEnrollments(prev => 
      prev.includes(enrollmentId) 
        ? prev.filter(id => id !== enrollmentId)
        : [...prev, enrollmentId]
    );
  };

  // Handle select all
  const handleSelectAll = () => {
    const currentData = searchTerm ? displayEnrollments : (enrollmentsData?.enrollments || []);
    if (selectedEnrollments.length === currentData.length) {
      setSelectedEnrollments([]);
    } else {
      setSelectedEnrollments(currentData.map((e: any) => e._id) || []);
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
  const totalPages = enrollmentsData?.totalPages || 0;
  const totalCount = enrollmentsData?.totalCount || 0;
  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalCount);

  // Prepare data for the UI
  const summaryData = statsData ? {
    totalEnrollments: statsData.totalCount || 0,
    activeEnrollments: statsData.activeCount || 0,
    pendingEnrollments: statsData.pendingCount || 0,
    cancelledEnrollments: statsData.cancelledCount || 0,
    paidEnrollments: statsData.paidCount || 0,
    pendingPayments: paymentStatsData?.pendingCount || 0,
  } : {
    totalEnrollments: 0,
    activeEnrollments: 0,
    pendingEnrollments: 0,
    cancelledEnrollments: 0,
    paidEnrollments: 0,
    pendingPayments: 0,
  };

  // Course options
  const courseOptions = ['All Courses', 'Course 1', 'Course 2', 'Course 3'];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Enrollment Reports</h1>
        <div className="flex items-center space-x-2">
          <Button 
            onClick={() => navigate('/admin/manual-enrollment')}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white"
          >
            <Plus className="h-4 w-4" />
            Create Enrollment
          </Button>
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
          <h3 className="text-sm text-gray-600">Total Enrollments</h3>
          <p className="text-2xl font-semibold text-blue-600">{summaryData.totalEnrollments}</p>
        </div>
        <div className="p-4 rounded-lg border border-green-100 bg-green-50">
          <h3 className="text-sm text-gray-600">Active Enrollments</h3>
          <p className="text-2xl font-semibold text-green-600">{summaryData.activeEnrollments}</p>
        </div>
        <div className="p-4 rounded-lg border border-purple-100 bg-purple-50">
          <h3 className="text-sm text-gray-600">Paid Enrollments</h3>
          <p className="text-2xl font-semibold text-purple-600">{summaryData.paidEnrollments}</p>
        </div>
      </div>

      {/* Additional Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-lg border">
          <h3 className="text-sm text-gray-600">Pending Enrollments</h3>
          <p className="text-2xl font-semibold text-yellow-600">{summaryData.pendingEnrollments}</p>
        </div>
        <div className="bg-white p-4 rounded-lg border">
          <h3 className="text-sm text-gray-600">Cancelled Enrollments</h3>
          <p className="text-2xl font-semibold text-red-600">{summaryData.cancelledEnrollments}</p>
        </div>
        <div className="bg-white p-4 rounded-lg border">
          <h3 className="text-sm text-gray-600">Pending Payments</h3>
          <p className="text-2xl font-semibold text-gray-600">{summaryData.pendingPayments}</p>
        </div>
      </div>

      {/* Enrollments Table */}
      <div className="bg-white rounded-lg border">
        <div className="p-4 border-b">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium">All Enrollments</h3>
            <div className="flex items-center space-x-2">
              {/* Search Bar */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                <input
                  type="text"
                  placeholder="Search enrollments..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    if (e.target.value && currentPage !== 1) {
                      setCurrentPage(1);
                    }
                  }}
                  className="pl-10 pr-4 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 w-64"
                />
                {isLoadingAllData && (
                  <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-xs text-gray-500">
                    Loading...
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <div className="text-xs text-gray-500">
              {searchTerm ? (
                <>Showing {displayEnrollments.length} results {allEnrollments.length > 0 && `from ${allEnrollments.length} total enrollments`}</>
              ) : (
                <>Page {currentPage} of {enrollmentsData?.totalPages || 1}</>
              )}
            </div>
            <div className="flex items-center space-x-2">
              <div className="flex items-center space-x-2">
                <span className="text-sm text-gray-600">Show:</span>
                <select 
                  value={pageSize}
                  onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                  className="border border-gray-300 rounded px-2 py-1 text-sm"
                  disabled={searchTerm !== ''}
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
            {selectedEnrollments.length > 0 && (
              <Button 
                variant="destructive" 
                size="sm" 
                className="text-xs flex items-center gap-1"
                onClick={handleBulkDelete}
              >
                <Trash2 className="h-3 w-3 mr-1" />
                <span>Delete ({selectedEnrollments.length})</span>
              </Button>
            )}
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
                  <TableHead className="w-[50px]">
                    <input
                      type="checkbox"
                      checked={selectedEnrollments.length === enrollmentsData?.enrollments?.length && enrollmentsData?.enrollments?.length > 0}
                      onChange={handleSelectAll}
                      className="rounded border-gray-300"
                    />
                  </TableHead>
                  <TableHead className="w-[80px]">Sr. No.</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Student Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Payment Status</TableHead>
                  <TableHead>Expire Date</TableHead>
                  <TableHead className="w-[100px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {enrollmentsLoading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-40 text-center">
                      <div className="flex flex-col items-center justify-center py-8">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                        <p className="mt-2 text-gray-500">Loading data...</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : enrollmentsError ? (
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
                ) : displayEnrollments && displayEnrollments.length > 0 ? (
                  displayEnrollments.map((enrollment: any, index: number) => (
                    <TableRow key={enrollment._id}>
                      <TableCell>
                        <input
                          type="checkbox"
                          checked={selectedEnrollments.includes(enrollment._id)}
                          onChange={() => handleSelectEnrollment(enrollment._id)}
                          className="rounded border-gray-300"
                        />
                      </TableCell>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell>{format(new Date(enrollment.createdAt), 'dd/MM/yyyy')}</TableCell>
                      <TableCell className="text-gray-900">
                        {(() => {
                          // Handle various cases: null, undefined, object with missing fields
                          if (!enrollment.student_id) {
                            return 'N/A';
                          }
                          // Check if student_id is an object (populated) or just an ID string
                          if (typeof enrollment.student_id === 'object' && enrollment.student_id !== null) {
                            const firstName = enrollment.student_id.first_name || '';
                            const lastName = enrollment.student_id.last_name || '';
                            const fullName = `${firstName} ${lastName}`.trim();
                            return fullName || 'N/A';
                          }
                          // If student_id is just an ID (not populated), show N/A
                          return 'N/A';
                        })()}
                      </TableCell>
                      <TableCell className="text-gray-900">
                        {(() => {
                          if (!enrollment.student_id) {
                            return 'N/A';
                          }
                          if (typeof enrollment.student_id === 'object' && enrollment.student_id !== null) {
                            return enrollment.student_id.email?.trim() || 'N/A';
                          }
                          return 'N/A';
                        })()}
                      </TableCell>
                      <TableCell>{enrollment.course_id?.title || 'N/A'}</TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded-full text-xs ${
                          enrollment.status === 'active' ? 'bg-green-100 text-green-800' :
                          enrollment.status === 'completed' ? 'bg-blue-100 text-blue-800' :
                          enrollment.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                          enrollment.status === 'cancelled' ? 'bg-red-100 text-red-800' :
                          enrollment.status === 'suspended' ? 'bg-gray-100 text-gray-800' :
                          enrollment.status === 'inactive' ? 'bg-red-100 text-red-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {enrollment.status}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded-full text-xs ${
                          enrollment.payment_status === 'paid' ? 'bg-green-100 text-green-800' :
                          enrollment.payment_status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                          enrollment.payment_status === 'failed' ? 'bg-red-100 text-red-800' :
                          enrollment.payment_status === 'refunded' ? 'bg-purple-100 text-purple-800' :
                          enrollment.payment_status === 'unpaid' ? 'bg-red-100 text-red-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {enrollment.payment_status}
                        </span>
                      </TableCell>
                      <TableCell>
                        {enrollment.expire_date 
                          ? format(new Date(enrollment.expire_date), 'dd/MM/yyyy')
                          : 'N/A'}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-center">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                          <Button
                                variant="ghost" 
                            size="sm"
                            className="h-8 w-8 p-0"
                          >
                                <MoreVertical className="h-4 w-4" />
                          </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => handleEditEnrollment(enrollment)}
                              >
                                <Edit className="mr-2 h-4 w-4" />
                                Edit
                              </DropdownMenuItem>
                          {enrollment.status !== 'inactive' && (
                                <DropdownMenuItem
                              onClick={() => handleExpireEnrollment(enrollment)}
                                  className="text-orange-600 focus:text-orange-600"
                            >
                                  <Clock className="mr-2 h-4 w-4" />
                                  Expire
                                </DropdownMenuItem>
                          )}
                              <DropdownMenuItem
                            onClick={() => handleDeleteEnrollment(enrollment)}
                                className="text-red-600 focus:text-red-600"
                          >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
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
        
        {/* Pagination Controls - Hide when searching */}
        {totalCount > 0 && !searchTerm && (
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

      {/* Single Enrollment Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-500" />
              Delete Enrollment
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this enrollment? This action cannot be undone.
              <br />
              <br />
              <strong>Student:</strong> {enrollmentToDelete?.student_id 
                ? (() => {
                    const firstName = enrollmentToDelete.student_id.first_name || '';
                    const lastName = enrollmentToDelete.student_id.last_name || '';
                    return `${firstName} ${lastName}`.trim() || 'N/A';
                  })()
                : 'N/A'}
              <br />
              <strong>Course:</strong> {enrollmentToDelete?.course_id?.title || 'N/A'}
              <br />
              <strong>Status:</strong> {enrollmentToDelete?.status || 'N/A'}
              <br />
              <strong>Payment Status:</strong> {enrollmentToDelete?.payment_status || 'N/A'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={confirmDeleteEnrollment}
              disabled={isDeleting}
            >
              {isDeleting ? 'Deleting...' : 'Delete Enrollment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Delete Confirmation Dialog */}
      <Dialog open={bulkDeleteDialogOpen} onOpenChange={setBulkDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-500" />
              Delete Multiple Enrollments
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete {selectedEnrollments.length} enrollment(s)? This action cannot be undone.
              <br />
              <br />
              <strong>Note:</strong> Payment records will be preserved for audit purposes.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setBulkDeleteDialogOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={confirmBulkDelete}
              disabled={isDeleting}
            >
              {isDeleting ? 'Deleting...' : `Delete ${selectedEnrollments.length} Enrollment(s)`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Enrollment Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Edit className="h-5 w-5 text-blue-500" />
              Edit Enrollment
            </DialogTitle>
            <DialogDescription>
              Update the enrollment details below.
              <br />
              <br />
              <strong>Student:</strong> {enrollmentToEdit?.student_id 
                ? (() => {
                    const firstName = enrollmentToEdit.student_id.first_name || '';
                    const lastName = enrollmentToEdit.student_id.last_name || '';
                    return `${firstName} ${lastName}`.trim() || 'N/A';
                  })()
                : 'N/A'}
              <br />
              <strong>Course:</strong> {enrollmentToEdit?.course_id?.title || 'N/A'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label htmlFor="status" className="text-sm font-medium">
                Status
              </label>
              <select
                id="status"
                name="status"
                value={editForm.status}
                onChange={handleEditFormChange}
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={isEditing}
              >
                <option value="pending">Pending</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
                <option value="suspended">Suspended</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="space-y-2">
              <label htmlFor="payment_status" className="text-sm font-medium">
                Payment Status
              </label>
              <select
                id="payment_status"
                name="payment_status"
                value={editForm.payment_status}
                onChange={handleEditFormChange}
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={isEditing}
              >
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
                <option value="failed">Failed</option>
                <option value="refunded">Refunded</option>
                <option value="unpaid">Unpaid</option>
              </select>
            </div>
            <div className="space-y-2">
              <label htmlFor="expire_date" className="text-sm font-medium">
                Expire Date
              </label>
              <input
                type="date"
                id="expire_date"
                name="expire_date"
                value={editForm.expire_date}
                onChange={handleEditFormChange}
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={isEditing}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditDialogOpen(false)}
              disabled={isEditing}
            >
              Cancel
            </Button>
            <Button
              onClick={confirmEditEnrollment}
              disabled={isEditing}
            >
              {isEditing ? 'Updating...' : 'Update Enrollment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Expire Enrollment Confirmation Dialog */}
      <Dialog open={expireDialogOpen} onOpenChange={setExpireDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-orange-500" />
              Expire Enrollment
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to expire this enrollment? This will:
              <br />
              <br />
              • Set status to <strong>Inactive</strong>
              <br />
              • Set payment status to <strong>Unpaid</strong>
              <br />
              • Set expire date to today
              <br />
              • Block student access to course content
              <br />
              • Block joining links for live classes
              <br />
              <br />
              <strong>Student:</strong> {enrollmentToExpire?.student_id 
                ? (() => {
                    const firstName = enrollmentToExpire.student_id.first_name || '';
                    const lastName = enrollmentToExpire.student_id.last_name || '';
                    return `${firstName} ${lastName}`.trim() || 'N/A';
                  })()
                : 'N/A'}
              <br />
              <strong>Course:</strong> {enrollmentToExpire?.course_id?.title || 'N/A'}
              <br />
              <strong>Current Status:</strong> {enrollmentToExpire?.status || 'N/A'}
              <br />
              <strong>Current Payment Status:</strong> {enrollmentToExpire?.payment_status || 'N/A'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setExpireDialogOpen(false)}
              disabled={isExpiring}
            >
              Cancel
            </Button>
            <Button
              variant="default"
              onClick={confirmExpireEnrollment}
              disabled={isExpiring}
              className="bg-orange-600 hover:bg-orange-700 text-white"
            >
              {isExpiring ? 'Expiring...' : 'Expire Enrollment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default EnrollmentReport;
