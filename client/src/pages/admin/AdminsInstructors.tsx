
import * as React from 'react';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Search, Download, MoreVertical, UserPlus, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { getAccessToken } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';

type Instructor = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  created_at: string;
  contact_number?: string;
};

const AdminsInstructors: React.FC = () => {
  const navigate = useNavigate();
  const { startImpersonation } = useAuth();
  const [loading, setLoading] = useState(true);
  const [adminInstructors, setAdminInstructors] = useState<Instructor[]>([]);
  const [allTrainers, setAllTrainers] = useState<Instructor[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [userToDelete, setUserToDelete] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [pageSize] = useState(10);
  const [hasMore, setHasMore] = useState(false);
  const [fetchedPages, setFetchedPages] = useState<number[]>([]);
  const [isLoadingAllForSearch, setIsLoadingAllForSearch] = useState(false);

  // Form state
  const [formState, setFormState] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    contactNumber: ''
  });

  useEffect(() => {
    fetchInitialData();
  }, []);
  
  useEffect(() => {
    if (!searchQuery) {
      // When not searching, show paginated data
      const startIndex = (currentPage - 1) * pageSize;
      const endIndex = startIndex + pageSize;
      const paginatedTrainers = allTrainers.slice(0, endIndex);
      setAdminInstructors(paginatedTrainers);
    }
  }, [currentPage, allTrainers, searchQuery, pageSize]);

  // Load all pages when searching to ensure full dataset is searchable
  useEffect(() => {
    if (searchQuery && hasMore && !isLoadingAllForSearch) {
      setIsLoadingAllForSearch(true);
      const loadAllPages = async () => {
        try {
          let nextPage = fetchedPages.length > 0 ? Math.max(...fetchedPages) + 1 : 2;
          let lastHasMore = hasMore;
          const maxPages = 200; // safety

          while (lastHasMore && nextPage <= maxPages) {
            const more = await fetchTrainersPage(nextPage);
            lastHasMore = !!more;
            nextPage++;
          }
        } catch (err) {
          console.error('Error loading all trainer pages for search:', err);
        } finally {
          setIsLoadingAllForSearch(false);
        }
      };
      loadAllPages();
    } else if (!searchQuery) {
      setIsLoadingAllForSearch(false);
    }
  }, [searchQuery, hasMore, fetchedPages, isLoadingAllForSearch]);

  const fetchInitialData = async () => {
    try {
      setLoading(true);
      setFetchedPages([]); // Reset fetched pages tracking
      await fetchTrainersPage(1, true); // Reset pagination
    } finally {
      setLoading(false);
    }
  };
  
  const fetchTrainersPage = async (page: number, reset: boolean = false): Promise<boolean> => {
    try {
      setLoading(true);
      
      // Fetch trainers from API
      const url = reset 
        ? `${API_BASE_URL}${API_ENDPOINTS.trainer.getAll}?reset=true`
        : `${API_BASE_URL}${API_ENDPOINTS.trainer.getAll}`;
        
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
        console.error('Error fetching trainers:', errorData);
        toast.error('Could not load trainers');
        return;
      }

      const trainersData = await response.json();
      // Transform trainer data to match expected format
      const trainers = (trainersData.data?.trainers || []).map((trainer: any) => ({
        id: trainer._id,
        first_name: trainer.first_name,
        last_name: trainer.last_name,
        email: trainer.email,
        role: trainer.role,
        created_at: trainer.createdAt || trainer.created_at,
        contact_number: trainer.phone || trainer.contact_number
      }));

      // Update trainers list
      if (page === 1 || reset) {
        setAllTrainers(trainers);
        setFetchedPages([1]);
      } else {
        setAllTrainers(prev => [...prev, ...trainers]);
        setFetchedPages(prev => [...prev, page]);
      }
      
      // Check if there are more trainers based on response
      const hasMoreData = trainers.length === pageSize;
      setHasMore(hasMoreData);
      
      // Calculate total pages based on whether we have more data
      if (page === 1) {
        setTotalPages(trainers.length < pageSize ? 1 : 2);
      } else if (trainers.length < pageSize) {
        setTotalPages(page);
      } else {
        setTotalPages(page + 1);
      }

      return hasMoreData;
      
    } catch (error) {
      console.error('Error:', error);
      toast.error('An unexpected error occurred');
    } finally {
      setLoading(false);
      return false;
    }
  };
  
  // Handle page change
  const handlePageChange = async (page: number) => {
    if (page === currentPage) return;
    
    // For token-based pagination, we need to fetch sequentially
    if (page > currentPage) {
      // Going forward - fetch next pages sequentially
      for (let p = currentPage + 1; p <= page; p++) {
        const totalFetched = allTrainers.length;
        const requiredData = p * pageSize;
        
        if (requiredData > totalFetched) {
          await fetchTrainersPage(p);
        }
      }
    } else {
      // Going backward - if we already have the data, just change page
      const requiredData = page * pageSize;
      if (allTrainers.length >= requiredData) {
        // We already have the data, just update current page
        setCurrentPage(page);
        return;
      }
      
      // Otherwise, reset and fetch from beginning
      setAllTrainers([]);
      setFetchedPages([]);
      await fetchTrainersPage(1, true);
      for (let p = 2; p <= page; p++) {
        await fetchTrainersPage(p);
      }
    }
    
    setCurrentPage(page);
  };

  const filteredAdminInstructors = searchQuery 
    ? allTrainers.filter(
        (person) =>
          person.first_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          person.last_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          person.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          person.contact_number?.toLowerCase().includes(searchQuery.toLowerCase())
      ).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    : adminInstructors;

  // Handle form input changes
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormState(prev => ({ ...prev, [name]: value }));
  };

  // Handle select changes
  const handleSelectChange = (name: string, value: string) => {
    setFormState(prev => ({ ...prev, [name]: value }));
  };

  // Handle add user submit
  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      // Always use trainer API
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.trainer.create}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
        },
        credentials: 'include', // This ensures cookies are sent
        body: JSON.stringify({
          first_name: formState.firstName,
          last_name: formState.lastName,
          email: formState.email,
          phone: formState.contactNumber,
          role: 'trainer', // Always set role as trainer
          password: formState.password
        })
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(data.message || 'Error creating trainer');
        return;
      }

      toast.success('Trainer created successfully!');

      // Reset and refresh data
      setCurrentPage(1);
      await fetchInitialData();
      setShowAddDialog(false);
      // Reset form
      setFormState({
        firstName: '',
        lastName: '',
        email: '',
        password: '',
        contactNumber: ''
      });
    } catch (error) {
      console.error('Error creating user:', error);
      toast.error('Error creating user');
    }
  };

  // Handle viewing trainer details
  const handleViewTrainer = (trainer: Instructor) => {
    navigate(`/admin/admins-instructors/${trainer.id}`);
  };

  // Handle "login as trainer" impersonation
  const handleLoginAsTrainer = async (trainer: Instructor) => {
    await startImpersonation(trainer.id);
    // startImpersonation surfaces its own error toast and handles the redirect.
  };


  // Handle delete user
  const handleDeleteUser = (userId: string) => {
    setUserToDelete(userId);
    setShowDeleteDialog(true);
  };

  // Execute delete
  const executeDelete = async () => {
    if (!userToDelete) return;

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

      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.trainer.delete}/${userToDelete}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
        },
        credentials: 'include'
      });

      const data = await response.json();

      if (response.ok) {
        toast.success('User deleted successfully');
        setCurrentPage(1);
        await fetchInitialData();
      } else {
        console.error('Error deleting user:', data);
        toast.error(data.message || 'Failed to delete user');
      }
    } catch (error) {
      console.error('Unexpected error:', error);
      toast.error('An unexpected error occurred');
    } finally {
      setShowDeleteDialog(false);
      setUserToDelete(null);
    }
  };

  // Export data as CSV
  const exportToCSV = () => {
    const headers = ['Name', 'Email', 'Phone', 'Date Added'];
    // Export all data regardless of pagination
    const allData = searchQuery ? filteredAdminInstructors : allTrainers;
    const data = allData.map(person => ([
      `${person.first_name} ${person.last_name}`,
      person.email,
      person.contact_number || '-',
      new Date(person.created_at).toLocaleDateString()
    ]));
    
    const csvContent = [
      headers.join(','),
      ...data.map(row => row.join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    
    link.setAttribute('href', url);
    link.setAttribute('download', `trainers_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      {/* Header */}
      <div className="mb-2">
        <h1 className="text-2xl font-bold text-gray-900">Trainers</h1>
        <p className="text-gray-500 mt-1 text-base">Create and manage trainers on the platform</p>
      </div>
      
      {/* Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
        <div className="flex items-center gap-2">
          <button className="flex items-center text-blue-600 font-medium px-3 py-2 rounded hover:bg-blue-50 transition">
            Active Users <ChevronDown className="ml-2 h-4 w-4" />
          </button>
          <span className="bg-gray-200 text-gray-700 text-xs px-2 py-0.5 rounded-full font-bold">
            {searchQuery ? filteredAdminInstructors.length : allTrainers.length}
          </span>
        </div>
        
        <div className="flex items-center gap-2 ml-auto">
          <div className="relative">
            <span className="absolute left-3 top-2.5 text-gray-400"><Search className="h-4 w-4" /></span>
            <input
              type="text"
              placeholder="search by Name, Email, Mobile..."
              className="pl-9 pr-4 py-2 rounded-md border border-gray-200 bg-gray-50 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100 min-w-[300px]"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                // Reset page when searching
                if (e.target.value && currentPage !== 1) {
                  setCurrentPage(1);
                }
              }}
            />
          </div>
          
          <button 
            className="flex items-center bg-blue-600 text-white px-4 py-2 rounded-md shadow hover:bg-blue-700 transition ml-2"
            onClick={() => setShowAddDialog(true)}
          >
            <UserPlus className="h-4 w-4 mr-2" /> Add Trainer
          </button>
          
          <button 
            className="flex items-center px-3 py-2 rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 ml-2"
            onClick={exportToCSV}
          >
            <Download className="h-4 w-4 mr-2" /> Export
          </button>
        </div>
      </div>
      
      {/* Table */}
      <div className="bg-white rounded-lg shadow p-0 border border-gray-100">
        <table className="w-full divide-y divide-gray-200 table-fixed">
          <thead className="bg-[#f5f5f5]">
            <tr>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-8">Sr</th>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/6">Name</th>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/5">Email</th>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/6">Phone</th>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/6">Date added</th>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-12">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="px-2 py-4 text-center text-xs text-gray-500">Loading...</td>
              </tr>
            ) : filteredAdminInstructors.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-2 py-4 text-center text-xs text-gray-500">
                  {searchQuery ? "No trainers match your search" : "No trainers found"}
                </td>
              </tr>
            ) : (
              filteredAdminInstructors.map((person, index) => (
                <tr key={person.id} className="border-b hover:bg-gray-50 transition">
                  <td className="px-2 py-2 text-sm text-blue-600 font-semibold">{index + 1}</td>
                  <td className="px-2 py-2 text-sm font-medium text-gray-900 whitespace-nowrap truncate" title={`${person.first_name} ${person.last_name}`}>
                    {person.first_name} {person.last_name}
                  </td>
                  <td className="px-2 py-2 text-sm whitespace-nowrap truncate" title={person.email}>
                    {person.email}
                  </td>
                  <td className="px-2 py-2 text-sm whitespace-nowrap truncate" title={person.contact_number || '-'}>
                    {person.contact_number || '-'}
                  </td>
                  <td className="px-2 py-2 text-sm whitespace-nowrap truncate" title={new Date(person.created_at).toLocaleDateString()}>
                    {new Date(person.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="p-1 rounded hover:bg-gray-100">
                          <MoreVertical className="h-3 w-3 text-gray-500" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <DropdownMenuItem onClick={() => handleViewTrainer(person)}>
                          View Details
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleLoginAsTrainer(person)}>
                          Login as trainer
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleDeleteUser(person.id)} className="text-red-600">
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
      {!searchQuery && (
        <div className="mt-6">
          <div className="text-center text-sm text-gray-600 mb-4">
            <div>
              Showing page {currentPage} of {totalPages || 1}
              {loading && <span className="ml-2">(Loading...)</span>}
            </div>
            <div className="text-xs mt-1">
              {allTrainers.length} trainer{allTrainers.length !== 1 ? 's' : ''} total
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

      {/* Add User Dialog */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Add New Trainer</DialogTitle>
          </DialogHeader>
          
          <form onSubmit={handleAddUser} className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="firstName">First Name</Label>
                <Input 
                  id="firstName"
                  name="firstName"
                  value={formState.firstName}
                  onChange={handleInputChange}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastName">Last Name</Label>
                <Input 
                  id="lastName"
                  name="lastName"
                  value={formState.lastName}
                  onChange={handleInputChange}
                  required
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input 
                id="email"
                name="email"
                type="email"
                value={formState.email}
                onChange={handleInputChange}
                required
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input 
                id="password"
                name="password"
                type="password"
                value={formState.password}
                onChange={handleInputChange}
                required
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="contactNumber">Contact Number</Label>
              <Input 
                id="contactNumber"
                name="contactNumber"
                value={formState.contactNumber}
                onChange={handleInputChange}
              />
            </div>
            
            
            <DialogFooter className="pt-4">
              <Button variant="outline" type="button" onClick={() => setShowAddDialog(false)}>Cancel</Button>
              <Button type="submit">Add Trainer</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete User</DialogTitle>
          </DialogHeader>
          <p className="py-4">Are you sure you want to delete this user? This action cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>Cancel</Button>
            <Button variant="destructive" onClick={executeDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminsInstructors;
