import Profile from '@/models/Profile/profile.model';
import Course from '@/models/Courses/course.model';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import Payment from '@/models/Payments/payments.model';
import serviceResponse from '@/utils/serviceResponse';
import logger from '@/utils/logger';

class DashboardRepository {
    // Get dashboard statistics
    getDashboardStats = async () => {
        try {
            // Get total students count
            const totalStudents = await Profile.countDocuments({ role: 'student' });
            
            // Get active courses count (courses that are published/active)
            const activeCourses = await Course.countDocuments({ status: 'published' });
            
            // Get total enrollments count
            const totalEnrollments = await Enrollment.countDocuments();
            
            // Get total revenue from completed payments
            const revenueResult = await Payment.aggregate([
                { $match: { status: 'completed' } },
                { $group: { _id: null, totalRevenue: { $sum: '$amount' } } }
            ]);
            const totalRevenue = revenueResult.length > 0 ? revenueResult[0].totalRevenue : 0;

            // Get previous month data for comparison
            const previousMonth = new Date();
            previousMonth.setMonth(previousMonth.getMonth() - 1);
            
            const previousMonthStudents = await Profile.countDocuments({ 
                role: 'student',
                createdAt: { $lt: previousMonth }
            });
            
            const previousMonthCourses = await Course.countDocuments({ 
                status: 'published',
                createdAt: { $lt: previousMonth }
            });
            
            const previousMonthEnrollments = await Enrollment.countDocuments({
                createdAt: { $lt: previousMonth }
            });
            
            const previousMonthRevenueResult = await Payment.aggregate([
                { 
                    $match: { 
                        status: 'completed',
                        createdAt: { $lt: previousMonth }
                    } 
                },
                { $group: { _id: null, totalRevenue: { $sum: '$amount' } } }
            ]);
            const previousMonthRevenue = previousMonthRevenueResult.length > 0 ? previousMonthRevenueResult[0].totalRevenue : 0;

            // Calculate percentage changes
            const studentsChange = previousMonthStudents > 0 
                ? ((totalStudents - previousMonthStudents) / previousMonthStudents * 100).toFixed(1)
                : '0';
            
            const coursesChange = previousMonthCourses > 0 
                ? ((activeCourses - previousMonthCourses) / previousMonthCourses * 100).toFixed(1)
                : '0';
            
            const enrollmentsChange = previousMonthEnrollments > 0 
                ? ((totalEnrollments - previousMonthEnrollments) / previousMonthEnrollments * 100).toFixed(1)
                : '0';
            
            const revenueChange = previousMonthRevenue > 0 
                ? ((totalRevenue - previousMonthRevenue) / previousMonthRevenue * 100).toFixed(1)
                : '0';

            const stats = {
                totalStudents,
                activeCourses,
                totalEnrollments,
                totalRevenue,
                changes: {
                    students: `${studentsChange}% from last month`,
                    courses: `${coursesChange}% from last month`,
                    enrollments: `${enrollmentsChange}% from last month`,
                    revenue: `${revenueChange}% from last month`
                }
            };

            console.log('Dashboard stats:', stats);
            return new serviceResponse(true, 200, "Dashboard statistics fetched successfully", stats);
        } catch (error) {
            logger.error("Error fetching dashboard statistics: " + error);
            return new serviceResponse(false, 500, "Failed to fetch dashboard statistics", null);
        }
    }

    // Get recent activity
    getRecentActivity = async (limit: number = 10) => {
        try {
            const activities: Array<{type: string, title: string, description: string, timestamp: Date | undefined, color: string}> = [];

            // Get recent enrollments
            const recentEnrollments = await Enrollment.find({})
                .populate('student_id', 'first_name last_name')
                .populate('course_id', 'title')
                .sort({ createdAt: -1 })
                .limit(limit);

            // Get recent payments
            const recentPayments = await Payment.find({ status: 'completed' })
                .populate('student_id', 'first_name last_name')
                .sort({ createdAt: -1 })
                .limit(limit);

            // Get recent courses
            const recentCourses = await Course.find({ status: 'published' })
                .sort({ createdAt: -1 })
                .limit(limit);

            // Format activities
            recentEnrollments.forEach(enrollment => {
                const student = enrollment.student_id as any;
                const course = enrollment.course_id as any;
                activities.push({
                    type: 'enrollment',
                    title: 'New student enrollment',
                    description: `${student?.first_name} ${student?.last_name} enrolled in ${course?.title}`,
                    timestamp: enrollment.createdAt,
                    color: 'blue'
                });
            });

            recentPayments.forEach(payment => {
                const student = payment.student_id as any;
                activities.push({
                    type: 'payment',
                    title: 'Payment received',
                    description: `₹${payment.amount} payment confirmed for ${student?.first_name} ${student?.last_name}`,
                    timestamp: payment.createdAt,
                    color: 'orange'
                });
            });

            recentCourses.forEach(course => {
                activities.push({
                    type: 'course',
                    title: 'Course published',
                    description: `${course.title} course is now live`,
                    timestamp: course.createdAt,
                    color: 'green'
                });
            });

            // Sort by timestamp and limit
            activities.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
            const limitedActivities = activities.slice(0, limit);

            console.log('Recent activities:', limitedActivities.length);
            return new serviceResponse(true, 200, "Recent activity fetched successfully", limitedActivities);
        } catch (error) {
            logger.error("Error fetching recent activity: " + error);
            return new serviceResponse(false, 500, "Failed to fetch recent activity", null);
        }
    }
}

export default DashboardRepository;
