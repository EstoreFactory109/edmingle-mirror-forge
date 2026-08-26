import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { RootState } from '../store';

export type MaterialType = 'video' | 'document' | 'quiz' | 'assignment' | 'reading' | 'exercise' | 'other';

export interface Material {
  _id: string;
  section_id: string;
  title: string;
  description?: string;
  type: MaterialType;
  url?: string;
  content?: string;
  is_required: boolean;
  material_order: number;
  createdAt?: string;
  updatedAt?: string;
  automate?: boolean;
  schedule_type?: 'date' | 'day'; // 'date' = fixed date (48h window), 'day' = recurring weekday(s)
  schedule_date?: string;
  schedule_days?: string[]; // IST weekdays for day-wise automation
  // webinar_schedules_for_students: sent over WhatsApp, never rendered to students
  webinar_link?: string;
  webinar_link_mode?: 'single' | 'multiple';
  webinar_schedule_type?: 'date' | 'day';
  webinar_schedule_date?: string;
  webinar_schedule_days?: string[];
  display?: 'all' | 'trainer' | 'student' | 'none';
  user_display_dates?: Array<{
    user_id: string | {_id: string, first_name?: string, last_name?: string, email?: string};
    display_date: string | Date;
  }>;
}

interface MaterialsState {
  materials: Material[];
  currentMaterial: Material | null;
  loading: boolean;
  error: string | null;
}

const initialState: MaterialsState = {
  materials: [],
  currentMaterial: null,
  loading: false,
  error: null,
};

// Async thunks
export const fetchMaterialById = createAsyncThunk<
  Material,
  string,
  { state: RootState }
>(
  'materials/fetchById',
  async (id, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.getMaterialById}/${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch material');
      }

      const data = await response.json();
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const fetchMaterialsBySection = createAsyncThunk<
  Material[],
  string,
  { state: RootState }
>(
  'materials/fetchBySection',
  async (sectionId, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.getMaterialsBySection}/${sectionId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to fetch materials');
      }

      const data = await response.json();
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const createMaterial = createAsyncThunk<
  Material,
  {
    section_id: string;
    title: string;
    description?: string;
    type: MaterialType;
    url?: string;
    content?: string;
    is_required?: boolean;
    material_order?: number;
    display?: 'all' | 'trainer' | 'student' | 'none';
    automate?: boolean;
    schedule_date?: string;
    user_display_dates?: Array<{ user_id: string; display_date: string }>;
  },
  { state: RootState }
>(
  'materials/create',
  async (materialData, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.createMaterial}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
        body: JSON.stringify(materialData),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to create material');
      }

      const data = await response.json();
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const updateMaterial = createAsyncThunk<
  Material,
  {
    id: string;
    title?: string;
    description?: string;
    type?: MaterialType;
    url?: string;
    content?: string;
    is_required?: boolean;
    material_order?: number;
    display?: 'all' | 'trainer' | 'student' | 'none';
    automate?: boolean;
    schedule_date?: string;
    user_display_dates?: Array<{ user_id: string; display_date: string }>;
  },
  { state: RootState }
>(
  'materials/update',
  async ({ id, ...updateData }, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.updateMaterial}/${id}`, {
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
        throw new Error(error.message || 'Failed to update material');
      }

      const data = await response.json();
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const deleteMaterial = createAsyncThunk<
  string,
  string,
  { state: RootState }
>(
  'materials/delete',
  async (id, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.deleteMaterial}`, {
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
        throw new Error(error.message || 'Failed to delete material');
      }

      return id;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const reorderMaterials = createAsyncThunk<
  Material[],
  { section_id: string; materials: { id: string; order: number }[] },
  { state: RootState }
>(
  'materials/reorder',
  async (reorderData, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const token = state.user.user?.accessToken;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.reorderMaterials}`, {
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
        throw new Error(error.message || 'Failed to reorder materials');
      }

      const data = await response.json();
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

const materialsSlice = createSlice({
  name: 'materials',
  initialState,
  reducers: {
    clearCurrentMaterial: (state) => {
      state.currentMaterial = null;
    },
    clearMaterials: (state) => {
      state.materials = [];
    },
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch by ID
      .addCase(fetchMaterialById.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchMaterialById.fulfilled, (state, action) => {
        state.loading = false;
        state.currentMaterial = action.payload;
      })
      .addCase(fetchMaterialById.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Fetch by section
      .addCase(fetchMaterialsBySection.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchMaterialsBySection.fulfilled, (state, action) => {
        state.loading = false;
        state.materials = action.payload;
      })
      .addCase(fetchMaterialsBySection.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Create
      .addCase(createMaterial.fulfilled, (state, action) => {
        state.materials.push(action.payload);
        // Sort materials by order
        state.materials.sort((a, b) => a.material_order - b.material_order);
      })
      // Update
      .addCase(updateMaterial.fulfilled, (state, action) => {
        const index = state.materials.findIndex(m => m._id === action.payload._id);
        if (index !== -1) {
          state.materials[index] = action.payload;
          // Re-sort if order changed
          state.materials.sort((a, b) => a.material_order - b.material_order);
        }
        if (state.currentMaterial?._id === action.payload._id) {
          state.currentMaterial = action.payload;
        }
      })
      // Delete
      .addCase(deleteMaterial.fulfilled, (state, action) => {
        state.materials = state.materials.filter(m => m._id !== action.payload);
        if (state.currentMaterial?._id === action.payload) {
          state.currentMaterial = null;
        }
      })
      // Reorder
      .addCase(reorderMaterials.fulfilled, (state, action) => {
        state.materials = action.payload;
      });
  },
});

export const { clearCurrentMaterial, clearMaterials, clearError } = materialsSlice.actions;
export default materialsSlice.reducer;
