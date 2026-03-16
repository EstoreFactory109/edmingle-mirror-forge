import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { User } from '@/types/user';
import { setNextToken } from './nextTokenSlice';
import { AppDispatch, RootState } from '../store';

export interface ExtendedUser extends User {
  phone?: string;
  status?: string;
}

interface UsersState {
  users: ExtendedUser[];
  allUsers: ExtendedUser[];
  loading: boolean;
  error: string | null;
  currentPage: number;
  totalPages: number;
  hasMore: boolean;
  fetchedPages: number[];
  lastFetchTime: number | null;
  isDataStale: boolean;
}

const initialState: UsersState = {
  users: [],
  allUsers: [],
  loading: false,
  error: null,
  currentPage: 1,
  totalPages: 1,
  hasMore: false,
  fetchedPages: [],
  lastFetchTime: null,
  isDataStale: false,
};

// Async thunk for fetching users
export const fetchUsersPage = createAsyncThunk<
  { users: ExtendedUser[]; hasMore: boolean; page: number; reset: boolean; nextToken: string | null },
  { page: number; reset?: boolean },
  { state: RootState; dispatch: AppDispatch }
>(
  'users/fetchUsersPage',
  async ({ page, reset = false }, { rejectWithValue, getState, dispatch }) => {
    console.log('fetchUsersPage - starting with page:', page, 'reset:', reset);
    
    try {
      // Get nextToken from Redux state
      const state = getState();
      const nextToken = state.nextToken.users;
      
      // Build URL with query params
      // Handle both relative and absolute URLs
      const baseUrl = `${API_BASE_URL}${API_ENDPOINTS.common.getAllUsers}`;
      let url: string;
      
      if (API_BASE_URL.startsWith('http://') || API_BASE_URL.startsWith('https://')) {
        // Absolute URL - use URL constructor
        const urlObj = new URL(baseUrl);
        if (reset) {
          urlObj.searchParams.append('reset', 'true');
        } else if (nextToken) {
          urlObj.searchParams.append('nextToken', nextToken);
        }
        url = urlObj.toString();
      } else {
        // Relative URL - use string concatenation
        const params = new URLSearchParams();
        if (reset) {
          params.append('reset', 'true');
        } else if (nextToken) {
          params.append('nextToken', nextToken);
        }
        const queryString = params.toString();
        url = queryString ? `${baseUrl}?${queryString}` : baseUrl;
      }
        
      console.log('fetchUsersPage - URL:', url);

      const token = state.user.user?.accessToken;
        
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include'
      });

      console.log('fetchUsersPage - response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('fetchUsersPage - error response:', errorData);
        if (response.status === 401) {
          throw new Error('Authentication required. Please log in again.');
        }
        throw new Error(errorData.message || 'Could not load users');
      }

      const usersData = await response.json();
      console.log('fetchUsersPage - usersData:', usersData);
      
      // Extract nextToken from response
      const responseNextToken = usersData.data?.nextToken || null;
      
      // Store the next token in Redux
      dispatch(setNextToken({ type: 'users', token: responseNextToken }));
      
      // Transform user data to match expected format
      const users = (usersData.data?.users || []).map((user: any) => ({
        id: user._id,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email || '',
        role: user.role,
        created_at: user.createdAt || user.created_at || new Date().toISOString(),
        phone: user.phone || '',
        status: user.status
      }));
      
      console.log('fetchUsersPage - transformed users:', users);
      
      return {
        users,
        hasMore: usersData.data?.hasMore || false,
        page,
        reset,
        nextToken: responseNextToken
      };
    } catch (error: any) {
      console.error('fetchUsersPage - error:', error);
      return rejectWithValue(error.message);
    }
  }
);

const usersSlice = createSlice({
  name: 'users',
  initialState,
  reducers: {
    setCurrentPage: (state, action: PayloadAction<number>) => {
      state.currentPage = action.payload;
    },
    setUsers: (state, action: PayloadAction<User[]>) => {
      state.users = action.payload;
    },
    clearUsers: (state) => {
      state.users = [];
      state.allUsers = [];
      state.currentPage = 1;
      state.totalPages = 1;
      state.hasMore = false;
      state.fetchedPages = [];
      state.lastFetchTime = null;
      state.isDataStale = false;
    },
    markDataAsStale: (state) => {
      state.isDataStale = true;
    },
    resetPagination: (state) => {
      state.currentPage = 1;
      state.fetchedPages = [];
      state.allUsers = [];
      state.users = [];
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchUsersPage.pending, (state) => {
        console.log('fetchUsersPage - pending');
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchUsersPage.fulfilled, (state, action) => {
        console.log('fetchUsersPage - fulfilled with payload:', action.payload);
        state.loading = false;
        state.error = null;
        state.lastFetchTime = Date.now();
        state.isDataStale = false;
        
        const { users, hasMore, page, reset } = action.payload;
        
        if (reset) {
          state.allUsers = users;
          state.fetchedPages = [1];
        } else {
          state.allUsers = [...state.allUsers, ...users];
          state.fetchedPages = [...state.fetchedPages, page];
        }
        
        state.hasMore = hasMore;
        
        // Calculate total pages based on hasMore
        if (!hasMore) {
          state.totalPages = page;
        } else {
          state.totalPages = page + 1;
        }
        
        // Update current page users
        const startIndex = (state.currentPage - 1) * 10;
        const endIndex = startIndex + 10;
        state.users = state.allUsers.slice(0, endIndex);
        
        console.log('fetchUsersPage - state updated:', {
          allUsers: state.allUsers.length,
          users: state.users.length,
          currentPage: state.currentPage,
          totalPages: state.totalPages
        });
      })
      .addCase(fetchUsersPage.rejected, (state, action) => {
        console.log('fetchUsersPage - rejected with payload:', action.payload);
        state.loading = false;
        state.error = action.payload as string;
      });
  },
});

export const { setCurrentPage, setUsers, clearUsers, markDataAsStale, resetPagination } = usersSlice.actions;
export default usersSlice.reducer;
