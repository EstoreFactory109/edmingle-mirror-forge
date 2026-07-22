import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface Course {
  _id: string;
  title: string;
  description: string;
  image_url?: string;
  duration_hours: number;
  category: {
    _id: string;
    name: string;
  } | null;
  is_published: boolean;
  types: 'live' | 'video' | 'webinar';
  price: number;
  createdAt: string;
  trainers?: string[];
}

interface UserState {
  user: {
    userId: string;
    email: string;
    first_name: string;
    last_name: string;
    role: string;
    phone: string;
    accessToken: string;
    courses?: Course[];
  } | null;
  isAuthenticated: boolean;
  loading: boolean;
}

const initialState: UserState = {
  user: null,
  isAuthenticated: false,
  loading: false,
};

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    loginStart: (state) => {
      state.loading = true;
    },
    loginSuccess: (state, action: PayloadAction<UserState['user']>) => {
      state.user = action.payload;
      state.isAuthenticated = true;
      state.loading = false;
    },
    loginFailure: (state) => {
      state.user = null;
      state.isAuthenticated = false;
      state.loading = false;
    },
    logout: (state) => {
      state.user = null;
      state.isAuthenticated = false;
      state.loading = false;
    },
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.loading = action.payload;
    },
    updateUserCourses: (state, action: PayloadAction<Course[]>) => {
      if (state.user) {
        state.user.courses = action.payload;
      }
    },
  },
});

export const { loginStart, loginSuccess, loginFailure, logout, setLoading, updateUserCourses } = userSlice.actions;
export default userSlice.reducer;
