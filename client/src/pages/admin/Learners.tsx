
import * as React from 'react';
import { useState, useEffect } from 'react';
import { ChevronDown, Search, Download, Filter, MoreVertical, Trash2, UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';

interface Learner {
  id: string;
  name: string;
  first_name: string;
  last_name: string;
  email: string;
  contact: string;
  date: string;
  status: string;
  regNo: string;
}

const Learners: React.FC = () => {
  const navigate = useNavigate();
  const { startImpersonation } = useAuth();
  const [selectAll, setSelectAll] = useState(false);
  const [selected, setSelected] = useState<{[key: string]: boolean}>({});
  const [learners, setLearners] = useState<Learner[]>([]);
  const [allLearners, setAllLearners] = useState<Learner[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [learnerToDelete, setLearnerToDelete] = useState<string | null>(null);
  const [bulkAction, setBulkAction] = useState<string | null>(null);
  const [showBulkDeleteDialog, setShowBulkDeleteDialog] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [pageSize] = useState(10);
  const [hasMore, setHasMore] = useState(false);
  const [fetchedPages, setFetchedPages] = useState<number[]>([]);
  const [isLoadingAllForSearch, setIsLoadingAllForSearch] = useState(false);
  const [nextToken, setNextToken] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<Learner[]>([]);
  const [isSearchingDatabase, setIsSearchingDatabase] = useState(false);
  const [hasSearchedDatabase, setHasSearchedDatabase] = useState(false);

  // Fetch learners from the database
  useEffect(() => {
    fetchInitialData();
  }, []);
  
  useEffect(() => {
    if (!searchTerm) {
      // When not searching, show paginated data
      const startIndex = (currentPage - 1) * pageSize;
      const endIndex = startIndex + pageSize;
      const paginatedLearners = allLearners.slice(0, endIndex);
      setLearners(paginatedLearners);
    }
  }, [currentPage, allLearners, searchTerm, pageSize]);

  // Search function that first checks local data, then queries database
  const searchDatabase = async (query: string) => {
    if (!query || query.trim().length === 0) return;
    
    setIsSearchingDatabase(true);
    try {
      const url = `${API_BASE_URL}${API_ENDPOINTS.student.search}?q=${encodeURIComponent(query.trim())}`;
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        credentials: 'include'
      });

      if (!response.ok) {
        console.error('Error searching learners in database');
        return;
      }

      const data = await response.json();
      const students = (data.data?.students || []).map((student: any) => ({
        id: student._id,
        name: `${student.first_name} ${student.last_name}`,
        first_name: student.first_name,
        last_name: student.last_name,
        email: student.email || '',
        contact: student.phone || '',
        date: new Date(student.created_at || student.createdAt || Date.now()).toLocaleString('en-US', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        status: student.status || 'Not-Enrolled',
        regNo: student._id.substring(0, 8),
      }));
      
      setSearchResults(students);
      setHasSearchedDatabase(true);
    } catch (error) {
      console.error('Error searching database:', error);
    } finally {
      setIsSearchingDatabase(false);
    }
  };

  // Debounced database search
  useEffect(() => {
    if (!searchTerm) {
      setSearchResults([]);
      setHasSearchedDatabase(false);
      setIsLoadingAllForSearch(false);
      return;
    }

    // First, check local data
    const localResults = allLearners.filter(
      learner => 
        learner.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        learner.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        learner.contact.toLowerCase().includes(searchTerm.toLowerCase())
    );

    // If we found results locally, no need to search database
    if (localResults.length > 0) {
      setSearchResults([]);
      setHasSearchedDatabase(false);
      return;
    }

    // If no local results, search database after a debounce
    const timeoutId = setTimeout(() => {
      searchDatabase(searchTerm);
    }, 500); // 500ms debounce

    return () => clearTimeout(timeoutId);
  }, [searchTerm, allLearners]);

  const fetchInitialData = async () => {
    try {
      setLoading(true);
      setFetchedPages([]); // Reset fetched pages tracking
      setNextToken(null); // Reset the token
      await fetchLearnersPage(1, true); // Reset pagination
    } finally {
      setLoading(false);
    }
  };
  
  const fetchLearnersPage = async (page: number, reset: boolean = false): Promise<boolean> => {
    try {
      setLoading(true);
      
      // Build URL with proper pagination parameters
      let url: string;
      if (reset) {
        url = `${API_BASE_URL}${API_ENDPOINTS.student.getAll}?reset=true`;
        setNextToken(null); // Reset the token when resetting
      } else if (nextToken) {
        url = `${API_BASE_URL}${API_ENDPOINTS.student.getAll}?nextToken=${nextToken}`;
      } else if (page > 1 && !nextToken) {
        // If we're trying to fetch page > 1 but don't have a nextToken, we can't proceed
        console.log('No nextToken available for page:', page);
        setLoading(false);
        return false;
      } else {
        // First page without reset - this shouldn't happen in normal flow
        url = `${API_BASE_URL}${API_ENDPOINTS.student.getAll}?reset=true`;
      }
        
      console.log('Fetching from URL:', url);
      console.log('Using nextToken:', nextToken);
        
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Error fetching learners:', errorData);
        
        if (response.status === 401) {
          toast.error('Authentication required. Please log in again.');
          // Redirect to login or handle authentication
          navigate('/auth/login');
          return false;
        }
        
        toast.error('Could not load learners');
        // Set empty data to show the table structure
        setAllLearners([]);
        setLearners([]);
        return false;
      }

      const learnersData = await response.json();
      console.log('API Response:', learnersData);
      
      // Extract nextToken from response
      const responseNextToken = learnersData.data?.nextToken || null;
      setNextToken(responseNextToken);
      
      // Transform learner data to match expected format
      const learners = (learnersData.data?.students || []).map((student: any) => ({
        id: student._id,
        name: `${student.first_name} ${student.last_name}`,
        first_name: student.first_name,
        last_name: student.last_name,
        email: student.email || '',
        contact: student.phone || '',
        date: new Date(student.created_at || student.createdAt || Date.now()).toLocaleString('en-US', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        status: student.status || 'Not-Enrolled',
        regNo: student._id.substring(0, 8),
      }));
      
      const hasMoreData = !!responseNextToken;
      
      if (reset) {
        setAllLearners(learners);
        setFetchedPages([1]);
      } else {
        setAllLearners(prev => [...prev, ...learners]);
        setFetchedPages(prev => [...prev, page]);
      }
      
      // If no learners found, show a message
      if (learners.length === 0 && reset) {
        console.log('No learners found in database');
      }
      
      setHasMore(hasMoreData);
      
      // Update total pages dynamically based on current data
      const currentTotalItems = reset ? learners.length : allLearners.length + learners.length;
      const estimatedPages = Math.ceil(currentTotalItems / pageSize);
      
      if (!hasMoreData) {
        // We've reached the end, set exact total pages
        setTotalPages(Math.max(page, estimatedPages));
      } else {
        // There's more data, show at least one more page
        setTotalPages(Math.max(page + 1, estimatedPages + 1));
      }
      
      return hasMoreData;
    } catch (error) {
      console.error('Unexpected error:', error);
      toast.error('An unexpected error occurred');
      // Set empty data to show the table structure
      setAllLearners([]);
      setLearners([]);
      return false;
    } finally {
      setLoading(false);
    }
  };

  // Filter learners based on search term
  // First check local data, then use database search results
  const filteredLearners = React.useMemo(() => {
    if (!searchTerm) {
      return learners;
    }

    // Search in local data first
    const localResults = allLearners.filter(
      learner => 
        learner.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        learner.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        learner.contact.toLowerCase().includes(searchTerm.toLowerCase())
    );

    // If we have local results, return them
    if (localResults.length > 0) {
      return localResults;
    }

    // If no local results and we've searched the database, return database results
    if (hasSearchedDatabase && searchResults.length > 0) {
      return searchResults;
    }

    // If no results from either source
    return [];
  }, [searchTerm, learners, allLearners, hasSearchedDatabase, searchResults]);

  // Handle bulk selection
  React.useEffect(() => {
    if (selectAll) {
      const all = {};
      learners.forEach(l => { all[l.id] = true; });
      setSelected(all);
    } else {
      setSelected({});
    }
  }, [selectAll, learners]);
  
  const handlePageChange = async (newPage: number) => {
    if (newPage < 1 || loading) return;
    
    // For backward navigation, check if we already have the data
    if (newPage < currentPage) {
      // Calculate if we have enough data for this page
      const requiredData = newPage * pageSize;
      if (allLearners.length >= requiredData) {
        setCurrentPage(newPage);
        return;
      }
    }
    
    // For forward navigation
    if (newPage > currentPage) {
      // Check if we need to fetch more data
      const requiredData = newPage * pageSize;
      const currentData = allLearners.length;
      
      if (requiredData > currentData && hasMore) {
        // We need to fetch more pages
        const pagesToFetch = Math.ceil((requiredData - currentData) / pageSize);
        for (let i = 0; i < pagesToFetch; i++) {
          if (hasMore) {
            const hasMoreData = await fetchLearnersPage(fetchedPages.length + 1);
            if (!hasMoreData) break;
          }
        }
      }
    }
    
    setCurrentPage(newPage);
  };

  // Handle bulk actions
  const handleBulkAction = (action: string) => {
    setBulkAction(action);
    if (action === 'delete') {
      setShowBulkDeleteDialog(true);
    }
  };

  // Execute bulk delete
  const executeBulkDelete = async () => {
    const selectedIds = Object.keys(selected).filter(id => selected[id]);
    if (selectedIds.length === 0) {
      toast('No learners selected');
      setShowBulkDeleteDialog(false);
      return;
    }

    try {
      // Get token from localStorage
      const storedUser = localStorage.getItem('user');
      let token = null;
      
      if (storedUser) {
        try {
          const userData = JSON.parse(storedUser);
          token = userData.accessToken;
        } catch (error) {
          console.error('Error parsing stored user data:', error);
        }
      }

      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.student.deleteBulk}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include',
        body: JSON.stringify({ studentIds: selectedIds })
      });

      const data = await response.json();

      if (response.ok) {
        toast(`Successfully deleted ${selectedIds.length} learners`);
        setCurrentPage(1);
        await fetchInitialData();
        setSelected({});
        setSelectAll(false);
      } else {
        console.error('Error deleting learners:', data);
        toast(data.message || 'Failed to delete learners');
      }
    } catch (error) {
      console.error('Unexpected error:', error);
      toast('An unexpected error occurred');
    } finally {
      setShowBulkDeleteDialog(false);
    }
  };

  // Handle viewing learner details
  const handleLoginAsLearner = async (learner: Learner) => {
    const ok = await startImpersonation(learner.id);
    if (!ok) {
      // startImpersonation surfaces its own error toast; nothing else to do here.
      return;
    }
  };

  const handleViewLearner = (learner: Learner) => {
    navigate(`/admin/learners/${learner.id}`);
  };


  // Handle deleting a single learner
  const handleDeleteLearner = (id: string) => {
    setLearnerToDelete(id);
    setShowDeleteDialog(true);
  };

  // Execute delete for a single learner
  const executeDelete = async () => {
    if (!learnerToDelete) return;

    try {
      // Get token from localStorage
      const storedUser = localStorage.getItem('user');
      let token = null;
      
      if (storedUser) {
        try {
          const userData = JSON.parse(storedUser);
          token = userData.accessToken;
        } catch (error) {
          console.error('Error parsing stored user data:', error);
        }
      }

      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.student.delete}/${learnerToDelete}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include'
      });

      const data = await response.json();

      if (response.ok) {
        toast('Learner deleted successfully');
        setCurrentPage(1);
        await fetchInitialData();
      } else {
        console.error('Error deleting learner:', data);
        toast(data.message || 'Failed to delete learner');
      }
    } catch (error) {
      console.error('Unexpected error:', error);
      toast('An unexpected error occurred');
    } finally {
      setShowDeleteDialog(false);
      setLearnerToDelete(null);
    }
  };

  // Export learners data as CSV
  const exportToCSV = () => {
    const headers = ['Name', 'Email', 'Phone', 'Date Added', 'Status'];
    const data = filteredLearners.map(l => ([
      l.name,
      l.email,
      l.contact || '-',
      l.date,
      l.status
    ]));
    
    const csvContent = [
      headers.join(','),
      ...data.map(row => row.join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    
    link.setAttribute('href', url);
    link.setAttribute('download', `learners_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Learners</h1>
        <p className="text-gray-500 mt-1">Create and manage learners for your branches.</p>
      </div>
      
      {/* Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
        <div className="flex items-center gap-2">
          <button className="flex items-center text-blue-600 font-medium px-3 py-2 rounded hover:bg-blue-50 transition">
            All Learners <ChevronDown className="ml-2 h-4 w-4" />
          </button>
          <span className="bg-gray-200 text-gray-700 text-xs px-2 py-0.5 rounded-full font-bold">{filteredLearners.length}</span>
          {searchTerm && hasSearchedDatabase && searchResults.length > 0 && (
            <span className="bg-blue-100 text-blue-700 text-xs px-2 py-0.5 rounded-full font-medium">
              From database search
            </span>
          )}
          {isSearchingDatabase && (
            <span className="text-gray-500 text-xs">Searching...</span>
          )}
        </div>
        
        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <Button 
            onClick={() => navigate('/admin/learners/add')}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white"
          >
            <UserPlus className="h-4 w-4" />
            Add User
          </Button>
          <div className="relative">
            <span className="absolute left-3 top-2.5 text-gray-400"><Search className="h-4 w-4" /></span>
            <input
              type="text"
              placeholder="Search by Name, Email, Mobile..."
              className="pl-9 pr-4 py-2 rounded-md border border-gray-200 bg-gray-50 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100 min-w-[200px]"
              value={searchTerm}
              onChange={e => {
                setSearchTerm(e.target.value);
                // Reset page when searching
                if (e.target.value && currentPage !== 1) {
                  setCurrentPage(1);
                }
              }}
            />
          </div>
          
          <div className="relative">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center px-3 py-2 rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50">
                  Bulk Actions <ChevronDown className="h-4 w-4 ml-2" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => handleBulkAction('delete')}>Delete Selected</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          
          
          <button 
            className="flex items-center px-3 py-2 rounded-md border border-gray-200 bg-white text-blue-600 hover:bg-blue-50"
            onClick={exportToCSV}
          >
            <Download className="h-4 w-4 mr-2" /> Export
          </button>
          
          <button className="flex items-center px-3 py-2 rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50">
            <Filter className="h-4 w-4 mr-2" /> Filters
          </button>
        </div>
      </div>
      
      {/* Table */}
      <div className="bg-white rounded-lg shadow p-0 border border-gray-100">
        <table className="w-full divide-y divide-gray-200 table-fixed">
          <thead className="bg-[#f5f5f5]">
            <tr>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-8">
                <input
                  type="checkbox"
                  checked={selectAll}
                  onChange={e => setSelectAll(e.target.checked)}
                  className="accent-blue-600 w-3 h-3 rounded"
                />
              </th>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/6">Name</th>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/5">Email</th>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/6">Phone</th>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/6">Date</th>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/6">Status</th>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-12">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading || isSearchingDatabase ? (
              <tr>
                <td colSpan={7} className="px-2 py-4 text-center text-xs text-gray-500">
                  {isSearchingDatabase ? 'Searching database...' : 'Loading learners...'}
                </td>
              </tr>
            ) : filteredLearners.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-2 py-4 text-center text-xs text-gray-500">
                  {searchTerm 
                    ? (hasSearchedDatabase 
                        ? 'No learners match your search in current page or database.' 
                        : 'No learners match your search in current page. Searching database...')
                    : 'No learners found. Add some learners to get started.'}
                </td>
              </tr>
            ) : (
              filteredLearners.map(l => (
                <tr key={l.id} className="border-b hover:bg-gray-50 transition">
                  <td className="px-2 py-2">
                    <input
                      type="checkbox"
                      checked={!!selected[l.id]}
                      onChange={e => setSelected(s => ({ ...s, [l.id]: e.target.checked }))}
                      className="accent-blue-600 w-3 h-3 rounded"
                    />
                  </td>
                  <td className="px-2 py-2 text-sm font-medium text-gray-900 whitespace-nowrap truncate" title={l.name}>{l.name}</td>
                  <td className="px-2 py-2 text-sm whitespace-nowrap truncate" title={l.email}>{l.email}</td>
                  <td className="px-2 py-2 text-sm whitespace-nowrap truncate" title={l.contact || '-'}>{l.contact || '-'}</td>
                  <td className="px-2 py-2 text-sm whitespace-nowrap truncate" title={l.date}>{l.date}</td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    <span className={`text-xs px-2 py-1 rounded-full font-bold ${
                      l.status === 'Enrolled' ? 'bg-green-100 text-green-600' : 
                      l.status === 'Not-Enrolled' ? 'bg-gray-100 text-gray-600' : 
                      'bg-blue-100 text-blue-600'
                    }`}>
                      {l.status}
                    </span>
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="p-1 rounded hover:bg-gray-100">
                          <MoreVertical className="h-3 w-3 text-gray-500" />
                        </button>
                      </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onClick={() => handleViewLearner(l)}>
                    View Details
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleLoginAsLearner(l)}>
                    Login as user
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleDeleteLearner(l.id)} className="text-red-600">
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      
      {/* Pagination */}
      {!searchTerm && (
        <div className="mt-6">
          <div className="text-center text-sm text-gray-600 mb-4">
            <div>
              Showing page {currentPage} of {totalPages || 1}
              {loading && <span className="ml-2">(Loading...)</span>}
            </div>
            <div className="text-xs mt-1">
              {allLearners.length} learner{allLearners.length !== 1 ? 's' : ''} total
            </div>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-center space-x-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1 || loading}
            >
              Previous
            </Button>
            
            {/* Page numbers */}
            <div className="flex items-center space-x-1">
              {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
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
                
                if (pageNum < 1 || pageNum > totalPages) return null;
                
                return (
                  <Button
                    key={pageNum}
                    variant={currentPage === pageNum ? "default" : "outline"}
                    size="sm"
                    onClick={() => handlePageChange(pageNum)}
                    disabled={loading}
                    className="w-10"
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
              disabled={currentPage === totalPages || loading}
            >
              Next
            </Button>
          </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Learner</DialogTitle>
          </DialogHeader>
          <p className="py-4">Are you sure you want to delete this learner? This action cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>Cancel</Button>
            <Button variant="destructive" onClick={executeDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Delete Confirmation Dialog */}
      <Dialog open={showBulkDeleteDialog} onOpenChange={setShowBulkDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Selected Learners</DialogTitle>
          </DialogHeader>
          <p className="py-4">
            Are you sure you want to delete {Object.values(selected).filter(Boolean).length} selected learners? 
            This action cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBulkDeleteDialog(false)}>Cancel</Button>
            <Button variant="destructive" onClick={executeBulkDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Learners;
