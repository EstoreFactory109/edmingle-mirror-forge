
import { useState, useEffect } from 'react';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { User } from '@/types/user';
import { ExtendedUser } from '@/store/slices/usersSlice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchUsersPage, setCurrentPage, setUsers, clearUsers, markDataAsStale } from '@/store/slices/usersSlice';

interface UsersListProps {
  // No props needed since actions are removed
}

export const UsersList = ({}: UsersListProps) => {
  const dispatch = useAppDispatch();
  const usersState = useAppSelector((state) => state.users);
  
  // Debug logging
  console.log('UsersList - usersState:', usersState);
  
  // Defensive programming - handle potential undefined state
  const { 
    users = [], 
    allUsers = [], 
    loading = false, 
    error = null, 
    currentPage = 1, 
    totalPages = 1, 
    hasMore = false, 
    fetchedPages = [], 
    lastFetchTime = null, 
    isDataStale = false 
  } = usersState || {};
  
  const [searchTerm, setSearchTerm] = useState('');
  const [pageSize] = useState(10);
  const [isLoadingAllForSearch, setIsLoadingAllForSearch] = useState(false);

  useEffect(() => {
    // Check if we have data in Redux and if it's not stale
    const shouldFetchData = allUsers.length === 0 || isDataStale;
    
    console.log('UsersList - shouldFetchData:', shouldFetchData, 'allUsers.length:', allUsers.length, 'isDataStale:', isDataStale);
    
    if (shouldFetchData) {
      console.log('UsersList - fetching initial data');
      fetchInitialData();
    }
  }, [allUsers.length, isDataStale]);
  
  useEffect(() => {
    if (!searchTerm) {
      // When not searching, show paginated data
      const startIndex = (currentPage - 1) * pageSize;
      const endIndex = startIndex + pageSize;
      const paginatedUsers = allUsers.slice(0, endIndex);
      dispatch(setUsers(paginatedUsers));
    }
  }, [currentPage, allUsers, searchTerm, pageSize, dispatch]);

  // Load all pages when user starts searching
  useEffect(() => {
    if (searchTerm && hasMore && !isLoadingAllForSearch && !loading) {
      setIsLoadingAllForSearch(true);
      // Load all remaining pages for search
      const loadAllPages = async () => {
        try {
          let nextPage = fetchedPages.length > 0 ? Math.max(...fetchedPages) + 1 : 2;
          const maxPages = 100; // Safety limit
          let lastHasMore: boolean = hasMore;
          
          // Load pages until we don't have more or hit the limit
          while (lastHasMore && nextPage <= maxPages) {
            if (!fetchedPages.includes(nextPage)) {
              const result = await dispatch(fetchUsersPage({ page: nextPage, reset: false }));
              // Wait for state to update
              await new Promise(resolve => setTimeout(resolve, 400));
              
              // Check the result to see if we got more data
              if (result.type === 'users/fetchUsersPage/fulfilled') {
                const payload = result.payload as { users: ExtendedUser[]; hasMore: boolean; page: number; reset: boolean; nextToken: string | null };
                lastHasMore = payload.hasMore;
              } else {
                // If rejected, stop loading
                lastHasMore = false;
                break;
              }
            }
            nextPage++;
          }
        } catch (error) {
          console.error('Error loading all pages for search:', error);
        } finally {
          setIsLoadingAllForSearch(false);
        }
      };
      loadAllPages();
    } else if (!searchTerm) {
      setIsLoadingAllForSearch(false);
    }
  }, [searchTerm]);

  const fetchInitialData = async () => {
    try {
      console.log('UsersList - dispatching fetchUsersPage');
      dispatch(fetchUsersPage({ page: 1, reset: true }));
    } catch (error) {
      console.error('UsersList - error in fetchInitialData:', error);
    }
  };
  
  const fetchUsersPageData = async (page: number, reset: boolean = false) => {
    dispatch(fetchUsersPage({ page, reset }));
  };

  const filteredUsers = searchTerm 
    ? allUsers.filter(
        user =>
          user.first_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          user.last_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
          user.role.toLowerCase().includes(searchTerm.toLowerCase())
      )
    : users;
  
  const handlePageChange = async (newPage: number) => {
    if (newPage < 1 || newPage > totalPages || loading) return;
    
    // For backward navigation, check if we already have the data
    if (newPage < currentPage && fetchedPages.includes(newPage)) {
      dispatch(setCurrentPage(newPage));
      return;
    }
    
    // For forward navigation or unfetched pages
    if (newPage > currentPage) {
      // Fetch all intermediate pages if needed
      for (let i = currentPage + 1; i <= newPage; i++) {
        if (!fetchedPages.includes(i) && hasMore) {
          await fetchUsersPageData(i);
        }
      }
    }
    
    dispatch(setCurrentPage(newPage));
  };

  // Show error if there's one
  useEffect(() => {
    if (error) {
      toast.error(error);
    }
  }, [error]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Input
          placeholder="Search users..."
          value={searchTerm}
          onChange={e => {
            setSearchTerm(e.target.value);
            // Reset page when searching
            if (e.target.value && currentPage !== 1) {
              dispatch(setCurrentPage(1));
            }
          }}
          className="max-w-md"
        />
        
        {/* Refresh button when data is stale */}
        {isDataStale && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              dispatch(markDataAsStale());
              fetchInitialData();
            }}
            className="text-xs"
          >
            Refresh Data
          </Button>
        )}
      </div>

      <div className="bg-white rounded-lg shadow border border-gray-100">
        <table className="w-full divide-y divide-gray-200 table-fixed">
          <thead className="bg-[#f5f5f5]">
            <tr>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/6">Name</th>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/5">Email</th>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/6">Phone</th>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/6">Role</th>
              <th className="px-2 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/6">Created At</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-2 py-2 text-center text-gray-500 text-sm">
                  Loading...
                </td>
              </tr>
            ) : filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-2 py-2 text-center text-gray-500 text-sm">
                  No users found
                </td>
              </tr>
            ) : (
              filteredUsers.map(user => (
                <tr key={user.id} className="hover:bg-gray-50">
                  <td className="px-2 py-2 text-sm whitespace-nowrap truncate" title={`${user.first_name} ${user.last_name}`}>
                    {user.first_name} {user.last_name}
                  </td>
                  <td className="px-2 py-2 text-sm whitespace-nowrap truncate" title={user.email}>
                    {user.email}
                  </td>
                  <td className="px-2 py-2 text-sm whitespace-nowrap truncate" title={user.phone}>
                    {user.phone}
                  </td>
                  <td className="px-2 py-2 text-sm whitespace-nowrap">
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-xs font-medium capitalize
                      ${user.role === 'admin' ? 'bg-purple-100 text-purple-800' : 
                        user.role === 'trainer' ? 'bg-blue-100 text-blue-800' : 
                        'bg-green-100 text-green-800'}`}>
                      {user.role}
                    </span>
                  </td>
                  <td className="px-2 py-2 text-sm whitespace-nowrap truncate" title={new Date(user.created_at).toLocaleDateString()}>
                    {new Date(user.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      
      {/* Pagination */}
      {!searchTerm && (
        <div className="flex items-center justify-between px-4 py-3 bg-white border-t border-gray-200">
          <div className="flex items-center text-sm text-gray-700">
            <span className="mr-2">Showing page {currentPage} of {totalPages}</span>
            <span className="text-gray-500">({allUsers.length} users)</span>
          </div>
          
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1 || loading}
              className="text-xs px-2 py-1"
            >
              Previous
            </Button>
            
            <div className="flex items-center space-x-1">
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                const pageNum = i + 1;
                return (
                  <Button
                    key={pageNum}
                    variant={currentPage === pageNum ? "default" : "outline"}
                    size="sm"
                    onClick={() => handlePageChange(pageNum)}
                    disabled={loading}
                    className="text-xs px-2 py-1 w-8 h-8"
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
              className="text-xs px-2 py-1"
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
