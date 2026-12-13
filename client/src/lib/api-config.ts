// API Configuration
// Use relative URL to take advantage of Vite proxy in development
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

// API Endpoints
export const API_ENDPOINTS = {
  common: {
    login: '/common/login',
    getAllUsers: '/common/get-all-users',
    forgotPassword: '/common/forgot-password',
    verifyForgotPasswordOtp: '/common/verify-forgot-password-otp',
    resetPassword: '/common/reset-password',
  },
  student: {
    // Marketing funnel identity. funnelRegister is public and creates a
    // passwordless student; funnelProfile is authenticated and saves the
    // courier address captured on the thank-you screen.
    funnelRegister: '/student/funnel-register',
    funnelProfile: '/student/funnel-profile',
    // Post-purchase WhatsApp verification, which also allows changing the number.
    funnelPhoneOtp: '/student/funnel-phone-otp',
    funnelPhoneVerify: '/student/funnel-phone-verify',
    signup: '/student/create-student',
    login: '/student/login-student',
    loginOtp: '/student/login-otp',
    verifyLoginOtp: '/student/verify-login-otp',
    logout: '/student/logout-student',
    getAll: '/student/get-all-students',
    search: '/student/search',
    getById: '/student',
    updateById: '/student', // admin: PUT /student/:id
    profile: '/student/profile',
    enrolledCourses: '/student/enrolled-courses',
    paymentHistory: '/student/payment-history',
    delete: '/student',
    deleteBulk: '/student/bulk/delete',
  },
  trainer: {
    create: '/trainer/create-trainer',
    login: '/trainer/login-trainer',
    logout: '/trainer/logout-trainer',
    getAll: '/trainer/get-all-trainers',
    getById: '/trainer',
    delete: '/trainer',
    profile: '/trainer/profile',
    // New dedicated endpoints
    courses: {
      getAll: '/trainer/courses',
      getById: '/trainer/courses',
      getCount: '/trainer/courses/count',
      getPublished: '/trainer/courses/published',
    },
    batches: {
      getAll: '/trainer/batches',
      getById: '/trainer/batches',
      getCount: '/trainer/batches/count',
      getActive: '/trainer/batches/active',
      getUpcoming: '/trainer/batches/upcoming',
      getByCourse: '/trainer/batches/course',
    },
  },
  course: {
    create: '/course/create-course',
    getAll: '/course/all-course',
    getById: '/course/course-by-id',
    getByShare: '/course/share',
    generateShareLink: '/course/share-link',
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
    impersonateStart: '/admin/impersonation/start/:userId', // POST (admin only)
    impersonateExit: '/admin/impersonation/exit',           // POST
    videoAuditRun: '/admin/video-audit/run',                // POST (admin only)
    videoAuditStatus: '/admin/video-audit/status',          // GET
    videoAuditResult: '/admin/video-audit/result',          // GET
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
    updateSectionAutomation: '/curriculum/update-section-automation',
    cleanupMaterialSelected: '/curriculum/cleanup-material-selected',
    deleteSection: '/curriculum/delete-section',
    reorderSections: '/curriculum/reorder-section',
    // Material endpoints
    createMaterial: '/curriculum/materials-curriculum',
    getMaterialById: '/curriculum/materials-by-id',
    getMaterialsBySection: '/curriculum/materials-by-section',
    updateMaterial: '/curriculum/update-materials',
    deleteMaterial: '/curriculum/delete-materials',
    reorderMaterials: '/curriculum/reorder-materials',
    // Selection History endpoints (for automatic_suggestions)
    getSelectionHistory: '/curriculum/selection-history',
    getSectionHistories: '/curriculum/admin/section-histories',
    adminChangeMaterialSelection: '/curriculum/admin/change-material-selection',
    adminRemoveFromHistory: '/curriculum/admin/remove-from-history',
    adminDeleteCurrentSelection: '/curriculum/admin/delete-current-selection',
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
    getTodaySchedules: '/batch/today-schedules',
    // Student self-service slot pick — the server takes the student from the
    // token and appends atomically. Do NOT use `update` for this.
    join: '/batch/join-batch',
  },
  whatsappLogs: {
    getAll: '/whatsapp-logs',
    retry: (id: string) => `/whatsapp-logs/${id}/retry`,
  },
  automationControl: {
    getAll: '/automation-control',
    update: '/automation-control',
  },
  subBatch: {
    create: '/batch/create-subbatch',
    getById: '/batch/subbatch-by-id',
    update: '/batch/update-subbatch',
    delete: '/batch/delete-subbatch',
    getAll: '/batch/all-subbatches',
    getByBatchId: '/batch/subbatches-by-batchid',
  },
  batchSchedule: {
    create: '/batch/create-batchschedule',
    getById: '/batch/batchscheduled-by-id',
    update: '/batch/update-batchschedule',
    delete: '/batch/delete-batchschedule',
    getAll: '/batch/all-batchschedules',
    getByBatchId: '/batch/all-batchschedule-by-batchid',
  },
  subscriptions: {
    // UPI Autopay mandates. The client sends no amounts to any of these —
    // everything financial is resolved server-side from the course and funnel.
    create: '/payments/razorpay/subscription',
    verify: '/payments/razorpay/subscription/verify',
    // Poll target for the 'paying' screen; :localId is our Mongo id.
    status: '/payments/razorpay/subscription/:localId/status',
    // Breadcrumb: the browser fired the ₹99 Google Ads / Meta purchase tags.
    tracked: '/payments/razorpay/subscription/:localId/tracked',
    mine: '/payments/subscriptions/mine',
    cancel: '/payments/subscriptions/:localId/cancel',
    adminList: '/payments/admin/subscriptions',
    adminHealth: '/payments/admin/subscriptions/health',
  },
  payments: {
    createOrder: '/payments/razorpay/order',
    verifyPayment: '/payments/razorpay/verify',
    getAll: '/payments/admin/all',
    getAllNoFilter: '/payments/admin/all-no-filter',
    getStats: '/payments/admin/stats',
    getChart: '/payments/admin/chart',
  },
  enrollment: {
    getAll: '/enrollment/admin/all',
    getStats: '/enrollment/admin/stats',
    getById: '/enrollment/:id',
    getByStudentAndCourse: '/enrollment/student/course/:courseId',
    getMyEnrollments: '/enrollment/student/my-enrollments',
    create: '/enrollment/create',
    startTrial: '/enrollment/start-trial',
    updateStatus: '/enrollment',
    updatePaymentStatus: '/enrollment',
    expire: '/enrollment',
    update: '/enrollment',
    delete: '/enrollment',
    deleteBulk: '/enrollment/bulk/delete',
    getDeletionSummary: '/enrollment',
    admin: {
      create: '/enrollment/admin/create'
    }
  },
  dashboard: {
    getStats: '/dashboard/stats',
    getRecentActivity: '/dashboard/recent-activity',
    getDemoClassMeeting: '/dashboard/demo-class-meeting',
  },
  recording: {
    getAll: '/recording/admin/all',
    getStudent: '/recording/student',
    getTrainer: '/recording/trainer',
  },
  trainerDashboard: {
    getStats: '/trainer/dashboard/stats',
    getUpcomingClasses: '/trainer/dashboard/upcoming-classes',
    getRecentRecordings: '/trainer/dashboard/recent-recordings',
    getStudentProgress: '/trainer/dashboard/student-progress',
    getSchedule: '/trainer/schedule',
  },
  extraClass: {
    create: '/extra-class/create',
    getAll: '/extra-class/all',
    getById: '/extra-class/by-id',
    update: '/extra-class/update',
    delete: '/extra-class/delete',
    getByTrainer: '/extra-class/by-trainer',
    getToday: '/extra-class/today',
    trainerMyClasses: '/extra-class/trainer/my-classes',
    studentMyClasses: '/extra-class/student/my-classes',
    // POST `${ensureMeeting}/${occurrenceId}/ensure-meeting` — create/refresh the Zoom
    // meeting on demand and return its links (admin Start / student Join).
    ensureMeeting: '/extra-class',
  },
  funnel: {
    // Public. `key` is a slug, a previous slug, or the opaque share token —
    // all three resolve through the same route, so a renamed funnel's old
    // links keep working.
    getPublic: '/funnel/public-funnel',
    trackEvent: '/funnel/track-event',
    // Admin.
    generate: '/funnel/generate-funnel',
    getAll: '/funnel/all-funnels',
    getById: '/funnel/funnel-by-id',
    preview: '/funnel/preview-funnel',
    publish: '/funnel/publish-funnel',
    unpublish: '/funnel/unpublish-funnel',
    // Searchable, projected course feed for the funnel course picker.
    courseOptions: '/funnel/course-options',
    // Refreshes a funnel's snapshot from its course, keeping the same link.
    resync: '/funnel/resync-funnel',
    // Free demo class from the exit-intent popup, and the saved answers that
    // let /f/:slug/plan render the visitor's real plan.
    requestDemo: '/funnel/request-demo',
    myAnswers: '/funnel/my-answers',
    // Permanent removal, and the safety check that gates it.
    deleteCheck: '/funnel/delete-check',
    purge: '/funnel/purge-funnel',
    update: '/funnel/update-funnel',
    // Archives rather than hard-deletes — see the server repository.
    delete: '/funnel/delete-funnel',
  },
  advertisementPages: {
    public: '/advertisement-pages/public',
    list: '/advertisement-pages',
    create: '/advertisement-pages',
    get: '/advertisement-pages',
    update: '/advertisement-pages',
    status: '/advertisement-pages',
    archive: '/advertisement-pages',
  },
  // Add other endpoints as needed
};
