import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
import Courses from '@/pages/Courses';
import CourseDetail from '@/pages/CourseDetail';
import Login from '@/pages/auth/Login';
import Signup from '@/pages/auth/Signup';
import OTPVerification from '@/pages/auth/OTPVerification';
import ForgotPassword from '@/pages/auth/ForgotPassword';
import VerifyForgotPasswordOtp from '@/pages/auth/VerifyForgotPasswordOtp';
import ResetPassword from '@/pages/auth/ResetPassword';
import NotFound from '@/pages/NotFound';
import CheckoutPage from '@/pages/checkout';
import RenewalPayment from '@/pages/RenewalPayment';
import PaymentSuccess from '@/pages/PaymentSuccess';
import PaymentFailure from '@/pages/PaymentFailure';
import BatchSelection from '@/pages/BatchSelection';
import FunnelPage from '@/pages/funnel/FunnelPage';
import AdvertisementPage from '@/pages/AdvertisementPage';
// PWA install prompt temporarily disabled — clients should not see an install
// option for now. Re-enable by restoring this import and the <PWAInstallPrompt />
// render below (and switch the manifest `display` back to "standalone" in
// vite.config.ts).
// import PWAInstallPrompt from "./PWAInstallPrompt";



// Student pages
import StudentDashboard from '@/pages/student/Dashboard';
import EnrolledCourses from '@/pages/student/EnrolledCourses';
import CourseContent from '@/pages/student/CourseContent';
import ClassSchedules from '@/pages/student/ClassSchedules';
import UpcomingClasses from '@/pages/student/UpcomingClasses';
import ExtraClasses from '@/pages/student/ExtraClasses';
import QuizAttempts from '@/pages/student/QuizAttempts';
import QuestionAnswer from '@/pages/student/QuestionAnswer';
import Reviews from '@/pages/student/Reviews';
import Wishlist from '@/pages/student/Wishlist';
import Subscriptions from '@/pages/student/Subscriptions';
import Profile from '@/pages/student/Profile';
import Settings from '@/pages/student/Settings';
import Recordings from '@/pages/student/Recordings';
import MandatoryInfoPage from '@/pages/student/MandatoryInfoPage';



// Admin pages
import AdminDashboard from '@/pages/admin/Dashboard';
import AdminCourses from '@/pages/admin/Courses';
import { default as AdminCourseDetail } from '@/pages/admin/CourseDetail';
import CurriculumDetail from '@/pages/admin/CurriculumDetail';
import Batches from '@/pages/admin/Batches';
import SubBatchPage from '@/pages/admin/SubBatch';
import SupplementaryClasses from '@/pages/admin/SupplementaryClasses';
import Schedules from '@/pages/admin/Schedules';
import Sessions from '@/pages/admin/Sessions';
import Curriculum from '@/pages/admin/Curriculum';
import Sections from '@/pages/admin/Sections';
import Materials from '@/pages/admin/Materials';
import Submissions from '@/pages/admin/Submissions';
import AdminRecordings from '@/pages/admin/Recordings';
import ManualRecordingFetch from '@/pages/admin/ManualRecordingFetch';
import TodayClasses from '@/pages/admin/TodayClasses';
import WhatsappLogs from '@/pages/admin/WhatsappLogs';
import AutomationControlPanel from '@/pages/admin/AutomationControlPanel';
import Integrations from '@/pages/admin/Integrations';
import Learners from '@/pages/admin/Learners';
import LearnerDetails from '@/pages/admin/LearnerDetails';
import AddUser from '@/pages/admin/AddUser';
import AdminsInstructors from '@/pages/admin/AdminsInstructors';
import TrainerDetails from '@/pages/admin/TrainerDetails';
import NewEnrollment from '@/pages/admin/NewEnrollment';
import ManualEnrollment from '@/pages/admin/ManualEnrollment';
import Categories from '@/pages/admin/Categories';
import CategoriesPage from '@/pages/admin/CategoriesPage';
import Payments from '@/pages/admin/Payments';
import Marketing from '@/pages/admin/Marketing';
import AdminMandates from '@/pages/admin/Mandates';
import Users from '@/pages/admin/Users';
import AdminSettings from '@/pages/admin/Settings';

// Admin reports
import EnrollmentReport from '@/pages/admin/reports/EnrollmentReport';
import CourseWiseEnrollmentsReport from '@/pages/admin/reports/CourseWiseEnrollmentsReport';
import SalesReport from '@/pages/admin/reports/SalesReport';
import PromoCodeStatisticsReport from '@/pages/admin/reports/PromoCodeStatisticsReport';
import PaymentsReport from '@/pages/admin/reports/PaymentsReport';
import AttendanceReport from '@/pages/admin/reports/AttendanceReport';

// Admin settings pages
import Branches from '@/pages/admin/settings/Branches';
import ChangePassword from '@/pages/admin/settings/ChangePassword';
import EmailNotification from '@/pages/admin/settings/EmailNotification';
import FieldCustomisation from '@/pages/admin/settings/FieldCustomisation';
import GeneralPreferences from '@/pages/admin/settings/GeneralPreferences';
import RolesPermissions from '@/pages/admin/settings/RolesPermissions';
import SmsNotification from '@/pages/admin/settings/SmsNotification';
import WebsiteAppSetup from '@/pages/admin/settings/WebsiteAppSetup';
import YourProfile from '@/pages/admin/settings/YourProfile';

// Admin sales pages
import PaymentTransactions from '@/pages/admin/sales/PaymentTransactions';
import PaymentSettlements from '@/pages/admin/sales/PaymentSettlements';
import FeeDetails from '@/pages/admin/sales/FeeDetails';
import PromoCodes from '@/pages/admin/sales/PromoCodes';

import RouteGuard from '@/components/admin/RouteGuard';
import ImpersonationBanner from '@/components/ImpersonationBanner';
import StudentLayout from '@/components/student/StudentLayout';
import AdminLayout from '@/components/admin/AdminLayout';
import TrainerLayout from '@/components/trainer/TrainerLayout';

// Trainer pages
import TrainerDashboard from '@/pages/trainer/Dashboard';
import TrainerProfile from '@/pages/trainer/Profile';
import TrainerCourses from '@/pages/trainer/Courses';
import TrainerCourseDetail from './pages/trainer/CourseDetail';
import TrainerBatches from '@/pages/trainer/Batches';
import TrainerSchedule from '@/pages/trainer/TrainerSchedule';
import TrainerRecordings from '@/pages/trainer/Recordings';
import TrainerAttendance from '@/pages/trainer/Attendance';
import TrainerReports from '@/pages/trainer/Reports';
import TrainerSettings from '@/pages/trainer/Settings';
import TrainerSupplementaryClasses from '@/pages/trainer/SupplementaryClasses';

// Carries the query string (gclid, utm_*, ?d=) through the legacy /p101 alias.
function FunnelRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/f/${import.meta.env.VITE_FUNNEL_DEFAULT_SLUG || 'p101'}${search}`} replace />;
}

function App() {
  return (
    <>
      <Toaster />
      <ImpersonationBanner />
      <Routes>
        {/* Public Pages */}
        {/* Home page removed — the login page is now the entry point. */}
        <Route path="/" element={<Navigate to="/auth/login" replace />} />
        <Route path="/courses" element={<Courses />} />
        {/* /privacy and /terms are deliberately NOT client routes. They are
            served as real HTML by the server (routes/legal/legal.routes.ts)
            because Google fetches the privacy URL during OAuth verification
            without running JavaScript. Link to them with a plain <a href>, not
            <Link>, so the browser does a full request to the server. */}
        {/* Marketing funnels. /f/:slug is the shareable link that goes in ads.
            /p101 was the original standalone page; it now redirects to the
            configured default funnel so links already shared keep working. */}
        <Route path="/f/:slug" element={<FunnelPage />} />
        {/* Deep link straight to the plan screen, for the "Continue my plan"
            button in the demo-class WhatsApp message. A real path rather than
            ?screen=plan because a WhatsApp url button appends its variable to
            a fixed base, and a "?" inside that variable is unreliable. Safe to
            expose: the plan screen is auth-gated like every screen past the
            quiz, so this shows the funnel's own OTP card to a stranger. */}
        <Route path="/f/:slug/plan" element={<FunnelPage initialScreen="plan" />} />
        <Route path="/ad/:slug" element={<AdvertisementPage />} />
        <Route
          path="/p101"
          element={<FunnelRedirect />}
        />

        <Route path="/course/:id" element={<CourseDetail />} />
        <Route path="/course-link/:token" element={<CourseDetail />} />

        <Route path="/course/:id" element={<CourseDetail />} /> 
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/renew" element={<RenewalPayment />} />
        <Route path="/payment/success" element={<PaymentSuccess />} />
        <Route path="/payment/failure" element={<PaymentFailure />} />
        <Route path="/batch-selection" element={<BatchSelection />} />

        <Route path="/auth/login" element={<Login />} />
        <Route path="/auth/signup" element={<Signup />} />
        <Route path="/auth/otp-verification" element={<OTPVerification />} />
        <Route path="/auth/forgot-password" element={<ForgotPassword />} />
        <Route path="/auth/verify-forgot-password-otp" element={<VerifyForgotPasswordOtp />} />
        <Route path="/auth/reset-password" element={<ResetPassword />} />
        <Route path="/auth/mandatory-info" element={<MandatoryInfoPage />} />


        {/* Payment Routes */}
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/payment/success/:id" element={<PaymentSuccess />} />





        {/* Student Routes */}
        <Route path="/student" element={<StudentLayout />}>
          <Route index element={<StudentDashboard />} />
          <Route path="dashboard" element={<StudentDashboard />} />
          <Route path="mandatory-info" element={<MandatoryInfoPage />} />
          <Route path="courses" element={<EnrolledCourses />} />
          <Route path="courses/:id" element={<CourseContent />} />
          <Route path="extra-class" element={<ExtraClasses />} />
          <Route path="schedules" element={<ClassSchedules />} />
          <Route path="upcoming-classes" element={<UpcomingClasses />} />
          <Route path="recordings" element={<Recordings />} />
          <Route path="quiz-attempts" element={<QuizAttempts />} />
          <Route path="qa" element={<QuestionAnswer />} />
          <Route path="reviews" element={<Reviews />} />
          <Route path="wishlist" element={<Wishlist />} />
          <Route path="subscriptions" element={<Subscriptions />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
        </Route>

        {/* Trainer Routes */}
        <Route path="/trainer" element={<TrainerLayout />}>
          <Route index element={<TrainerDashboard />} />
          <Route path="dashboard" element={<TrainerDashboard />} />
          <Route path="profile" element={<TrainerProfile />} />
          <Route path="courses" element={<TrainerCourses />} />
          <Route path="courses/:id" element={<TrainerCourseDetail />} />
          <Route path="batches" element={<TrainerBatches />} />
          <Route path="schedule" element={<TrainerSchedule />} />
          <Route path="recordings" element={<TrainerRecordings />} />
          <Route path="attendance" element={<TrainerAttendance />} />
          <Route path="reports" element={<TrainerReports />} />
          <Route path="settings" element={<TrainerSettings />} />
          <Route path="supplementary-classes" element={<TrainerSupplementaryClasses />} />
        </Route>

        {/* Admin Routes */}
        <Route path="/admin" element={<RouteGuard roles={['admin']} />}>
          <Route index element={<AdminLayout><AdminDashboard /></AdminLayout>} />
          <Route path="dashboard" element={<AdminLayout><AdminDashboard /></AdminLayout>} />
          <Route path="courses" element={<AdminLayout><AdminCourses /></AdminLayout>} />
          <Route path="courses/:id" element={<AdminLayout><AdminCourseDetail /></AdminLayout>} />
          <Route path="curriculum/:id" element={<AdminLayout><CurriculumDetail /></AdminLayout>} />
          <Route path="course-detail/:id" element={<AdminLayout><AdminCourseDetail /></AdminLayout>} />
          <Route path="batches" element={<AdminLayout><Batches /></AdminLayout>} />
          <Route path="supplementary-classes" element={<AdminLayout><SupplementaryClasses /></AdminLayout>} />
          <Route path="subbatch" element={<AdminLayout><SubBatchPage /></AdminLayout>} />
          <Route path="today-classes" element={<AdminLayout><TodayClasses /></AdminLayout>} />
          <Route path="whatsapp-logs" element={<AdminLayout><WhatsappLogs /></AdminLayout>} />
          <Route path="settings/automation-control-panel" element={<AdminLayout><AutomationControlPanel /></AdminLayout>} />
          <Route path="schedules" element={<AdminLayout><Schedules /></AdminLayout>} />
          <Route path="sessions" element={<AdminLayout><Sessions /></AdminLayout>} />
          <Route path="curriculum" element={<AdminLayout><Curriculum /></AdminLayout>} />
          <Route path="sections/:curriculumId" element={<AdminLayout><Sections /></AdminLayout>} />
          <Route path="materials/:sectionId" element={<AdminLayout><Materials /></AdminLayout>} />
          <Route path="submissions" element={<AdminLayout><Submissions /></AdminLayout>} />
          <Route path="recordings" element={<AdminLayout><AdminRecordings /></AdminLayout>} />
          <Route path="manual-recording-fetch" element={<AdminLayout><ManualRecordingFetch /></AdminLayout>} />
          <Route path="integrations" element={<AdminLayout><Integrations /></AdminLayout>} />

          {/* Users section routes - Fixed to match sidebar paths */}
          <Route path="users" element={<AdminLayout><Users /></AdminLayout>} />
          <Route path="learners" element={<AdminLayout><Learners /></AdminLayout>} />
          <Route path="learners/add" element={<AdminLayout><AddUser /></AdminLayout>} />
          <Route path="learners/:id" element={<AdminLayout><LearnerDetails /></AdminLayout>} />
          <Route path="admins-instructors" element={<AdminLayout><AdminsInstructors /></AdminLayout>} />

          <Route path="new-enrollment" element={<AdminLayout><NewEnrollment /></AdminLayout>} />
          <Route path="manual-enrollment" element={<AdminLayout><ManualEnrollment /></AdminLayout>} />


          <Route path="admins-instructors/:id" element={<AdminLayout><TrainerDetails /></AdminLayout>} />
          

          <Route path="categories" element={<AdminLayout><Categories /></AdminLayout>} />
          <Route path="categories-page" element={<AdminLayout><CategoriesPage /></AdminLayout>} />
          <Route path="payments" element={<AdminLayout><Payments /></AdminLayout>} />
          {/* Marketing funnels + the UPI Autopay mandate ops view. */}
          <Route path="marketing" element={<AdminLayout><Marketing /></AdminLayout>} />
          <Route path="funnels" element={<Navigate to="/admin/marketing?tab=funnels" replace />} />
          <Route path="advertisement-pages" element={<Navigate to="/admin/marketing?tab=advertisements" replace />} />
          <Route path="mandates" element={<AdminLayout><AdminMandates /></AdminLayout>} />
          <Route path="settings" element={<Navigate to="/admin/settings/your-profile" replace />} />

          {/* Admin Reports */}
          <Route path="reports/enrollments" element={<AdminLayout><EnrollmentReport /></AdminLayout>} />
          <Route path="reports/course-wise-enrollments" element={<AdminLayout><CourseWiseEnrollmentsReport /></AdminLayout>} />
          <Route path="reports/sales" element={<AdminLayout><SalesReport /></AdminLayout>} />
          <Route path="reports/promo-code-statistics" element={<AdminLayout><PromoCodeStatisticsReport /></AdminLayout>} />
          <Route path="reports/payments" element={<AdminLayout><PaymentsReport /></AdminLayout>} />
          <Route path="reports/attendance" element={<AdminLayout><AttendanceReport /></AdminLayout>} />

          {/* Admin Settings */}
          <Route path="settings/branches" element={<AdminLayout><Branches /></AdminLayout>} />
          <Route path="settings/change-password" element={<AdminLayout><ChangePassword /></AdminLayout>} />
          <Route path="settings/email-notification" element={<AdminLayout><EmailNotification /></AdminLayout>} />
          <Route path="settings/field-customisation" element={<AdminLayout><FieldCustomisation /></AdminLayout>} />
          <Route path="settings/general-preferences" element={<AdminLayout><GeneralPreferences /></AdminLayout>} />
          <Route path="settings/roles-permissions" element={<AdminLayout><RolesPermissions /></AdminLayout>} />
          <Route path="settings/sms-notification" element={<AdminLayout><SmsNotification /></AdminLayout>} />
          <Route path="settings/website-app-setup" element={<AdminLayout><WebsiteAppSetup /></AdminLayout>} />
          <Route path="settings/your-profile" element={<AdminLayout><YourProfile /></AdminLayout>} />

          {/* Admin Sales */}
          <Route path="sales/transactions" element={<AdminLayout><PaymentTransactions /></AdminLayout>} />
          <Route path="sales/settlements" element={<AdminLayout><PaymentSettlements /></AdminLayout>} />
          <Route path="sales/fee-details" element={<AdminLayout><FeeDetails /></AdminLayout>} />
          <Route path="sales/promo-codes" element={<AdminLayout><PromoCodes /></AdminLayout>} />
        </Route>

        {/* Not Found Page */}
        <Route path="*" element={<NotFound />} />
      </Routes>
      {/* PWA install prompt temporarily disabled (see import note above). */}
      {/* <PWAInstallPrompt /> */}
    </>
  );
}

export default App;
