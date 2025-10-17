import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { RootState } from '../store';
import { filterCoursesByRole } from '@/utils/courseFilters';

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
  { state: RootState }
>(
  'courses/fetchCoursesPage',
  async ({ page, reset = false }, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.course.getAll}?page=${page}&limit=10`, {
        headers,
        credentials: 'include',
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(`Failed to fetch courses: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      const rawCourses = data.data?.courses || data.data || [];
      const totalPages = data.data?.pagination?.totalPages || 1;
      
      // Apply frontend filtering based on user role
      const userRole = state.user.user?.role;
      const filteredCourses = filterCoursesByRole(rawCourses, userRole);
      
      return {
        courses: filteredCourses,
        hasMore: page < totalPages,
        page: page,
        totalPages: totalPages,
      };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const fetchAllCourses = createAsyncThunk<
  Course[],
  void,
  { state: RootState }
>(
  'courses/fetchAll',
  async (_, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.course.getAll}?page=1&limit=100`, {
        headers,
        credentials: 'include',
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(`Failed to fetch courses: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      const rawCourses = data.data?.courses || data.data || [];
      
      // Apply frontend filtering based on user role
      const userRole = state.user.user?.role;
      return filterCoursesByRole(rawCourses, userRole);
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

