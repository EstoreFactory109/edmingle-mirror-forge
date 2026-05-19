import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { RootState } from '../store';

export interface Section {
  _id: string;
  curriculum_id: string;
  name: string;
  description?: string;
  is_prerequisite: boolean;
  section_order: number;
  materials: string[];
  display?: 'all' | 'trainer' | 'student' | 'none';
  automation?: boolean;
  automation_period?: 'days' | 'months';
  automation_days?: string[];
  automation_months?: string[] | Date[];
  automation_start_day?: string;
  automation_end_day?: string;
  automation_start_date?: string | Date;
  automation_end_date?: string | Date;
  automation_type?: 'automatic_suggestions' | 'video_schedules_for_trainers' | 'monthly_schedule';
  materialSelected?: {userId: string | {_id: string, name?: string, email?: string}, materialId: string | {_id: string, title?: string, type?: string}, selectedAt?: string | Date}[];
  createdAt?: string;
  updatedAt?: string;
}

interface SectionsState {
  sections: Section[];
  currentSection: Section | null;
  loading: boolean;
  error: string | null;
}

const initialState: SectionsState = {
  sections: [],
  currentSection: null,
  loading: false,
  error: null,
};

// Async thunks
export const fetchSectionById = createAsyncThunk<
  Section,
  string,
  { state: RootState }
>(
  'sections/fetchById',
  async (id, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.getSectionById}/${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch section');
      }

      const data = await response.json();
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const fetchSectionsByCurriculum = createAsyncThunk<
  Section[],
  string,
  { state: RootState }
>(
  'sections/fetchByCurriculum',
  async (curriculumId, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.getSectionsByCurriculum}/${curriculumId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch sections');
      }

      const data = await response.json();
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const createSection = createAsyncThunk<
  Section,
  { curriculum_id: string; name: string; description?: string; is_prerequisite?: boolean; section_order?: number },
  { state: RootState }
>(
  'sections/create',
  async (sectionData, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.createSection}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
        body: JSON.stringify(sectionData),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to create section');
      }

      const data = await response.json();
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const updateSection = createAsyncThunk<
  Section,
  { id: string; name?: string; description?: string; is_prerequisite?: boolean; section_order?: number; display?: 'all' | 'trainer' | 'student' | 'none' },
  { state: RootState }
>(
  'sections/update',
  async ({ id, ...updateData }, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.updateSection}/${id}`, {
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
        throw new Error(error.message || 'Failed to update section');
      }

      const data = await response.json();
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const updateSectionAutomation = createAsyncThunk<
  Section,
  { 
    id: string; 
    automation?: boolean;
    automation_period?: 'days' | 'months';
    automation_days?: string[];
    automation_months?: string[] | Date[];
    automation_start_day?: string;
    automation_end_day?: string;
    automation_start_date?: string | Date;
    automation_end_date?: string | Date;
    automation_type?: 'automatic_suggestions' | 'video_schedules_for_trainers' | 'monthly_schedule';
    materialSelected?: {userId: string | {_id: string, name?: string, email?: string}, materialId: string | {_id: string, title?: string, type?: string}, selectedAt?: string | Date}[];
  },
  { state: RootState }
>(
  'sections/updateAutomation',
  async ({ id, ...automationData }, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.updateSectionAutomation}/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
        body: JSON.stringify(automationData),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to update section automation');
      }

      const data = await response.json();
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const deleteSection = createAsyncThunk<
  string,
  string,
  { state: RootState }
>(
  'sections/delete',
  async (id, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.deleteSection}`, {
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
        throw new Error(error.message || 'Failed to delete section');
      }

      return id;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const reorderSections = createAsyncThunk<
  Section[],
  { curriculum_id: string; sections: { id: string; order: number }[] },
  { state: RootState }
>(
  'sections/reorder',
  async (reorderData, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.reorderSections}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
        body: JSON.stringify(reorderData),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to reorder sections');
      }

      const data = await response.json();
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

const sectionsSlice = createSlice({
  name: 'sections',
  initialState,
  reducers: {
    clearCurrentSection: (state) => {
      state.currentSection = null;
    },
    clearSections: (state) => {
      state.sections = [];
    },
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch by ID
      .addCase(fetchSectionById.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchSectionById.fulfilled, (state, action) => {
        state.loading = false;
        state.currentSection = action.payload;
      })
      .addCase(fetchSectionById.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Fetch by curriculum
      .addCase(fetchSectionsByCurriculum.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchSectionsByCurriculum.fulfilled, (state, action) => {
        state.loading = false;
        // Defensive: backend may occasionally return null entries (e.g. when
        // a populated ref has been deleted) or a non-array payload on error.
        // Strip anything that isn't a valid section object so the UI cannot
        // crash on `section._id` access.
        state.sections = Array.isArray(action.payload)
          ? action.payload.filter((s): s is Section => !!s && typeof s === 'object' && !!s._id)
          : [];
      })
      .addCase(fetchSectionsByCurriculum.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Create
      .addCase(createSection.fulfilled, (state, action) => {
        if (!action.payload || !action.payload._id) return;
        state.sections.push(action.payload);
        // Sort sections by order
        state.sections.sort((a, b) => a.section_order - b.section_order);
      })
      // Update
      .addCase(updateSection.fulfilled, (state, action) => {
        if (!action.payload || !action.payload._id) return;
        const index = state.sections.findIndex(s => s?._id === action.payload._id);
        if (index !== -1) {
          state.sections[index] = action.payload;
          // Re-sort if order changed
          state.sections.sort((a, b) => a.section_order - b.section_order);
        }
        if (state.currentSection?._id === action.payload._id) {
          state.currentSection = action.payload;
        }
      })
      // Update Automation
      .addCase(updateSectionAutomation.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateSectionAutomation.fulfilled, (state, action) => {
        state.loading = false;
        if (!action.payload || !action.payload._id) return;
        const index = state.sections.findIndex(s => s?._id === action.payload._id);
        if (index !== -1) {
          state.sections[index] = action.payload;
        }
        if (state.currentSection?._id === action.payload._id) {
          state.currentSection = action.payload;
        }
      })
      .addCase(updateSectionAutomation.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Delete
      .addCase(deleteSection.fulfilled, (state, action) => {
        state.sections = state.sections.filter(s => s?._id !== action.payload);
        if (state.currentSection?._id === action.payload) {
          state.currentSection = null;
        }
      })
      // Reorder
      .addCase(reorderSections.fulfilled, (state, action) => {
        state.sections = Array.isArray(action.payload)
          ? action.payload.filter((s): s is Section => !!s && typeof s === 'object' && !!s._id)
          : [];
      });
  },
});

export const { clearCurrentSection, clearSections, clearError } = sectionsSlice.actions;
export default sectionsSlice.reducer;
