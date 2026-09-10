const studentPortalServicesConfig = {
  context: "Student-only capabilities mapped from client routes, hooks, and backend endpoints.",
  services: [
    
    {
      service_name: "Funnel Passwordless Signup and Autopay Checkout",
      code_file_path: [
        "client/src/pages/funnel/FunnelPage.tsx",
        "client/src/pages/funnel/useFunnelRegistration.ts",
        "client/src/components/funnel/p101/FunnelAuthGate.tsx",
        "client/src/services/subscriptionCheckout.ts",
        "server/src/services/Funnel/funnelRegister.service.ts",
        "server/src/repository/Users/funnelRegister.repository.ts",
        "server/src/models/Funnel/funnelLead.model.ts"
      ],
      endpoints: {
        funnelRegister: { method: "POST", path: "/api/student/funnel-register" },
        funnelProfile: { method: "POST", path: "/api/student/funnel-profile" },
        loginOtp: { method: "POST", path: "/api/student/login-otp" },
        verifyLoginOtp: { method: "POST", path: "/api/student/verify-login-otp" },
        subscriptionCreate: { method: "POST", path: "/api/payments/razorpay/subscription" },
        subscriptionStatus: { method: "GET", path: "/api/payments/razorpay/subscription/:localId/status" },
        mySubscriptions: { method: "GET", path: "/api/payments/subscriptions/mine" }
      },
      description:
        "The marketing funnel's student-facing half. The quiz is public up to its final contact step, which " +
        "registers a passwordless student from a name and WhatsApp number and logs them in — but only when " +
        "the number is new; a number we already know gets an OTP instead, so typing a stranger's number can " +
        "never hand over their account. Quiz answers are stored as a FunnelLead and written through to the " +
        "real profile fields (pregnancy stage, trimester, week, due date), so the mandatory-info form never " +
        "re-asks. Screens after the quiz require a session, and the money step additionally requires the " +
        "phone to have been proven by OTP. Returning users sign in by OTP only, no password."
    },{
      service_name: "Student Access Guard",
      code_file_path: [
        "client/src/App.tsx",
        "client/src/components/student/StudentLayout.tsx"
      ],
      description: "Enforces student-only access to the /student route tree. Redirects unauthenticated users to login and blocks non-student roles from opening student portal pages."
    },
    {
      service_name: "Dashboard Live Classes",
      code_file_path: [
        "client/src/pages/student/Dashboard.tsx",
        "server/src/routes/batch/batch.routes.ts",
        "server/src/controller/batch.controller.ts",
        "server/src/repository/batch/batch.repository.ts"
      ],
      description: "Shows live and upcoming classes on the student dashboard and enables Join actions when class timing qualifies. Uses student schedule APIs that resolve only valid enrollments and assigned batches."
    },
    {
      service_name: "Student Class Schedules",
      code_file_path: [
        "client/src/pages/student/ClassSchedules.tsx",
        "client/src/pages/student/UpcomingClasses.tsx",
        "server/src/routes/batch/batch.routes.ts",
        "server/src/controller/batch.controller.ts"
      ],
      description: "Provides schedule views for upcoming and ongoing classes. Students can inspect date/time details and open meeting links from dedicated schedule-focused pages."
    },
    {
      service_name: "Upcoming Meetings Feed",
      code_file_path: [
        "server/src/routes/batch/batch.routes.ts",
        "server/src/controller/batch.controller.ts",
        "server/src/repository/batch/batch.repository.ts"
      ],
      description: "Exposes a backend endpoint for upcoming student meetings with future-time filtering. Supports delivery of latest meeting links even when meeting details are updated."
    },
    {
      service_name: "Course Content Experience",
      code_file_path: [
        "client/src/pages/student/CourseContent.tsx",
        "server/src/routes/enrollment/enrollment.routes.ts",
        "server/src/routes/student/student.routes.ts",
        "server/src/repository/Users/student.repository.ts"
      ],
      description: "Powers course detail access for enrolled students, including access checks for payment and expiry state. Handles learner actions like opening curriculum sections, recordings, and schedule blocks for a course."
    },
    {
      service_name: "Curriculum and Material Access",
      code_file_path: [
        "client/src/hooks/useCurriculumSections.ts",
        "client/src/pages/student/CourseContent.tsx",
        "server/src/routes/curriculum/curriculum.routes.ts",
        "server/src/controller/curriculum.controller.ts"
      ],
      description: "Delivers student-visible materials (video, document, assignment, and related content) based on display eligibility and automation rules. Allows opening learning assets in modal or external views depending on type."
    },
    {
      service_name: "Material Selection Automation",
      code_file_path: [
        "client/src/components/student/MaterialSelectionDialog.tsx",
        "client/src/pages/student/CourseContent.tsx",
        "server/src/routes/curriculum/curriculum.routes.ts",
        "server/src/controller/curriculum.controller.ts"
      ],
      description: "Enables student choice in sections configured with automation suggestions. Students can select one material option and the system records that selection for progression and visibility control."
    },
    {
      service_name: "Student Recordings Library",
      code_file_path: [
        "client/src/pages/student/Recordings.tsx",
        "client/src/components/student/RecordingsTab.tsx",
        "client/src/hooks/useRecordingData.ts",
        "server/src/routes/recording/recording.routes.ts",
        "server/src/controller/recording.controller.ts",
        "server/src/repository/Recording/recording.repository.ts"
      ],
      description: "Lists available recording links for students with pagination and refresh controls. Supports recording passwords where provided and hides expired recordings according to backend expiry rules."
    },
    {
      service_name: "Extra Classes and Supplementary Sessions",
      code_file_path: [
        "client/src/pages/student/ExtraClasses.tsx",
        "client/src/services/SubBatchService.ts",
        "server/src/routes/extraClass/extraClass.routes.ts",
        "server/src/controller/extraClass.controller.ts",
        "server/src/repository/extraClass/extraClass.repository.ts"
      ],
      description: "Shows student-specific extra classes and sub-batch sessions, including meeting schedules, join links, and recording metadata. Combines supplementary learning sessions beyond primary course batches."
    },
    {
      service_name: "Enrollment and Course Status",
      code_file_path: [
        "client/src/pages/student/EnrolledCourses.tsx",
        "server/src/routes/student/student.routes.ts",
        "server/src/repository/Users/student.repository.ts"
      ],
      description: "Builds student course cards with active/completed/expired status and course-level metadata used for navigation and renewal prompts. Drives the enrolled course inventory visible to each learner."
    },
    {
      service_name: "Subscriptions and Payment History",
      code_file_path: [
        "client/src/pages/student/Subscriptions.tsx",
        "client/src/pages/student/Settings.tsx",
        "server/src/routes/student/student.routes.ts",
        "server/src/repository/Users/student.repository.ts"
      ],
      description: "Displays payment and subscription records, including paid, pending, and validity indicators for student plans. Gives students visibility into transaction history and payment state for enrolled offerings."
    },
    {
      service_name: "Student Payment Completion Flow",
      code_file_path: [
        "client/src/services/PaymentService.ts",
        "client/supabase/functions/payment-api/index.js"
      ],
      description: "Handles student-side payment continuation for pending transactions via the portal payment flow. Connects frontend actions to payment orchestration endpoints used by the student interface."
    },
    {
      service_name: "Profile Management",
      code_file_path: [
        "client/src/pages/student/Profile.tsx",
        "client/src/hooks/useStudentProfile.ts",
        "server/src/routes/student/student.routes.ts",
        "server/src/controller/student.controller.ts",
        "server/src/repository/Users/student.repository.ts"
      ],
      description: "Allows students to view and update profile details such as name, phone, and pregnancy-related fields. Persists personal data changes through student profile APIs."
    },
    {
      service_name: "Password Verification and Change",
      code_file_path: [
        "client/src/pages/student/Settings.tsx",
        "server/src/routes/student/student.routes.ts",
        "server/src/controller/student.controller.ts",
        "server/src/repository/Users/student.repository.ts"
      ],
      description: "Supports account security operations where students can verify current password and update to a new password, subject to account-type restrictions implemented in backend logic."
    },
    {
      service_name: "Mandatory Student Info Onboarding",
      code_file_path: [
        "client/src/pages/student/MandatoryInfoPage.tsx",
        "server/src/routes/mandatoryInfo/mandatoryInfo.route.ts",
        "server/src/controller/mandatoryInfo.controller.ts"
      ],
      description: "Captures required onboarding fields (such as contact and pregnancy information) before full student portal usage. Ensures minimum profile completeness for downstream academic and communication workflows."
    }
  ]
};

export default studentPortalServicesConfig;
