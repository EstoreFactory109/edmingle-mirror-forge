import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface NextTokenState {
  users: string | null;
  students: string | null;
  trainers: string | null;
  courses: string | null;
  categories: string | null;
}

const initialState: NextTokenState = {
  users: null,
  students: null,
  trainers: null,
  courses: null,
  categories: null,
};

const nextTokenSlice = createSlice({
  name: 'nextToken',
  initialState,
  reducers: {
    setNextToken: (state, action: PayloadAction<{ type: keyof NextTokenState; token: string | null }>) => {
      const { type, token } = action.payload;
      state[type] = token;
    },
    clearNextToken: (state, action: PayloadAction<keyof NextTokenState>) => {
      state[action.payload] = null;
    },
    clearAllNextTokens: (state) => {
      state.users = null;
      state.students = null;
      state.trainers = null;
      state.courses = null;
      state.categories = null;
    },
  },
});

export const { setNextToken, clearNextToken, clearAllNextTokens } = nextTokenSlice.actions;
export default nextTokenSlice.reducer;
