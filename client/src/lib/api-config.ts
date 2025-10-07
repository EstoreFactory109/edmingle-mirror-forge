// API Configuration
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

// API Endpoints
export const API_ENDPOINTS = {
  common: {
    login: '/common/login',
    getAllUsers: '/common/get-all-users',
  },
  student: {
    signup: '/student/create-student',
    login: '/student/login-student',
    logout: '/student/logout-student',
    getAll: '/student/get-all-students',
  },
  trainer: {
    create: '/trainer/create-trainer',
    login: '/trainer/login-trainer',
    logout: '/trainer/logout-trainer',
    getAll: '/trainer/get-all-trainers',
  },
  course: {
    create: '/course/create-course',
    getAll: '/course/all-course',
    getById: '/course/course-by-id',
    update: '/course/update-course',
    delete: '/course/delete-course',
  },
  category: {
    create: '/category/create-category',
    getAll: '/category/all-categories',
    getById: '/category/category-by-id',
    update: '/category/update-category',
    delete: '/category/delete-category',
  },
  admin: {
    create: '/admin/create-admin',
    login: '/admin/login-admin',
    logout: '/admin/logout-admin',
  },
  curriculum: {
    create: '/curriculum/create-curriculum',
    getById: '/curriculum/curriculum-by-id',
    getByCourse: '/curriculum/curriculum-by-course',
    update: '/curriculum/update-curriculum',
    delete: '/curriculum/delete-curriculum',
    getAll: '/curriculum/all-curriculum',
    // Section endpoints
    createSection: '/curriculum/create-section',
    getSectionById: '/curriculum/section-by-id',
    getSectionsByCurriculum: '/curriculum/section-by-curriculum',
    updateSection: '/curriculum/update-section',
    deleteSection: '/curriculum/delete-section',
    reorderSections: '/curriculum/reorder-section',
    // Material endpoints
    createMaterial: '/curriculum/materials-curriculum',
    getMaterialById: '/curriculum/materials-by-id',
    getMaterialsBySection: '/curriculum/materials-by-section',
    updateMaterial: '/curriculum/update-materials',
    deleteMaterial: '/curriculum/delete-materials',
    reorderMaterials: '/curriculum/reorder-materials',
  },
  mandatoryInfo: {
    update: '/mandatory-info/update',
  },
  batch: {
    create: '/batch/create-batch',
    getById: '/batch/batch-by-id',
    update: '/batch/update-batch',
    delete: '/batch/delete-batch',
    getAll: '/batch/all-batches',
    getByCourseId: '/batch/batches-by-courseid',
  },
  batchSchedule: {
    create: '/batch/create-batchschedule',
    getById: '/batch/batchscheduled-by-id',
    update: '/batch/update-batchschedule',
    delete: '/batch/delete-batchschedule',
    getAll: '/batch/all-batchschedules',
    getByBatchId: '/batch/all-batchschedule-by-batchid',
  },
  // Add other endpoints as needed
};
