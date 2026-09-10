const adminPortalServicesConfig = {
  context:
    "Admin-only capabilities mapped from client routes, components, services, and Express API endpoints under /api. MERN stack only. Includes POST/PUT/PATCH/DELETE write operations and key read flows.",
  apiBasePath: "/api",
  services: [
    
    {
      service_name: "Marketing Funnel Creator",
      code_file_path: [
        "client/src/components/admin/courses/tabs/FunnelTab.tsx",
        "client/src/pages/admin/Funnels.tsx",
        "client/src/services/FunnelService.ts",
        "client/src/pages/funnel/FunnelPage.tsx",
        "client/src/components/funnel/p101/P101FunnelTemplate.tsx",
        "server/src/routes/funnel/funnel.routes.ts",
        "server/src/controller/funnel.controller.ts",
        "server/src/services/Funnel/funnelGenerator.service.ts",
        "server/src/models/Funnel/funnel.model.ts"
      ],
      endpoints: {
        generate: { method: "POST", path: "/api/funnel/generate-funnel" },
        list: { method: "GET", path: "/api/funnel/all-funnels" },
        getById: { method: "GET", path: "/api/funnel/funnel-by-id/:id" },
        preview: { method: "GET", path: "/api/funnel/preview-funnel/:id" },
        update: { method: "PUT", path: "/api/funnel/update-funnel/:id" },
        archive: { method: "DELETE", path: "/api/funnel/delete-funnel/:id" },
        courseOptions: { method: "GET", path: "/api/funnel/course-options" },
        resync: { method: "POST", path: "/api/funnel/resync-funnel/:id" },
        deleteCheck: { method: "GET", path: "/api/funnel/delete-check/:id" },
        purge: { method: "DELETE", path: "/api/funnel/purge-funnel/:id" },
        publish: { method: "POST", path: "/api/funnel/publish-funnel/:id" },
        unpublish: { method: "POST", path: "/api/funnel/unpublish-funnel/:id" },
        publicRead: { method: "GET", path: "/api/funnel/public-funnel/:key" },
        trackEvent: { method: "POST", path: "/api/funnel/track-event/:key" }
      },
      description:
        "Generates a public marketing funnel for a course in one click: a quiz, a personalised plan page, " +
        "and a checkout that sells a discounted first period then sets up monthly UPI Autopay. Each funnel " +
        "is a SNAPSHOT of the course (price, batch times, curriculum modules, trainer) reachable at " +
        "/f/<slug>, so editing the course never silently changes a live ad's landing page. Generation " +
        "REFUSES a course with no single 1-month price rather than inventing one. Funnels start as drafts " +
        "and are not publicly reachable until published; publishing returns non-blocking warnings (seeded " +
        "testimonials, placeholder batch times, missing photos). Full CRUD lives at /admin/funnels: create via " +
        "a searchable course picker (which reports up front whether a course has a billable monthly price), " +
        "edit name/link/pricing, archive, and permanently delete. Renaming a link keeps the old one resolving " +
        "via previous_slugs. Removal has two modes: ARCHIVE keeps the record and reserves the slug (so a slug " +
        "already live in an ad can never be reclaimed by a different funnel) and is reversible via Restore; " +
        "PERMANENT DELETE is offered only when nothing can point at the funnel — never published, zero leads, " +
        "zero mandates — and delete-check reports which of those blocks it. Because a funnel is a snapshot, " +
        "resync re-reads the course into an existing funnel (batch times, week-one sessions, modules, trainer) " +
        "keeping the same link; it never changes pricing and never overwrites an authored trainer bio or photo. " +
        "Every batch start time the course runs is offered as a slot, not a capped subset."
    },
    {
      service_name: "UPI Autopay Mandates",
      code_file_path: [
        "client/src/pages/admin/Mandates.tsx",
        "client/src/services/subscriptionCheckout.ts",
        "server/src/routes/payments/payments.routes.ts",
        "server/src/controller/subscriptions.controller.ts",
        "server/src/services/Payments/subscriptions.service.ts",
        "server/src/repository/Payments/subscriptions.repository.ts",
        "server/src/services/Payments/webhookProcessor.service.ts",
        "server/src/models/Payments/subscription.model.ts"
      ],
      endpoints: {
        create: { method: "POST", path: "/api/payments/razorpay/subscription" },
        verify: { method: "POST", path: "/api/payments/razorpay/subscription/verify" },
        status: { method: "GET", path: "/api/payments/razorpay/subscription/:localId/status" },
        mine: { method: "GET", path: "/api/payments/subscriptions/mine" },
        cancel: { method: "POST", path: "/api/payments/subscriptions/:localId/cancel" },
        adminList: { method: "GET", path: "/api/payments/admin/subscriptions" },
        adminHealth: { method: "GET", path: "/api/payments/admin/subscriptions/health" },
        webhook: { method: "POST", path: "/api/payments/razorpay/webhook" }
      },
      description:
        "Recurring billing over Razorpay UPI Autopay: one Subscription per customer with a future start_at " +
        "and an upfront addon, so the first period is charged today and the monthly price from day 8. " +
        "The client sends no amounts — everything financial is resolved server-side. Webhooks are persisted " +
        "before being ACKed and processed idempotently (unique event id + payment id + absolute expire_date " +
        "arithmetic), with an hourly reconciliation job that polls Razorpay for drift and backfills any " +
        "debit whose webhook was lost. Requires RAZORPAY_WEBHOOK_SECRET; without it no recurring debit is " +
        "recorded. Admin view is /admin/mandates; recurring revenue itself appears in Reports -> Payments."
    },{
      service_name: "Admin Access Guard",
      code_file_path: [
        "client/src/App.tsx",
        "client/src/components/admin/RouteGuard.tsx",
        "client/src/components/admin/AdminLayout.tsx",
      ],
      description:
        "Enforces admin-only access to the /admin route tree. Redirects unauthenticated or non-admin users away from admin portal pages.",
    },
    {
      service_name: "Admin Authentication",
      code_file_path: [
        "server/src/routes/admin/admin.routes.ts",
        "server/src/controller/admin.controller.ts",
        "server/src/services/Users/admin.service.ts",
        "client/src/lib/api-config.ts",
      ],
      endpoints: {
        login: { method: "POST", path: "/api/admin/login-admin" },
        createAdmin: { method: "POST", path: "/api/admin/create-admin" },
        logout: { method: "GET", path: "/api/admin/logout-admin" },
      },
      description:
        "Admin login, logout, and creation of new admin accounts. Used by auth flows and Add User when role is admin.",
    },
    {
      service_name: "Admin Profile and Password",
      code_file_path: [
        "client/src/pages/admin/settings/YourProfile.tsx",
        "client/src/pages/admin/settings/ChangePassword.tsx",
        "server/src/routes/admin/admin.routes.ts",
        "server/src/controller/admin.controller.ts",
      ],
      endpoints: {
        getProfile: { method: "GET", path: "/api/admin/profile" },
        updateProfile: { method: "PUT", path: "/api/admin/profile" },
        verifyCurrentPassword: { method: "POST", path: "/api/admin/verify-current-password" },
        changePassword: { method: "POST", path: "/api/admin/change-password" },
      },
      description:
        "Allows admins to view and update their profile and change account password after verifying the current password.",
    },
    {
      service_name: "Category Management",
      code_file_path: [
        "client/src/pages/admin/Categories.tsx",
        "client/src/components/admin/categories/CategoryForm.tsx",
        "client/src/store/slices/categoriesSlice.ts",
        "server/src/routes/category/category.routes.ts",
      ],
      endpoints: {
        create: { method: "POST", path: "/api/category/create-category" },
        update: { method: "PUT", path: "/api/category/update-category/:id" },
        delete: { method: "DELETE", path: "/api/category/delete-category" },
        list: { method: "GET", path: "/api/category/all-categories" },
      },
      description:
        "Create, update, delete, and list course categories used when organizing courses in the admin catalog.",
    },
    {
      service_name: "Course Management",
      code_file_path: [
        "client/src/pages/admin/Courses.tsx",
        "client/src/components/admin/courses/tabs/DetailsTab.tsx",
        "client/src/pages/admin/CourseDetail.tsx",
        "server/src/routes/course/course.routes.ts",
        "server/src/services/Courses/courses.service.ts",
      ],
      endpoints: {
        create: { method: "POST", path: "/api/course/create-course" },
        update: { method: "PUT", path: "/api/course/update-course/:id" },
        delete: { method: "DELETE", path: "/api/course/delete-course" },
        list: { method: "GET", path: "/api/course/all-course" },
        getById: { method: "GET", path: "/api/course/course-by-id" },
      },
      description:
        "Full course CRUD including image upload on create. Course detail hosts tabs for curriculum, sections, materials, batches, learners, pricing, and drip settings.",
    },
    {
      service_name: "Curriculum Management",
      code_file_path: [
        "client/src/pages/admin/Curriculum.tsx",
        "client/src/pages/admin/CurriculumDetail.tsx",
        "client/src/components/admin/courses/tabs/CurriculumTab.tsx",
        "server/src/routes/curriculum/curriculum.routes.ts",
        "server/src/services/Curriculum/curriculum.service.ts",
      ],
      endpoints: {
        create: { method: "POST", path: "/api/curriculum/create-curriculum" },
        update: { method: "PUT", path: "/api/curriculum/update-curriculum/:id" },
        delete: { method: "DELETE", path: "/api/curriculum/delete-curriculum" },
        getByCourse: { method: "GET", path: "/api/curriculum/curriculum-by-course/:course_id" },
      },
      description:
        "Create and maintain curricula linked to courses. Entry point for building section and material trees per course offering.",
    },
    {
      service_name: "Section Management",
      code_file_path: [
        "client/src/pages/admin/Sections.tsx",
        "client/src/components/admin/courses/tabs/SectionsTab.tsx",
        "client/src/components/admin/curriculum/AddSectionForm.tsx",
        "client/src/store/slices/sectionsSlice.ts",
        "server/src/routes/curriculum/curriculum.routes.ts",
      ],
      endpoints: {
        create: { method: "POST", path: "/api/curriculum/create-section" },
        update: { method: "PUT", path: "/api/curriculum/update-section/:id" },
        delete: { method: "DELETE", path: "/api/curriculum/delete-section" },
        reorder: { method: "GET", path: "/api/curriculum/reorder-section" },
      },
      description:
        "Create, edit, delete, and reorder curriculum sections. Supports section ordering within a curriculum.",
    },
    {
      service_name: "Section Automation and Drip",
      code_file_path: [
        "client/src/pages/admin/Sections.tsx",
        "client/src/components/admin/courses/tabs/SectionsTab.tsx",
        "client/src/components/admin/courses/tabs/DripTab.tsx",
        "client/src/hooks/useCurriculumSections.ts",
        "server/src/routes/curriculum/curriculum.routes.ts",
      ],
      endpoints: {
        updateAutomation: { method: "PUT", path: "/api/curriculum/update-section-automation/:id" },
        disableAutomation: { method: "PUT", path: "/api/curriculum/update-section-automation/:id" },
        cleanupMaterialSelected: { method: "POST", path: "/api/curriculum/cleanup-material-selected" },
        enableVideoSchedulesAutomation: {
          method: "POST",
          path: "/api/curriculum/enable-video-schedules-automation/:sectionId",
        },
        enableWebinarSchedulesAutomation: {
          method: "POST",
          path: "/api/curriculum/enable-webinar-schedules-automation/:sectionId",
        },
      },
      description:
        "Configure section-level automation (release timing, monthly schedules, automatic suggestions). Use updateAutomation to enable and disableAutomation to turn off automation. Supports four types: automatic_suggestions (with day/date ranges), video_schedules_for_trainers, monthly_schedule, and webinar_schedules_for_students (sends each material's webinar link to enrolled students on WhatsApp on its scheduled date/weekday instead of showing it in the dashboard).",
    },
    {
      service_name: "Material Management",
      code_file_path: [
        "client/src/pages/admin/Materials.tsx",
        "client/src/components/admin/courses/tabs/MaterialsTab.tsx",
        "client/src/components/admin/curriculum/MaterialForm.tsx",
        "client/src/store/slices/materialsSlice.ts",
        "server/src/routes/curriculum/curriculum.routes.ts",
      ],
      endpoints: {
        create: { method: "POST", path: "/api/curriculum/materials-curriculum" },
        update: { method: "PUT", path: "/api/curriculum/update-materials/:id" },
        setScheduleDate: { method: "PUT", path: "/api/curriculum/update-materials/:id" },
        setMonthlyScheduleDate: { method: "PUT", path: "/api/curriculum/update-materials/:id" },
        delete: { method: "DELETE", path: "/api/curriculum/delete-materials" },
        reorder: { method: "GET", path: "/api/curriculum/reorder-materials" },
      },
      description:
        "Add and manage learning materials (video, document, assignment, etc.) within sections. Use setScheduleDate for video schedule automation visibility dates. Use setMonthlyScheduleDate to set per-student display dates for monthly schedule automation (only the first material needs a date; subsequent materials auto-cascade monthly).",
    },
    {
      service_name: "Admin Material Selection Overrides",
      code_file_path: [
        "client/src/components/admin/courses/UserMaterialSelectionManager.tsx",
        "server/src/routes/curriculum/curriculum.routes.ts",
        "server/src/controller/curriculum.controller.ts",
      ],
      endpoints: {
        changeSelection: { method: "POST", path: "/api/curriculum/admin/change-material-selection" },
        removeFromHistory: { method: "POST", path: "/api/curriculum/admin/remove-from-history" },
        deleteCurrentSelection: { method: "POST", path: "/api/curriculum/admin/delete-current-selection" },
        sectionHistories: { method: "GET", path: "/api/curriculum/admin/section-histories/:sectionId" },
      },
      description:
        "Admin overrides for learner material choices in automatic_suggestions sections: change selection, remove history entries, or clear current selection.",
    },
    {
      service_name: "Batch Management",
      code_file_path: [
        "client/src/pages/admin/Batches.tsx",
        "client/src/components/admin/courses/tabs/BatchesTab.tsx",
        "client/src/services/BatchService.ts",
        "client/src/hooks/useBatchOperations.ts",
        "server/src/routes/batch/batch.routes.ts",
        "server/src/services/Batch/batch.service.ts",
      ],
      endpoints: {
        create: { method: "POST", path: "/api/batch/create-batch" },
        update: { method: "PUT", path: "/api/batch/update-batch/:id" },
        delete: { method: "DELETE", path: "/api/batch/delete-batch/:id" },
        list: { method: "GET", path: "/api/batch/all-batches" },
        byCourse: { method: "GET", path: "/api/batch/batches-by-courseid/:courseId" },
      },
      description:
        "Create and manage batches (title, dates, max students, trainer, course link). Batches tie live delivery and student grouping to courses.",
    },
    {
      service_name: "Batch Student Assignment",
      code_file_path: [
        "client/src/components/admin/BatchStudentManager.tsx",
        "server/src/routes/batch/batch.routes.ts",
        "server/src/controller/batch.controller.ts",
      ],
      endpoints: {
        addOrRemoveStudents: { method: "PUT", path: "/api/batch/update-batch/:id", body: "students[]" },
        availableStudents: { method: "GET", path: "/api/batch/available-students/:courseId" },
        allStudentsByCourse: { method: "GET", path: "/api/batch/all-students-by-course/:courseId" },
      },
      description:
        "Add or remove enrolled learners on a batch by updating the batch students array. Lists students already on the batch and those available to add for the course.",
    },
    {
      service_name: "Batch Schedule Management",
      code_file_path: [
        "client/src/pages/admin/Schedules.tsx",
        "client/src/components/admin/BatchScheduleManager.tsx",
        "client/src/services/BatchService.ts",
        "server/src/routes/batch/batch.routes.ts",
      ],
      endpoints: {
        create: { method: "POST", path: "/api/batch/create-batchschedule" },
        update: { method: "PUT", path: "/api/batch/update-batchschedule/:id" },
        delete: { method: "DELETE", path: "/api/batch/delete-batchschedule/:id" },
        byBatch: { method: "GET", path: "/api/batch/all-batchschedule-by-batchid/:batchId" },
      },
      description:
        "Define recurring weekly schedules (day, start/end time) per batch for live class delivery and Zoom automation.",
    },
    {
      service_name: "Sub-Batch Management",
      code_file_path: [
        "client/src/pages/admin/SubBatch.tsx",
        "client/src/services/SubBatchService.ts",
        "server/src/routes/batch/batch.routes.ts",
        "server/src/services/Batch/subBatch.service.ts",
      ],
      endpoints: {
        create: { method: "POST", path: "/api/batch/create-subbatch" },
        update: { method: "PUT", path: "/api/batch/update-subbatch/:id" },
        delete: { method: "DELETE", path: "/api/batch/delete-subbatch/:id" },
        byBatch: { method: "GET", path: "/api/batch/subbatches-by-batchid/:batchId" },
      },
      description:
        "Create sub-batches under a parent batch for supplementary or split cohort scheduling and reminders.",
    },
    {
      service_name: "Batch Zoom and Meeting Automation",
      code_file_path: [
        "server/src/routes/batch/batch.routes.ts",
        "server/src/controller/batch.controller.ts",
        "server/src/services/BackgroundAutomation/zoomAutomations.service.ts",
        "client/src/components/admin/QuickBatchActions.tsx",
      ],
      endpoints: {
        triggerAutomation: { method: "POST", path: "/api/batch/trigger-automation" },
        triggerClearZoomLinks: { method: "POST", path: "/api/batch/trigger-clear-zoom-links" },
        automationStatus: { method: "GET", path: "/api/batch/automation-status" },
        todaySchedules: { method: "GET", path: "/api/batch/today-schedules" },
      },
      description:
        "Manually trigger Zoom meeting creation automation or clear stale Zoom links for batches. Today Classes and automation status support operational monitoring.",
    },
    {
      service_name: "Manual Recording Fetch",
      code_file_path: [
        "client/src/pages/admin/ManualRecordingFetch.tsx",
        "client/src/services/BatchService.ts",
        "server/src/routes/batch/batch.routes.ts",
      ],
      endpoints: {
        finishedMeetings: { method: "GET", path: "/api/batch/finished-meetings" },
        fetchRecording: { method: "POST", path: "/api/batch/fetch-recording/:batchId" },
      },
      description:
        "Admin tool to list finished meetings missing recordings and manually trigger recording fetch for a batch.",
    },
    {
      service_name: "Supplementary and Extra Classes",
      code_file_path: [
        "client/src/pages/admin/ExtraClasses.tsx",
        "client/src/pages/admin/SupplementaryClasses.tsx",
        "server/src/routes/extraClass/extraClass.routes.ts",
        "server/src/services/extraClass/extraClass.service.ts",
      ],
      endpoints: {
        create: { method: "POST", path: "/api/extra-class/create" },
        update: { method: "PUT", path: "/api/extra-class/update/:id" },
        delete: { method: "DELETE", path: "/api/extra-class/delete/:id" },
        triggerClearZoomLinks: { method: "POST", path: "/api/extra-class/trigger-clear-zoom-links" },
      },
      description:
        "Schedule one-off or supplementary live sessions outside the main batch schedule, with create/update/delete and Zoom link cleanup.",
    },
    {
      service_name: "Learner and User Management",
      code_file_path: [
        "client/src/pages/admin/Learners.tsx",
        "client/src/pages/admin/LearnerDetails.tsx",
        "client/src/pages/admin/Users.tsx",
        "client/src/pages/admin/AddUser.tsx",
        "client/src/components/admin/users/AddUserForm.tsx",
        "server/src/routes/student/student.routes.ts",
      ],
      endpoints: {
        createStudent: { method: "POST", path: "/api/student/create-student" },
        updateStudent: { method: "PUT", path: "/api/student/profile" },
        deleteStudent: { method: "DELETE", path: "/api/student/:id" },
        bulkDeleteStudents: { method: "DELETE", path: "/api/student/bulk/delete" },
        updateStudentProfile: { method: "PUT", path: "/api/student/profile" },
      },
      description:
        "Create learners from admin, view learner details, edit student info (name, email, phone), delete single or bulk students, and inspect enrollments and payments on learner detail pages.",
    },
    {
      service_name: "Trainer and Admin User Management",
      code_file_path: [
        "client/src/pages/admin/AdminsInstructors.tsx",
        "client/src/pages/admin/TrainerDetails.tsx",
        "client/src/components/admin/users/AddUserForm.tsx",
        "server/src/routes/trainer/trainer.routes.ts",
        "server/src/routes/admin/admin.routes.ts",
      ],
      endpoints: {
        createTrainer: { method: "POST", path: "/api/trainer/create-trainer" },
        updateTrainer: { method: "PUT", path: "/api/trainer/profile" },
        changeTrainerPassword: { method: "POST", path: "/api/trainer/change-password" },
        deleteTrainer: { method: "DELETE", path: "/api/trainer/:id" },
        createAdmin: { method: "POST", path: "/api/admin/create-admin" },
      },
      description:
        "Create trainers and admins, list staff, edit trainer info (name, email, phone, password), delete trainers, and view trainer course assignments.",
    },
    {
      service_name: "Manual Enrollment",
      code_file_path: [
        "client/src/pages/admin/ManualEnrollment.tsx",
        "server/src/routes/enrollment/enrollment.routes.ts",
        "server/src/controller/adminEnrollment.controller.ts",
        "server/src/services/Enrollment/monthlyScheduleAutomation.service.ts",
      ],
      endpoints: {
        createEnrollment: { method: "POST", path: "/api/enrollment/admin/create" },
        addCourseToUser: { method: "PATCH", path: "/api/admin/users/:userId/add-course" },
      },
      description:
        "Manually enroll a student in a course with optional batch, pricing plan, status, payment status, and expire date. Updates student profile courses array and triggers monthly material scheduling when applicable.",
    },
    {
      service_name: "Enrollment Lifecycle Management",
      code_file_path: [
        "client/src/pages/admin/reports/EnrollmentReport.tsx",
        "server/src/routes/enrollment/enrollment.routes.ts",
        "server/src/controller/enrollment.controller.ts",
      ],
      endpoints: {
        list: { method: "GET", path: "/api/enrollment/admin/all" },
        stats: { method: "GET", path: "/api/enrollment/admin/stats" },
        updateEnrollment: { method: "PATCH", path: "/api/enrollment/:id/status" },
        updateStatus: { method: "PATCH", path: "/api/enrollment/:id/status" },
        updatePaymentStatus: { method: "PATCH", path: "/api/enrollment/:id/payment-status" },
        expire: { method: "PATCH", path: "/api/enrollment/:id/expire" },
        updateExpireDate: { method: "PATCH", path: "/api/enrollment/:id/expire-date" },
        delete: { method: "DELETE", path: "/api/enrollment/:id" },
        bulkDelete: { method: "DELETE", path: "/api/enrollment/bulk/delete" },
        triggerExpirationCheck: { method: "POST", path: "/api/enrollment/admin/trigger-expiration-check" },
      },
      description:
        "View, edit enrollment status/payment/expiry (by student and course), expire, and delete enrollments from admin reports. Supports manual trigger of enrollment expiration background job.",
    },
    {
      service_name: "Payments Admin and Razorpay",
      code_file_path: [
        "client/src/pages/admin/Payments.tsx",
        "client/src/pages/admin/reports/PaymentsReport.tsx",
        "client/src/pages/admin/sales/PaymentTransactions.tsx",
        "server/src/routes/payments/payments.routes.ts",
      ],
      endpoints: {
        createOrder: { method: "POST", path: "/api/payments/razorpay/order" },
        verifyPayment: { method: "POST", path: "/api/payments/razorpay/verify" },
        listPayments: { method: "GET", path: "/api/payments/admin/all" },
        paymentStats: { method: "GET", path: "/api/payments/admin/stats" },
        paymentChart: { method: "GET", path: "/api/payments/admin/chart" },
      },
      description:
        "Admin visibility into payment transactions and stats. Razorpay order create/verify used when completing or recording payments.",
    },
    {
      service_name: "Recordings Admin",
      code_file_path: [
        "client/src/pages/admin/Recordings.tsx",
        "client/src/hooks/useRecordings.ts",
        "server/src/routes/recording/recording.routes.ts",
      ],
      endpoints: {
        listAll: { method: "GET", path: "/api/recording/admin/all" },
      },
      description:
        "Read-only admin library of class recordings across batches and courses.",
    },
    {
      service_name: "Admin Dashboard",
      code_file_path: [
        "client/src/pages/admin/Dashboard.tsx",
        "server/src/routes/dashboard/dashboard.routes.ts",
      ],
      endpoints: {
        stats: { method: "GET", path: "/api/dashboard/stats" },
        recentActivity: { method: "GET", path: "/api/dashboard/recent-activity" },
      },
      description:
        "Aggregate stats and recent activity for the admin home dashboard.",
    },
    {
      service_name: "Mandatory Info Configuration",
      code_file_path: [
        "server/src/routes/mandatoryInfo/mandatoryInfo.route.ts",
        "server/src/controller/mandatoryInfo.controller.ts",
      ],
      endpoints: {
        update: { method: "POST", path: "/api/mandatory-info/update" },
      },
      description:
        "Update org-wide mandatory student onboarding fields (shared with student portal mandatory-info flow).",
    },
    {
      service_name: "Admin Reports",
      code_file_path: [
        "client/src/pages/admin/reports/EnrollmentReport.tsx",
        "client/src/pages/admin/reports/CourseWiseEnrollmentsReport.tsx",
        "client/src/pages/admin/reports/AttendanceReport.tsx",
        "client/src/pages/admin/reports/SalesReport.tsx",
        "client/src/pages/admin/reports/PromoCodeStatisticsReport.tsx",
      ],
      description:
        "Reporting views for enrollments, course-wise enrollments, attendance, sales, and promo code statistics. Enrollment report uses Express enrollment APIs; others may be read-only or partial integrations.",
    },
    {
      service_name: "Admin Settings Placeholders",
      code_file_path: [
        "client/src/pages/admin/settings/Branches.tsx",
        "client/src/pages/admin/settings/EmailNotification.tsx",
        "client/src/pages/admin/settings/SmsNotification.tsx",
        "client/src/pages/admin/settings/FieldCustomisation.tsx",
        "client/src/pages/admin/settings/GeneralPreferences.tsx",
        "client/src/pages/admin/settings/RolesPermissions.tsx",
        "client/src/pages/admin/settings/WebsiteAppSetup.tsx",
      ],
      description:
        "Settings UI sections for branches, notifications, field customisation, roles, and website setup. Most are not wired to Express write APIs yet (profile and password are exceptions).",
    },
    {
      service_name: "Common Password Recovery",
      code_file_path: [
        "server/src/routes/common/common.routes.ts",
        "client/src/lib/api-config.ts",
      ],
      endpoints: {
        forgotPassword: { method: "POST", path: "/api/common/forgot-password" },
        verifyOtp: { method: "POST", path: "/api/common/verify-forgot-password-otp" },
        resetPassword: { method: "POST", path: "/api/common/reset-password" },
      },
      description:
        "Shared forgot-password and reset flow usable by admin accounts (and other roles) via common auth endpoints.",
    },
  ],
};

export default adminPortalServicesConfig;
