import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { setNextToken } from './nextTokenSlice';
import { AppDispatch, RootState } from '../store';

export interface Category {
  _id: string;
  name: string;
  description: string;
  courses?: string[];
  createdAt?: string;
  updatedAt?: string;
}

interface CategoriesState {
  categories: Category[];
  loading: boolean;
  error: string | null;
  currentCategory: Category | null;
  hasMore: boolean;
}

const initialState: CategoriesState = {
  categories: [],
  loading: false,
  error: null,
  currentCategory: null,
  hasMore: false,
};

// Fetch all categories
export const fetchCategories = createAsyncThunk<
  { categories: Category[]; hasMore: boolean; nextToken: string | null },
  { reset?: boolean },
  { state: RootState; dispatch: AppDispatch }
>(
  'categories/fetchCategories',
  async ({ reset = false }, { rejectWithValue, getState, dispatch }) => {
    try {
      const state = getState();
      const nextToken = state.nextToken.categories;
      const user = state.user.user;
      
      // Build URL with query params
      // Handle both relative and absolute URLs
      const baseUrl = `${API_BASE_URL}${API_ENDPOINTS.category.getAll}`;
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
        
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user?.accessToken}`
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Could not load categories');
      }

      const data = await response.json();
      
      // Extract nextToken from response
      const responseNextToken = data.data?.nextToken || null;
      
      // Store the next token in Redux
      dispatch(setNextToken({ type: 'categories', token: responseNextToken }));
      
      return {
        categories: data.data?.categories || [],
        hasMore: data.data?.hasMore || false,
        nextToken: responseNextToken
      };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

// Create category
export const createCategory = createAsyncThunk<
  Category,
  { name: string; description: string },
  { state: RootState }
>(
  'categories/createCategory',
  async ({ name, description }, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const user = state.user.user;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.category.create}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user?.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify({ name, description })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Could not create category');
      }

      const data = await response.json();
      return data.data.category;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

// Update category
export const updateCategory = createAsyncThunk<
  Category,
  { id: string; name?: string; description?: string },
  { state: RootState }
>(
  'categories/updateCategory',
  async ({ id, name, description }, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const user = state.user.user;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.category.update}/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user?.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify({ name, description })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Could not update category');
      }

      const data = await response.json();
      return data.data.category;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

// Delete category
export const deleteCategory = createAsyncThunk<
  string,
  string,
  { state: RootState }
>(
  'categories/deleteCategory',
  async (id, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const user = state.user.user;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.category.delete}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user?.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify({ id })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Could not delete category');
      }

      return id;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

// Get category by ID
export const fetchCategoryById = createAsyncThunk<
  Category,
  string,
  { state: RootState }
>(
  'categories/fetchCategoryById',
  async (id, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const user = state.user.user;
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.category.getById}/${id}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user?.accessToken}`
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Could not fetch category');
      }

      const data = await response.json();
      return data.data.category;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

const categoriesSlice = createSlice({
  name: 'categories',
  initialState,
  reducers: {
    clearCategories: (state) => {
      state.categories = [];
      state.error = null;
      state.currentCategory = null;
      state.hasMore = false;
    },
    setCurrentCategory: (state, action: PayloadAction<Category | null>) => {
      state.currentCategory = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch categories
      .addCase(fetchCategories.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCategories.fulfilled, (state, action) => {
        state.loading = false;
        state.categories = action.payload.categories;
        state.hasMore = action.payload.hasMore;
      })
      .addCase(fetchCategories.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Create category
      .addCase(createCategory.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(createCategory.fulfilled, (state, action) => {
        state.loading = false;
        state.categories.push(action.payload);
      })
      .addCase(createCategory.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Update category
      .addCase(updateCategory.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateCategory.fulfilled, (state, action) => {
        state.loading = false;
        const index = state.categories.findIndex(cat => cat._id === action.payload._id);
        if (index !== -1) {
          state.categories[index] = action.payload;
        }
      })
      .addCase(updateCategory.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Delete category
      .addCase(deleteCategory.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(deleteCategory.fulfilled, (state, action) => {
        state.loading = false;
        state.categories = state.categories.filter(cat => cat._id !== action.payload);
      })
      .addCase(deleteCategory.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Fetch category by ID
      .addCase(fetchCategoryById.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCategoryById.fulfilled, (state, action) => {
        state.loading = false;
        state.currentCategory = action.payload;
      })
      .addCase(fetchCategoryById.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearCategories, setCurrentCategory } = categoriesSlice.actions;
export default categoriesSlice.reducer;
