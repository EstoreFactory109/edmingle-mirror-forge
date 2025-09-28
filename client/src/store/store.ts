import { configureStore } from '@reduxjs/toolkit';
import userReducer from './slices/userSlice';
import usersReducer from './slices/usersSlice';
import nextTokenReducer from './slices/nextTokenSlice';
import categoriesReducer from './slices/categoriesSlice';
import curriculumReducer from './slices/curriculumSlice';
import sectionsReducer from './slices/sectionsSlice';
import materialsReducer from './slices/materialsSlice';
import coursesReducer from './slices/coursesSlice';

export const store = configureStore({
  reducer: {
    user: userReducer,
    users: usersReducer,
    nextToken: nextTokenReducer,
    categories: categoriesReducer,
    curriculum: curriculumReducer,
    sections: sectionsReducer,
    materials: materialsReducer,
    courses: coursesReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
