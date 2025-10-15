import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import serviceResponse from '@/utils/serviceResponse';
import logger from '@/utils/logger';

class EnrollmentRepository {
    // Get all enrollments with pagination and filtering
    getAllEnrollments = async (page: number = 1, limit: number = 50, startDate?: string, endDate?: string) => {
        try {
            console.log('getAllEnrollments repository called with:', { page, limit, startDate, endDate });
            const skip = (page - 1) * limit;
            let query: any = {};

            // Add date filtering if provided
            if (startDate && endDate) {
                query.createdAt = {
                    $gte: new Date(startDate),
                    $lte: new Date(endDate)
                };
                console.log('Date filter applied:', { startDate, endDate });
            } else {
                console.log('No date filter applied - showing all enrollments');
            }
            
            console.log('Query:', query);

            const enrollments = await Enrollment.find(query)
                .populate('student_id', 'first_name last_name email contact_number')
                .populate('course_id', 'title description')
                .populate('pricing_plan_id', 'name price')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit);

            const totalCount = await Enrollment.countDocuments(query);
            
            console.log('Found enrollments:', enrollments.length);
            console.log('Total count:', totalCount);
            console.log('Sample enrollment:', enrollments[0]);

            return new serviceResponse(true, 200, "Enrollments fetched successfully", {
                enrollments,
                totalCount,
                currentPage: page,
                totalPages: Math.ceil(totalCount / limit)
            });
        } catch (error) {
            logger.error("Error fetching enrollments: " + error);
            return new serviceResponse(false, 500, "Failed to fetch enrollments", null);
        }
    }

    // Get enrollment statistics
    getEnrollmentStats = async (startDate?: string, endDate?: string) => {
        try {
            let matchQuery: any = {};

            // Add date filtering if provided
            if (startDate && endDate) {
                matchQuery.createdAt = {
                    $gte: new Date(startDate),
                    $lte: new Date(endDate)
                };
                console.log('Stats date filter applied:', { startDate, endDate });
            } else {
                console.log('No date filter applied for stats - showing all enrollments');
            }

            const stats = await Enrollment.aggregate([
                { $match: matchQuery },
                {
                    $group: {
                        _id: null,
                        totalCount: { $sum: 1 },
                        activeCount: {
                            $sum: {
                                $cond: [{ $eq: ["$status", "active"] }, 1, 0]
                            }
                        },
                        completedCount: {
                            $sum: {
                                $cond: [{ $eq: ["$status", "completed"] }, 1, 0]
                            }
                        },
                        pendingCount: {
                            $sum: {
                                $cond: [{ $eq: ["$status", "pending"] }, 1, 0]
                            }
                        },
                        cancelledCount: {
                            $sum: {
                                $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0]
                            }
                        },
                        suspendedCount: {
                            $sum: {
                                $cond: [{ $eq: ["$status", "suspended"] }, 1, 0]
                            }
                        },
                        paidCount: {
                            $sum: {
                                $cond: [{ $eq: ["$payment_status", "paid"] }, 1, 0]
                            }
                        },
                        pendingPaymentCount: {
                            $sum: {
                                $cond: [{ $eq: ["$payment_status", "pending"] }, 1, 0]
                            }
                        },
                        failedPaymentCount: {
                            $sum: {
                                $cond: [{ $eq: ["$payment_status", "failed"] }, 1, 0]
                            }
                        },
                        refundedCount: {
                            $sum: {
                                $cond: [{ $eq: ["$payment_status", "refunded"] }, 1, 0]
                            }
                        }
                    }
                }
            ]);

            const result = stats[0] || {
                totalCount: 0,
                activeCount: 0,
                completedCount: 0,
                pendingCount: 0,
                cancelledCount: 0,
                suspendedCount: 0,
                paidCount: 0,
                pendingPaymentCount: 0,
                failedPaymentCount: 0,
                refundedCount: 0
            };

            console.log('Enrollment stats result:', result);
            return new serviceResponse(true, 200, "Enrollment statistics fetched successfully", result);
        } catch (error) {
            logger.error("Error fetching enrollment statistics: " + error);
            return new serviceResponse(false, 500, "Failed to fetch enrollment statistics", null);
        }
    }

    // Get enrollment by ID
    getEnrollmentById = async (enrollmentId: string) => {
        try {
            const enrollment = await Enrollment.findById(enrollmentId)
                .populate('student_id', 'first_name last_name email contact_number')
                .populate('course_id', 'title description')
                .populate('pricing_plan_id', 'name price');

            if (!enrollment) {
                return new serviceResponse(false, 404, "Enrollment not found", null);
            }

            return new serviceResponse(true, 200, "Enrollment fetched successfully", enrollment);
        } catch (error) {
            logger.error("Error fetching enrollment by ID: " + error);
            return new serviceResponse(false, 500, "Failed to fetch enrollment", null);
        }
    }

    // Update enrollment status
    updateEnrollmentStatus = async (enrollmentId: string, status: string) => {
        try {
            const enrollment = await Enrollment.findById(enrollmentId);
            
            if (!enrollment) {
                return new serviceResponse(false, 404, "Enrollment not found", null);
            }

            enrollment.status = status;
            await enrollment.save();

            return new serviceResponse(true, 200, "Enrollment status updated successfully", enrollment);
        } catch (error) {
            logger.error("Error updating enrollment status: " + error);
            return new serviceResponse(false, 500, "Failed to update enrollment status", null);
        }
    }

    // Update payment status
    updatePaymentStatus = async (enrollmentId: string, paymentStatus: string) => {
        try {
            const enrollment = await Enrollment.findById(enrollmentId);
            
            if (!enrollment) {
                return new serviceResponse(false, 404, "Enrollment not found", null);
            }

            enrollment.payment_status = paymentStatus;
            await enrollment.save();

            return new serviceResponse(true, 200, "Payment status updated successfully", enrollment);
        } catch (error) {
            logger.error("Error updating payment status: " + error);
            return new serviceResponse(false, 500, "Failed to update payment status", null);
        }
    }

    // Get enrollments by student ID
    getEnrollmentsByStudentId = async (studentId: string) => {
        try {
            console.log('getEnrollmentsByStudentId repository called with studentId:', studentId);
            
            const enrollments = await Enrollment.find({ student_id: studentId })
                .populate('course_id', 'title description')
                .populate('pricing_plan_id', 'name price')
                .sort({ createdAt: -1 });

            const totalCount = enrollments.length;
            
            console.log('Found enrollments for student:', totalCount);
            console.log('Sample enrollment:', enrollments[0]);

            return new serviceResponse(true, 200, "Student enrollments fetched successfully", {
                enrollments,
                totalCount
            });
        } catch (error) {
            logger.error("Error fetching student enrollments: " + error);
            return new serviceResponse(false, 500, "Failed to fetch student enrollments", null);
        }
    }

    // Create new enrollment (for free courses)
    createEnrollment = async (studentId: string, courseId: string, pricingPlanId?: string) => {
        try {
            console.log('createEnrollment repository called with:', { studentId, courseId, pricingPlanId });
            
            // Check if user is already enrolled in this course
            const existingEnrollment = await Enrollment.findOne({
                student_id: studentId,
                course_id: courseId
            });

            if (existingEnrollment) {
                console.log('User already enrolled in this course');
                return new serviceResponse(false, 409, "User is already enrolled in this course", null);
            }

            // Create enrollment data
            const enrollmentData: any = {
                student_id: studentId,
                course_id: courseId,
                status: 'active',
                payment_status: 'paid' // For free courses, mark as paid
            };

            // Add pricing plan if provided
            if (pricingPlanId) {
                enrollmentData.pricing_plan_id = pricingPlanId;
            }

            console.log('Creating enrollment with data:', enrollmentData);
            
            const enrollment = await Enrollment.create(enrollmentData);
            
            if (!enrollment) {
                console.error('Failed to create enrollment - Enrollment.create returned null/undefined');
                return new serviceResponse(false, 500, "Failed to create enrollment", null);
            }

            console.log('Successfully created enrollment:', enrollment._id);
            
            // Populate the created enrollment
            const populatedEnrollment = await Enrollment.findById(enrollment._id)
                .populate('student_id', 'first_name last_name email contact_number')
                .populate('course_id', 'title description')
                .populate('pricing_plan_id', 'name price');

            return new serviceResponse(true, 201, "Enrollment created successfully", populatedEnrollment);
        } catch (error) {
            logger.error("Error creating enrollment: " + error);
            return new serviceResponse(false, 500, "Failed to create enrollment", null);
        }
    }
}

export default EnrollmentRepository;
