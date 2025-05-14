
import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from '@/components/ui/toaster';
import Index from '@/pages/Index';
import Courses from '@/pages/Courses';
import CourseDetail from '@/pages/CourseDetail';
import Login from '@/pages/auth/Login';
import Signup from '@/pages/auth/Signup';
import NotFound from '@/pages/NotFound';

// Student pages
import StudentDashboard from '@/pages/student/Dashboard';
import EnrolledCourses from '@/pages/student/EnrolledCourses';
import CourseContent from '@/pages/student/CourseContent';
import Calendar from '@/pages/student/Calendar';
import QuizAttempts from '@/pages/student/QuizAttempts';
import QuestionAnswer from '@/pages/student/QuestionAnswer';
import Reviews from '@/pages/student/Reviews';
import Wishlist from '@/pages/student/Wishlist';
import Subscriptions from '@/pages/student/Subscriptions';
import OrderHistory from '@/pages/student/OrderHistory';
import Profile from '@/pages/student/Profile';
import Settings from '@/pages/student/Settings';

// Admin pages
import AdminDashboard from '@/pages/admin/Dashboard';
import AdminCourses from '@/pages/admin/Courses';
import { default as AdminCourseDetail } from '@/pages/admin/CourseDetail';
import CurriculumDetail from '@/pages/admin/CurriculumDetail';
import Batches from '@/pages/admin/Batches';
import Sessions from '@/pages/admin/Sessions';
import Curriculum from '@/pages/admin/Curriculum';
import Submissions from '@/pages/admin/Submissions';
import Recordings from '@/pages/admin/Recordings';
import Integrations from '@/pages/admin/Integrations';
import Learners from '@/pages/admin/Learners';
import NewEnrollment from '@/pages/admin/NewEnrollment';
import AdminsInstructors from '@/pages/admin/AdminsInstructors';
import Categories from '@/pages/admin/Categories';
import CategoriesPage from '@/pages/admin/CategoriesPage';
import Payments from '@/pages/admin/Payments';
import Users from '@/pages/admin/Users';
import AdminSettings from '@/pages/admin/Settings';

// Admin reports
import EnrollmentsReport from '@/pages/admin/reports/EnrollmentsReport';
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
import StudentLayout from '@/components/student/StudentLayout';

function App() {
  return (
    <>
      <Toaster />
      <Routes>
        {/* Public Pages */}
        <Route path="/" element={<Index />} />
        <Route path="/courses" element={<Courses />} />
        <Route path="/course/:id" element={<CourseDetail />} /> 
        <Route path="/auth/login" element={<Login />} />
        <Route path="/auth/signup" element={<Signup />} />

        {/* Student Routes */}
        <Route path="/student" element={<StudentLayout />}>
          <Route index element={<StudentDashboard />} />
          <Route path="dashboard" element={<StudentDashboard />} />
          <Route path="courses" element={<EnrolledCourses />} />
          <Route path="courses/:id" element={<CourseContent />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="quiz-attempts" element={<QuizAttempts />} />
          <Route path="qa" element={<QuestionAnswer />} />
          <Route path="reviews" element={<Reviews />} />
          <Route path="wishlist" element={<Wishlist />} />
          <Route path="subscriptions" element={<Subscriptions />} />
          <Route path="order-history" element={<OrderHistory />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
        </Route>

        {/* Admin Routes */}
        <Route path="/admin" element={<RouteGuard roles={['admin']} />}>
          <Route index element={<AdminDashboard />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="courses" element={<AdminCourses />} />
          <Route path="courses/:id" element={<AdminCourseDetail />} />
          <Route path="curriculum/:id" element={<CurriculumDetail />} />
          {/* Add the course-detail route that redirects to the main courses/:id route */}
          <Route path="course-detail/:id" element={<AdminCourseDetail />} />
          <Route path="batches" element={<Batches />} />
          <Route path="sessions" element={<Sessions />} />
          <Route path="curriculum" element={<Curriculum />} />
          <Route path="submissions" element={<Submissions />} />
          <Route path="recordings" element={<Recordings />} />
          <Route path="integrations" element={<Integrations />} />
          <Route path="learners" element={<Learners />} />
          <Route path="new-enrollment" element={<NewEnrollment />} />
          <Route path="admins-instructors" element={<AdminsInstructors />} />
          <Route path="categories" element={<Categories />} />
          <Route path="categories-page" element={<CategoriesPage />} />
          <Route path="payments" element={<Payments />} />
          <Route path="users" element={<Users />} />
          <Route path="settings" element={<AdminSettings />} />

          {/* Admin Reports */}
          <Route path="reports/enrollments" element={<EnrollmentsReport />} />
          <Route path="reports/course-wise-enrollments" element={<CourseWiseEnrollmentsReport />} />
          <Route path="reports/sales" element={<SalesReport />} />
          <Route path="reports/promo-code-statistics" element={<PromoCodeStatisticsReport />} />
          <Route path="reports/payments" element={<PaymentsReport />} />
          <Route path="reports/attendance" element={<AttendanceReport />} />

          {/* Admin Settings */}
          <Route path="settings/branches" element={<Branches />} />
          <Route path="settings/change-password" element={<ChangePassword />} />
          <Route path="settings/email-notification" element={<EmailNotification />} />
          <Route path="settings/field-customisation" element={<FieldCustomisation />} />
          <Route path="settings/general-preferences" element={<GeneralPreferences />} />
          <Route path="settings/roles-permissions" element={<RolesPermissions />} />
          <Route path="settings/sms-notification" element={<SmsNotification />} />
          <Route path="settings/website-app-setup" element={<WebsiteAppSetup />} />
          <Route path="settings/your-profile" element={<YourProfile />} />

          {/* Admin Sales */}
          <Route path="sales/payment-transactions" element={<PaymentTransactions />} />
          <Route path="sales/payment-settlements" element={<PaymentSettlements />} />
          <Route path="sales/fee-details" element={<FeeDetails />} />
          <Route path="sales/promo-codes" element={<PromoCodes />} />
        </Route>

        {/* Not Found Page */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}

export default App;
