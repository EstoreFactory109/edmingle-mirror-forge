import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { RootState } from '../store';
import { toast } from 'sonner';

export interface Curriculum {
  _id: string;
  course_id: string;
  name: string;
  created_from?: string;
  sections: string[];
  sections_count: number;
  display?: 'all' | 'trainer' | 'student' | 'none';
  createdAt?: string;
  updatedAt?: string;
}

interface CurriculumState {
  curricula: Curriculum[];
  currentCurriculum: Curriculum | null;
  loading: boolean;
  error: string | null;
  totalPages: number;
  currentPage: number;
}

const initialState: CurriculumState = {
  curricula: [],
  currentCurriculum: null,
  loading: false,
  error: null,
  totalPages: 1,
  currentPage: 1,
};

// Async thunks
export const fetchCurricula = createAsyncThunk<
  { curricula: Curriculum[]; totalPages: number; currentPage: number },
  { page?: number; limit?: number },
  { state: RootState }
>(
  'curriculum/fetchAll',
  async ({ page = 1, limit = 10 }, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.getAll}?page=${page}&limit=${limit}`, {
        headers,
        credentials: 'include',
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('API Error:', response.status, response.statusText, errorData);
        throw new Error(`Failed to fetch curricula: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      const curricula = data.data?.curriculums || data.data?.curricula || data.data || [];
      return {
        curricula: curricula,
        totalPages: data.data?.pagination?.totalPages || 1,
        currentPage: data.data?.pagination?.currentPage || 1,
      };
    } catch (error: any) {
      console.error('Fetch curricula error:', error);
      return rejectWithValue(error.message);
    }
  }
);

export const fetchCurriculumById = createAsyncThunk<
  Curriculum,
  string,
  { state: RootState }
>(
  'curriculum/fetchById',
  async (id, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.getById}/${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch curriculum');
      }

      const data = await response.json();
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const fetchCurriculaByCourse = createAsyncThunk<
  Curriculum[],
  string,
  { state: RootState }
>(
  'curriculum/fetchByCourse',
  async (courseId, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.getByCourse}/${courseId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch curricula');
      }

      const data = await response.json();
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const createCurriculum = createAsyncThunk<
  Curriculum,
  { course_id: string; name: string; display?: string },
  { state: RootState }
>(
  'curriculum/create',
  async (curriculumData, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.create}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
        body: JSON.stringify(curriculumData),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to create curriculum');
      }

      const data = await response.json();
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const updateCurriculum = createAsyncThunk<
  Curriculum,
  { id: string; course_id?: string; name?: string; sectionCount?: number; display?: string },
  { state: RootState }
>(
  'curriculum/update',
  async ({ id, ...updateData }, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.update}/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
        body: JSON.stringify(updateData),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to update curriculum');
      }

      const data = await response.json();
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const deleteCurriculum = createAsyncThunk<
  string,
  string,
  { state: RootState }
>(
  'curriculum/delete',
  async (id, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.delete}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
        body: JSON.stringify({ id }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to delete curriculum');
      }

      return id;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

const curriculumSlice = createSlice({
  name: 'curriculum',
  initialState,
  reducers: {
    clearCurrentCurriculum: (state) => {
      state.currentCurriculum = null;
    },
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch all curricula
      .addCase(fetchCurricula.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCurricula.fulfilled, (state, action) => {
        state.loading = false;
        state.curricula = action.payload.curricula || [];
        state.totalPages = action.payload.totalPages || 1;
        state.currentPage = action.payload.currentPage || 1;
      })
      .addCase(fetchCurricula.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Fetch by ID
      .addCase(fetchCurriculumById.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCurriculumById.fulfilled, (state, action) => {
        state.loading = false;
        state.currentCurriculum = action.payload;
      })
      .addCase(fetchCurriculumById.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Fetch by course
      .addCase(fetchCurriculaByCourse.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCurriculaByCourse.fulfilled, (state, action) => {
        state.loading = false;
        state.curricula = action.payload;
      })
      .addCase(fetchCurriculaByCourse.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Create
      .addCase(createCurriculum.fulfilled, (state, action) => {
        state.curricula.push(action.payload);
      })
      // Update
      .addCase(updateCurriculum.fulfilled, (state, action) => {
        const index = state.curricula.findIndex(c => c._id === action.payload._id);
        if (index !== -1) {
          state.curricula[index] = action.payload;
        }
        if (state.currentCurriculum?._id === action.payload._id) {
          state.currentCurriculum = action.payload;
        }
      })
      // Delete
      .addCase(deleteCurriculum.fulfilled, (state, action) => {
        state.curricula = state.curricula.filter(c => c._id !== action.payload);
        if (state.currentCurriculum?._id === action.payload) {
          state.currentCurriculum = null;
        }
      });
  },
});

export const { clearCurrentCurriculum, clearError } = curriculumSlice.actions;
export default curriculumSlice.reducer;
