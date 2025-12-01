import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { RootState, AppDispatch } from '../store';
import { filterCoursesByRole } from '@/utils/courseFilters';
import { setNextToken } from './nextTokenSlice';

export interface Pricing {
  _id?: string;
  duration: number; // 1-12 months
  amount: number;
}

export interface Course {
  _id: string;
  title: string;
  description: string;
  image_url?: string;
  is_published: boolean;
  duration_hours?: number;
  category?: string | {
    _id: string;
    name: string;
  };
  price?: Pricing[];
  who_is_suitable_for?: string;
  program_structure?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface CoursesState {
  courses: Course[];
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  currentPage: number;
  totalPages: number;
}

const initialState: CoursesState = {
  courses: [],
  loading: false,
  error: null,
  hasMore: true,
  currentPage: 1,
  totalPages: 1,
};

// Async thunks
export const fetchCoursesPage = createAsyncThunk<
  { courses: Course[]; hasMore: boolean; page: number; totalPages: number },
  { page: number; reset?: boolean },
  { state: RootState; dispatch: AppDispatch }
>(
  'courses/fetchCoursesPage',
  async ({ page, reset = false }, { rejectWithValue, getState, dispatch }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      const nextToken = state.nextToken.courses;
      
      // Build headers - Authorization is optional since API supports optional auth
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      
      // Only add Authorization header if token exists
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      // Build URL with nextToken (not page number)
      let urlString = `${API_BASE_URL}${API_ENDPOINTS.course.getAll}`;
      if (reset) {
        // Clear token on reset
        dispatch(setNextToken({ type: 'courses', token: null }));
      } else if (nextToken) {
        const separator = urlString.includes('?') ? '&' : '?';
        urlString += `${separator}nextToken=${encodeURIComponent(nextToken)}`;
      }
      
      const response = await fetch(urlString, {
        headers,
        credentials: 'include',
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(`Failed to fetch courses: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      const rawCourses = data.data?.courses || data.data || [];
      const responseNextToken = data.data?.nextToken || null;
      
      // Store next token
      dispatch(setNextToken({ type: 'courses', token: responseNextToken }));
      
      // Apply frontend filtering based on user role
      const userRole = state.user.user?.role;
      const filteredCourses = filterCoursesByRole(rawCourses, userRole);
      
      return {
        courses: filteredCourses,
        hasMore: responseNextToken !== null && rawCourses.length > 0,
        page: page,
        totalPages: 1, // Not using page-based pagination anymore
      };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const fetchAllCourses = createAsyncThunk<
  Course[],
  void,
  { state: RootState; dispatch: AppDispatch }
>(
  'courses/fetchAll',
  async (_, { rejectWithValue, getState, dispatch }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      const userRole = state.user.user?.role;
      const isAdmin = userRole === 'admin';
      
      // Build headers - Authorization is optional since API supports optional auth
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      
      // Only add Authorization header if token exists
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      // For admins, load all courses by fetching all pages
      // For non-admins, just load the first page
      let allCourses: any[] = [];
      let currentToken: string | null = null;
      let hasMore = true;
      let pageCount = 0;
      const maxPages = 100; // Safety limit
      
      // Clear nextToken to start from beginning
      dispatch(setNextToken({ type: 'courses', token: null }));
      
      // Fetch all pages for admins, or just first page for non-admins
      while (hasMore && (isAdmin || pageCount === 0) && pageCount < maxPages) {
        // Build URL with nextToken
        let urlString = `${API_BASE_URL}${API_ENDPOINTS.course.getAll}`;
        if (currentToken) {
          const separator = urlString.includes('?') ? '&' : '?';
          urlString += `${separator}nextToken=${encodeURIComponent(currentToken)}`;
        }
        
        const response = await fetch(urlString, {
          headers,
          credentials: 'include',
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(`Failed to fetch courses: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        const coursesData = data.data?.courses || [];
        const nextToken = data.data?.nextToken || null;

        // Deduplicate by _id
        const existingIds = new Set(allCourses.map(c => c._id?.toString()));
        const newCourses = coursesData.filter((c: any) => c._id && !existingIds.has(c._id.toString()));
        allCourses = [...allCourses, ...newCourses];
        
        // Check if there are more pages
        hasMore = nextToken !== null && coursesData.length > 0 && newCourses.length > 0;
        currentToken = nextToken;
        pageCount++;
        
        // For non-admins, only load first page
        if (!isAdmin) {
          break;
        }
      }

      // Store the last next token
      if (currentToken) {
        dispatch(setNextToken({ type: 'courses', token: currentToken }));
      }
      
      // Apply frontend filtering based on user role
      return filterCoursesByRole(allCourses, userRole);
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

const coursesSlice = createSlice({
  name: 'courses',
  initialState,
  reducers: {
    clearCourses: (state) => {
      state.courses = [];
      state.currentPage = 1;
      state.hasMore = true;
    },
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch courses page
      .addCase(fetchCoursesPage.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCoursesPage.fulfilled, (state, action) => {
        state.loading = false;
        if (action.meta.arg.reset) {
          state.courses = action.payload.courses;
        } else {
          // Prevent duplicates by filtering out courses that already exist
          const existingIds = new Set(state.courses.map(course => course._id));
          const newCourses = action.payload.courses.filter(course => !existingIds.has(course._id));
          state.courses = [...state.courses, ...newCourses];
        }
        state.hasMore = action.payload.hasMore;
        state.currentPage = action.payload.page;
        state.totalPages = action.payload.totalPages;
      })
      .addCase(fetchCoursesPage.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Fetch all courses
      .addCase(fetchAllCourses.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchAllCourses.fulfilled, (state, action) => {
        state.loading = false;
        // Prevent duplicates by using a Map to deduplicate by _id
        const courseMap = new Map();
        [...state.courses, ...action.payload].forEach(course => {
          courseMap.set(course._id, course);
        });
        state.courses = Array.from(courseMap.values());
      })
      .addCase(fetchAllCourses.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearCourses, clearError } = coursesSlice.actions;
export default coursesSlice.reducer;

