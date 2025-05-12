
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import Index from "./pages/Index";
import Courses from "./pages/Courses";
import Login from "./pages/auth/Login";
import Signup from "./pages/auth/Signup";
import Dashboard from "./pages/admin/Dashboard";
import AdminUsers from "./pages/admin/Users";
import AdminCourses from "./pages/admin/Courses";
import CourseDetail from "./pages/admin/CourseDetail";
import AdminBatches from "./pages/admin/Batches";
import AdminCategories from "./pages/admin/Categories";
import AdminPayments from "./pages/admin/Payments";
import AdminSettings from "./pages/admin/Settings";
import AdminIntegrations from "./pages/admin/Integrations";
import Sessions from "./pages/admin/Sessions";
import NotFound from "./pages/NotFound";
import Curriculum from "./pages/admin/Curriculum";
import Recordings from "./pages/admin/Recordings";
import CategoriesPage from "./pages/admin/CategoriesPage";
import Submissions from "./pages/admin/Submissions";
import Learners from "./pages/admin/Learners";
import AdminsInstructors from "./pages/admin/AdminsInstructors";
import NewEnrollment from "./pages/admin/NewEnrollment";
import PaymentTransactions from "./pages/admin/sales/PaymentTransactions";
import PaymentSettlements from "./pages/admin/sales/PaymentSettlements";
import FeeDetails from "./pages/admin/sales/FeeDetails";
import PromoCodes from "./pages/admin/sales/PromoCodes";
import SalesReport from "./pages/admin/reports/SalesReport";
import EnrollmentsReport from "./pages/admin/reports/EnrollmentsReport";
import PaymentsReport from "./pages/admin/reports/PaymentsReport";
import AttendanceReport from "./pages/admin/reports/AttendanceReport";
import CourseWiseEnrollmentsReport from "./pages/admin/reports/CourseWiseEnrollmentsReport";
import PromoCodeStatisticsReport from "./pages/admin/reports/PromoCodeStatisticsReport";

// Student Dashboard
import StudentLayout from "./components/student/StudentLayout";
import StudentDashboard from "./pages/student/Dashboard";
import StudentProfile from "./pages/student/Profile";
import StudentEnrolledCourses from "./pages/student/EnrolledCourses";
import StudentWishlist from "./pages/student/Wishlist";
import StudentReviews from "./pages/student/Reviews";
import StudentQuizAttempts from "./pages/student/QuizAttempts";
import StudentOrderHistory from "./pages/student/OrderHistory";
import StudentSubscriptions from "./pages/student/Subscriptions";
import StudentQuestionAnswer from "./pages/student/QuestionAnswer";
import StudentCalendar from "./pages/student/Calendar";
import StudentSettings from "./pages/student/Settings";

// Settings Pages
import YourProfile from "./pages/admin/settings/YourProfile";
import ChangePassword from "./pages/admin/settings/ChangePassword";
import Branches from "./pages/admin/settings/Branches";
import GeneralPreferences from "./pages/admin/settings/GeneralPreferences";
import EmailNotification from "./pages/admin/settings/EmailNotification";
import SmsNotification from "./pages/admin/settings/SmsNotification";
import FieldCustomisation from "./pages/admin/settings/FieldCustomisation";
import RolesPermissions from "./pages/admin/settings/RolesPermissions";
import WebsiteAppSetup from "./pages/admin/settings/WebsiteAppSetup";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <BrowserRouter>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/courses" element={<Courses />} />
            
            {/* Authentication Routes */}
            <Route path="/auth/login" element={<Login />} />
            <Route path="/auth/signup" element={<Signup />} />
            
            {/* Student Dashboard Routes */}
            <Route element={<StudentLayout />}>
              <Route path="/student/dashboard" element={<StudentDashboard />} />
              <Route path="/student/profile" element={<StudentProfile />} />
              <Route path="/student/courses" element={<StudentEnrolledCourses />} />
              <Route path="/student/wishlist" element={<StudentWishlist />} />
              <Route path="/student/reviews" element={<StudentReviews />} />
              <Route path="/student/quiz-attempts" element={<StudentQuizAttempts />} />
              <Route path="/student/order-history" element={<StudentOrderHistory />} />
              <Route path="/student/subscriptions" element={<StudentSubscriptions />} />
              <Route path="/student/qa" element={<StudentQuestionAnswer />} />
              <Route path="/student/calendar" element={<StudentCalendar />} />
              <Route path="/student/settings" element={<StudentSettings />} />
            </Route>
            
            {/* Admin Routes */}
            <Route path="/admin/dashboard" element={<Dashboard />} />
            <Route path="/admin/users" element={<AdminUsers />} />
            <Route path="/admin/users/learner" element={<Learners />} />
            <Route path="/admin/users/admins-instructors" element={<AdminsInstructors />} />
            <Route path="/admin/users/new-enrollment" element={<NewEnrollment />} />
            <Route path="/admin/courses" element={<AdminCourses />} />
            <Route path="/admin/course-detail/:id" element={<CourseDetail />} />
            <Route path="/admin/batches" element={<AdminBatches />} />
            <Route path="/admin/categories" element={<CategoriesPage />} />
            <Route path="/admin/payments" element={<AdminPayments />} />
            <Route path="/admin/integrations" element={<AdminIntegrations />} />
            <Route path="/admin/settings" element={<AdminSettings />} />
            <Route path="/admin/sessions" element={<Sessions />} />
            <Route path="/admin/curriculum" element={<Curriculum />} />
            <Route path="/admin/recordings" element={<Recordings />} />
            <Route path="/admin/submissions" element={<Submissions />} />
            
            {/* Sales Routes */}
            <Route path="/admin/sales/transactions" element={<PaymentTransactions />} />
            <Route path="/admin/sales/settlements" element={<PaymentSettlements />} />
            <Route path="/admin/sales/fee-details" element={<FeeDetails />} />
            <Route path="/admin/sales/promo-codes" element={<PromoCodes />} />
            
            {/* Reports Routes */}
            <Route path="/admin/reports/sales" element={<SalesReport />} />
            <Route path="/admin/reports/enrollments" element={<EnrollmentsReport />} />
            <Route path="/admin/reports/payments" element={<PaymentsReport />} />
            <Route path="/admin/reports/attendance" element={<AttendanceReport />} />
            <Route path="/admin/reports/course-wise-enrollments" element={<CourseWiseEnrollmentsReport />} />
            <Route path="/admin/reports/promo-code-statistics" element={<PromoCodeStatisticsReport />} />
            
            {/* Settings Routes */}
            <Route path="/admin/settings/your-profile" element={<YourProfile />} />
            <Route path="/admin/settings/change-password" element={<ChangePassword />} />
            <Route path="/admin/settings/branches" element={<Branches />} />
            <Route path="/admin/settings/general-preferences" element={<GeneralPreferences />} />
            <Route path="/admin/settings/email-notification" element={<EmailNotification />} />
            <Route path="/admin/settings/sms-notification" element={<SmsNotification />} />
            <Route path="/admin/settings/field-customisation" element={<FieldCustomisation />} />
            <Route path="/admin/settings/roles-permissions" element={<RolesPermissions />} />
            <Route path="/admin/settings/website-app-setup" element={<WebsiteAppSetup />} />
            
            {/* Catch-all route for 404 */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </TooltipProvider>
      </AuthProvider>
    </BrowserRouter>
  </QueryClientProvider>
);

export default App;
