import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import PricingPlan from '@/models/Payments/pricing_plans.model';
import Course from '@/models/Courses/course.model';
import Batch from '@/models/Courses/batches.model';
import BatchSchedule from '@/models/Courses/batch_schedules';
import Profile from '@/models/Profile/profile.model';
import serviceResponse from '@/utils/serviceResponse';
import logger from '@/utils/logger';
import { checkAndUpdateExpiredEnrollments, isEnrollmentExpired } from '@/utils/enrollmentExpiration';

// Utility function to calculate expire_date based on course pricing or pricing plan
export const calculateExpireDateFromPricing = (pricing: any, purchaseDate: Date = new Date()): Date | undefined => {
    try {
        if (!pricing) return undefined;

        let duration: number;
        let unit: string;

        // PricingPlan shape: expiry_duration + expiry_unit
        if (pricing.expiry_duration && pricing.expiry_unit) {
            duration = typeof pricing.expiry_duration === 'string'
                ? parseInt(pricing.expiry_duration, 10)
                : pricing.expiry_duration;
            unit = String(pricing.expiry_unit).toLowerCase().trim();
        }
        // Course embedded pricing shape: duration + durationType
        else if (pricing.duration && pricing.durationType) {
            duration = typeof pricing.duration === 'string'
                ? parseInt(pricing.duration, 10)
                : pricing.duration;
            // Normalize durationType → unit ('daily'→'days', 'weekly'→'weeks', 'monthly'→'months')
            const dt = String(pricing.durationType).toLowerCase().trim();
            if (dt === 'daily') unit = 'days';
            else if (dt === 'weekly') unit = 'weeks';
            else if (dt === 'monthly') unit = 'months';
            else unit = dt;
        } else {
            logger.warn('calculateExpireDateFromPricing: missing fields', {
                expiry_duration: pricing.expiry_duration,
                expiry_unit: pricing.expiry_unit,
                duration: pricing.duration,
                durationType: pricing.durationType,
            });
            return undefined;
        }

        if (isNaN(duration) || duration <= 0) {
            logger.warn('calculateExpireDateFromPricing: invalid duration', { duration });
            return undefined;
        }

        const expireDate = new Date(purchaseDate);

        switch (unit) {
            case 'days':
            case 'daily':
                expireDate.setDate(expireDate.getDate() + duration);
                break;
            case 'weeks':
            case 'weekly':
                expireDate.setDate(expireDate.getDate() + (duration * 7));
                break;
            case 'months':
            case 'monthly':
                expireDate.setMonth(expireDate.getMonth() + duration);
                break;
            case 'years':
                expireDate.setFullYear(expireDate.getFullYear() + duration);
                break;
            default:
                logger.warn('calculateExpireDateFromPricing: unknown unit', { unit });
                return undefined;
        }

        logger.info(`Calculated expire_date: duration=${duration}, unit=${unit}, result=${expireDate.toISOString()}`);
        return expireDate;
    } catch (error) {
        logger.error("Error calculating expire_date: " + error);
        return undefined;
    }
};

export const calculateExpireDate = calculateExpireDateFromPricing;

class EnrollmentRepository {
    // Get all enrollments with pagination and filtering
    getAllEnrollments = async (page: number = 1, limit: number = 50, startDate?: string, endDate?: string, studentId?: string, courseId?: string, searchTerm?: string) => {
        try {
            console.log('getAllEnrollments repository called with:', { page, limit, startDate, endDate, studentId, courseId, searchTerm });
            const skip = (page - 1) * limit;
            let query: any = {};

            let enrollments: any[];
            let totalCount: number;

            // If search term is provided, search by email (NO DATE FILTERS)
            if (searchTerm && searchTerm.trim()) {
                console.log('Searching by email - NO DATE FILTERS will be applied:', { searchTerm });
                // Remove extra spaces and trim, convert to lowercase (emails are stored in lowercase)
                const searchEmail = searchTerm.trim().replace(/\s+/g, '').toLowerCase();
                
                // Find student by email (exact match since emails are stored in lowercase)
                const student = await Profile.findOne({ 
                    email: searchEmail
                }).select('_id email');
                
                if (student) {
                    console.log('Found student with email:', { studentId: student._id, email: student.email });
                    // Only add student_id to query - NO date filters
                    query.student_id = student._id;
                    console.log('Query for search (no date filters):', query);
                } else {
                    console.log('No student found with email:', searchEmail);
                    // Try case-insensitive search as fallback
                    const studentCaseInsensitive = await Profile.findOne({ 
                        email: { $regex: new RegExp(`^${searchEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
                    }).select('_id email');
                    
                    if (studentCaseInsensitive) {
                        console.log('Found student with case-insensitive search:', { studentId: studentCaseInsensitive._id, email: studentCaseInsensitive.email });
                        query.student_id = studentCaseInsensitive._id;
                        console.log('Query for search (no date filters):', query);
                    } else {
                        console.log('No student found with email (case-insensitive also failed):', searchEmail);
                        // Return empty results if no student found
                        return new serviceResponse(true, 200, "Enrollments fetched successfully", {
                            enrollments: [],
                            totalCount: 0,
                            currentPage: page,
                            totalPages: 0
                        });
                    }
                }
            } else {
                // No search term - apply normal filters including date filters
                // Add student filtering if provided
                if (studentId) {
                    query.student_id = studentId;
                    console.log('Student filter applied:', { studentId });
                }

                // Add course filtering if provided
                if (courseId) {
                    query.course_id = courseId;
                    console.log('Course filter applied:', { courseId });
                }

                // Add date filtering if provided
                if (startDate && endDate) {
                    query.createdAt = {
                        $gte: new Date(startDate),
                        $lte: new Date(endDate)
                    };
                    console.log('Date filter applied:', { startDate, endDate });
                } else if (!studentId && !courseId) {
                    console.log('No date filter applied - showing all enrollments');
                }
            }
            
            console.log('Final query:', query);
            
            // Fetch enrollments with the query (includes student_id filter if search was used)
            enrollments = await Enrollment.find(query)
                .populate('student_id', 'first_name last_name email contact_number')
                .populate('course_id', 'title description')
                .populate('pricing_plan_id', 'name price expiry_duration expiry_unit')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit);

            totalCount = await Enrollment.countDocuments(query);
            
            // Log enrollments with null student_id for debugging
            const enrollmentsWithNullStudent = enrollments.filter((e: any) => !e.student_id);
            if (enrollmentsWithNullStudent.length > 0) {
                console.log(`Warning: Found ${enrollmentsWithNullStudent.length} enrollments with null student_id`);
                enrollmentsWithNullStudent.forEach((e: any) => {
                    console.log(`Enrollment ID: ${e._id}, Raw student_id: ${e.student_id}`);
                });
            }
            
            console.log('Found enrollments:', enrollments.length);
            console.log('Total count:', totalCount);

            // Enrich enrollments with batch and schedule information
            const enrichedEnrollments = await Promise.all(
                enrollments.map(async (enrollment: any) => {
                    // Handle both Mongoose documents and plain objects from aggregation
                    const enrollmentObj = typeof enrollment.toObject === 'function' 
                        ? enrollment.toObject() 
                        : { ...enrollment };
                    
                    // Find batch where this student is enrolled for this course
                    const studentId = enrollment.student_id?._id || enrollment.student_id;
                    const courseId = enrollment.course_id?._id || enrollment.course_id;
                    
                    if (studentId && courseId) {
                        try {
                            // Find batch for this course that contains this student
                            const batch = await Batch.findOne({
                                course_id: courseId,
                                students: studentId
                            }).populate('schedule').select('title start_date end_date schedule');
                            
                            if (batch) {
                                enrollmentObj.batch_id = {
                                    _id: batch._id,
                                    title: batch.title,
                                    start_date: batch.start_date,
                                    end_date: batch.end_date
                                };
                                
                                // Include schedules if available
                                if (batch.schedule && batch.schedule.length > 0) {
                                    enrollmentObj.schedules = batch.schedule;
                                }
                            }
                        } catch (batchError) {
                            console.log(`Error fetching batch for enrollment ${enrollment._id}:`, batchError);
                        }
                    }
                    
                    return enrollmentObj;
                })
            );

            return new serviceResponse(true, 200, "Enrollments fetched successfully", {
                enrollments: enrichedEnrollments,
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
                .populate('course_id', 'title description price')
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

    // Update expire date
    updateExpireDate = async (enrollmentId: string, expireDate: string) => {
        try {
            const enrollment = await Enrollment.findById(enrollmentId);
            
            if (!enrollment) {
                return new serviceResponse(false, 404, "Enrollment not found", null);
            }

            enrollment.expire_date = new Date(expireDate);

            // Extending the date into the future must also revive an enrollment that was
            // previously auto-expired to inactive/unpaid (see enrollmentExpiration.ts).
            // Without this, the new date is ignored by the dashboard, which treats any
            // inactive/unpaid non-trial enrollment as "expired" regardless of expire_date.
            // Trials are intentionally left untouched (they remain unpaid by design).
            if (!enrollment.is_trial && !isEnrollmentExpired(enrollment)) {
                if (enrollment.status === 'inactive') enrollment.status = 'active';
                if (enrollment.payment_status === 'unpaid') enrollment.payment_status = 'paid';
            }

            await enrollment.save();

            return new serviceResponse(true, 200, "Expire date updated successfully", enrollment);
        } catch (error) {
            logger.error("Error updating expire date: " + error);
            return new serviceResponse(false, 500, "Failed to update expire date", null);
        }
    }

    // Manually expire enrollment
    expireEnrollment = async (enrollmentId: string) => {
        try {
            const enrollment = await Enrollment.findById(enrollmentId);
            
            if (!enrollment) {
                return new serviceResponse(false, 404, "Enrollment not found", null);
            }

            // Set status to inactive and payment_status to unpaid
            enrollment.status = 'inactive';
            enrollment.payment_status = 'unpaid';
            // Set expire_date to today if not already expired
            if (!enrollment.expire_date || new Date(enrollment.expire_date) > new Date()) {
                enrollment.expire_date = new Date();
            }
            
            await enrollment.save();

            logger.info(`Enrollment ${enrollmentId} manually expired by admin`);
            return new serviceResponse(true, 200, "Enrollment expired successfully", enrollment);
        } catch (error) {
            logger.error("Error expiring enrollment: " + error);
            return new serviceResponse(false, 500, "Failed to expire enrollment", null);
        }
    }

    // Get enrollment by student ID and course ID
    getEnrollmentByStudentAndCourse = async (studentId: string, courseId: string) => {
        try {
            console.log('getEnrollmentByStudentAndCourse repository called with:', { studentId, courseId });
            
            const enrollment = await Enrollment.findOne({ 
                student_id: studentId,
                course_id: courseId 
            })
            .populate('course_id', 'title description')
            .populate('pricing_plan_id', 'name price expiry_duration expiry_unit')
            .sort({ createdAt: -1 });

            if (!enrollment) {
                return new serviceResponse(false, 404, "Enrollment not found", null);
            }

            // Check and update if expired
            await checkAndUpdateExpiredEnrollments([enrollment]);

            // Re-fetch to get updated status
            const updatedEnrollment = await Enrollment.findOne({ 
                student_id: studentId,
                course_id: courseId 
            })
            .populate('course_id', 'title description')
            .populate('pricing_plan_id', 'name price expiry_duration expiry_unit')
            .sort({ createdAt: -1 });

            // Find the batch where this student is assigned for this course
            const studentBatch = await Batch.findOne({
                course_id: courseId,
                students: studentId
            })
            .populate('trainer_id', 'first_name last_name email')
            .select('title start_date end_date trainer_id max_students students');

            // Get batch schedules if batch exists
            let batchSchedules: any[] = [];
            if (studentBatch) {
                const schedules = await BatchSchedule.find({ batch_id: studentBatch._id })
                    .select('day_of_week start_time end_time zoom_join_url zoom_meeting_id');
                batchSchedules = schedules;
            }

            // Build response with batch information
            const enrollmentWithBatch = {
                ...(updatedEnrollment?.toObject() || {}),
                batch: studentBatch ? {
                    _id: studentBatch._id,
                    title: studentBatch.title,
                    start_date: studentBatch.start_date,
                    end_date: studentBatch.end_date,
                    trainer: studentBatch.trainer_id,
                    trainerName: studentBatch.trainer_id 
                        ? `${(studentBatch.trainer_id as any).first_name || ''} ${(studentBatch.trainer_id as any).last_name || ''}`.trim() 
                        : null,
                    max_students: studentBatch.max_students,
                    enrolled_students: studentBatch.students?.length || 0,
                    schedules: batchSchedules
                } : null
            };

            console.log('Enrollment with batch:', {
                enrollmentId: enrollmentWithBatch._id,
                batchTitle: enrollmentWithBatch.batch?.title,
                trainerName: enrollmentWithBatch.batch?.trainerName,
                schedulesCount: enrollmentWithBatch.batch?.schedules?.length
            });

            return new serviceResponse(true, 200, "Enrollment fetched successfully", enrollmentWithBatch);
        } catch (error) {
            logger.error("Error fetching enrollment by student and course: " + error);
            return new serviceResponse(false, 500, "Failed to fetch enrollment", null);
        }
    }

    // Get enrollments by student ID
    getEnrollmentsByStudentId = async (studentId: string) => {
        try {
            console.log('getEnrollmentsByStudentId repository called with studentId:', studentId);
            
            const enrollments = await Enrollment.find({ student_id: studentId })
                .populate('course_id', 'title description')
                .populate('pricing_plan_id', 'name price expiry_duration expiry_unit')
                .sort({ createdAt: -1 });

            // Check and update expired enrollments
            await checkAndUpdateExpiredEnrollments(enrollments);

            // Re-fetch to get updated status
            const updatedEnrollments = await Enrollment.find({ student_id: studentId })
                .populate('course_id', 'title description')
                .populate('pricing_plan_id', 'name price expiry_duration expiry_unit')
                .sort({ createdAt: -1 });

            const totalCount = updatedEnrollments.length;
            
            console.log('Found enrollments for student:', totalCount);
            console.log('Sample enrollment:', updatedEnrollments[0]);

            return new serviceResponse(true, 200, "Student enrollments fetched successfully", {
                enrollments: updatedEnrollments,
                totalCount
            });
        } catch (error) {
            logger.error("Error fetching student enrollments: " + error);
            return new serviceResponse(false, 500, "Failed to fetch student enrollments", null);
        }
    }

    // Create new enrollment (for free courses)
    // Starts a one-time 7-day free trial for a free-trial-enabled course.
    startTrial = async (studentId: string, courseId: string) => {
        try {
            const course = await Course.findById(courseId).select('free_trial is_published title');
            if (!course) {
                return new serviceResponse(false, 404, "Course not found", null);
            }
            if (!course.free_trial) {
                return new serviceResponse(false, 400, "This course does not offer a free trial", null);
            }

            // One trial (and one enrollment) per student per course. ANY existing
            // enrollment blocks a new trial — including a past trial that has already
            // expired (expired trials are kept as records, marked inactive, never deleted),
            // so the free trial can only ever be taken once.
            const existing = await Enrollment.findOne({ student_id: studentId, course_id: courseId });
            if (existing) {
                const message = existing.is_trial
                    ? "You have already used your free trial for this course"
                    : "You are already enrolled in this course";
                return new serviceResponse(false, 409, message, null);
            }

            const now = new Date();
            const expireDate = new Date(now);
            expireDate.setDate(expireDate.getDate() + 7); // 7-day trial

            const enrollment = await Enrollment.create({
                student_id: studentId,
                course_id: courseId,
                status: 'active',
                payment_status: 'unpaid',
                is_trial: true,
                expire_date: expireDate,
                trial_reminders_sent: []
            });

            return new serviceResponse(true, 200, "Free trial started successfully", { enrollment });
        } catch (error: any) {
            logger.error(`Error starting free trial: ${error?.message || error}`);
            return new serviceResponse(false, 500, "Failed to start free trial", null);
        }
    }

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

            // Calculate expire_date from pricing plan or course pricing
            try {
                let expireDate: Date | undefined;
                
                // First try pricing plan if provided
                if (pricingPlanId) {
                    enrollmentData.pricing_plan_id = pricingPlanId;
                    
                    const pricingPlan = await PricingPlan.findById(pricingPlanId);
                    if (pricingPlan) {
                        console.log('Pricing plan found:', {
                            id: pricingPlan._id,
                            expiry_duration: pricingPlan.expiry_duration,
                            expiry_unit: pricingPlan.expiry_unit,
                            plan: pricingPlan.toObject ? pricingPlan.toObject() : pricingPlan
                        });
                        
                        // Use pricing plan expiry if available
                        if (pricingPlan.expiry_duration && pricingPlan.expiry_unit) {
                            expireDate = calculateExpireDate(pricingPlan, new Date());
                        }
                    } else {
                        console.log('Pricing plan not found for ID:', pricingPlanId);
                    }
                }
                
                // If no expire_date from pricing plan, try course pricing
                if (!expireDate && courseId) {
                    const course = await Course.findById(courseId);
                    if (course && course.price && course.price.length > 0) {
                        console.log('Course pricing found:', course.price);
                        
                        // Use the first pricing option or find a specific one based on payment amount
                        const pricing = course.price[0]; // You may need to match this with actual payment amount
                        expireDate = calculateExpireDateFromPricing(pricing, new Date());
                    }
                }
                
                if (expireDate) {
                    enrollmentData.expire_date = expireDate;
                    console.log('Calculated expire_date:', expireDate);
                } else {
                    console.log('Failed to calculate expire_date - no pricing information available');
                }
            } catch (error) {
                console.error('Error calculating expire_date:', error);
                logger.error("Error calculating expire_date: " + error);
            }

            console.log('Creating enrollment with data:', enrollmentData);
            console.log('Expire date in enrollmentData:', enrollmentData.expire_date);
            
            const enrollment = await Enrollment.create(enrollmentData);
            
            if (!enrollment) {
                console.error('Failed to create enrollment - Enrollment.create returned null/undefined');
                return new serviceResponse(false, 500, "Failed to create enrollment", null);
            }

            console.log('Successfully created enrollment:', enrollment._id);
            console.log('Enrollment expire_date after creation:', enrollment.expire_date);
            
            // Verify expire_date was saved
            const savedEnrollment = await Enrollment.findById(enrollment._id);
            if (savedEnrollment) {
                console.log('Verified expire_date in database:', savedEnrollment.expire_date);
                if (enrollmentData.expire_date && !savedEnrollment.expire_date) {
                    console.error('WARNING: expire_date was not saved to database!');
                    logger.error(`expire_date was not saved for enrollment ${enrollment._id}`);
                }
            }
            
            // Populate the created enrollment
            const populatedEnrollment = await Enrollment.findById(enrollment._id)
                .populate('student_id', 'first_name last_name email contact_number')
                .populate('course_id', 'title description')
                .populate('pricing_plan_id', 'name price expiry_duration expiry_unit');

            // Schedule materials for monthly_schedule sections (non-blocking)
            try {
                const { scheduleMonthlyMaterials } = await import('@/services/Enrollment/monthlyScheduleAutomation.service');
                const enrollmentDate = enrollment.createdAt || new Date();
                scheduleMonthlyMaterials(courseId, studentId, enrollmentDate).catch((error) => {
                    logger.error(`Failed to schedule monthly materials for enrollment ${enrollment._id}: ${error.message}`);
                });
            } catch (error: any) {
                logger.error(`Error importing monthly schedule service: ${error.message}`);
            }

            return new serviceResponse(true, 201, "Enrollment created successfully", populatedEnrollment);
        } catch (error) {
            logger.error("Error creating enrollment: " + error);
            return new serviceResponse(false, 500, "Failed to create enrollment", null);
        }
    }

    // Delete enrollment by ID
    deleteEnrollment = async (enrollmentId: string) => {
        try {
            console.log('deleteEnrollment repository called with enrollmentId:', enrollmentId);
            
            // Check if enrollment exists
            const enrollment = await Enrollment.findById(enrollmentId);
            if (!enrollment) {
                console.log('Enrollment not found');
                return new serviceResponse(false, 404, "Enrollment not found", null);
            }

            // Delete the enrollment
            const deletedEnrollment = await Enrollment.findByIdAndDelete(enrollmentId);
            
            if (!deletedEnrollment) {
                console.error('Failed to delete enrollment - Enrollment.findByIdAndDelete returned null/undefined');
                return new serviceResponse(false, 500, "Failed to delete enrollment", null);
            }

            console.log('Successfully deleted enrollment:', enrollmentId);
            
            return new serviceResponse(true, 200, "Enrollment deleted successfully", {
                deletedEnrollment: {
                    _id: deletedEnrollment._id,
                    student_id: deletedEnrollment.student_id,
                    course_id: deletedEnrollment.course_id,
                    status: deletedEnrollment.status,
                    payment_status: deletedEnrollment.payment_status,
                    deletedAt: new Date()
                }
            });
        } catch (error) {
            logger.error("Error deleting enrollment: " + error);
            return new serviceResponse(false, 500, "Failed to delete enrollment", null);
        }
    }

    // Delete multiple enrollments by IDs
    deleteMultipleEnrollments = async (enrollmentIds: string[]) => {
        try {
            console.log('deleteMultipleEnrollments repository called with enrollmentIds:', enrollmentIds);
            
            if (!enrollmentIds || enrollmentIds.length === 0) {
                return new serviceResponse(false, 400, "No enrollment IDs provided", null);
            }

            // Check if all enrollments exist
            const existingEnrollments = await Enrollment.find({ _id: { $in: enrollmentIds } });
            if (existingEnrollments.length !== enrollmentIds.length) {
                console.log(`Found ${existingEnrollments.length} enrollments out of ${enrollmentIds.length} requested`);
                return new serviceResponse(false, 404, "Some enrollments not found", null);
            }

            // Delete all enrollments
            const deleteResult = await Enrollment.deleteMany({ _id: { $in: enrollmentIds } });
            
            console.log(`Successfully deleted ${deleteResult.deletedCount} enrollments`);
            
            return new serviceResponse(true, 200, `Successfully deleted ${deleteResult.deletedCount} enrollments`, {
                deletedCount: deleteResult.deletedCount,
                deletedIds: enrollmentIds,
                deletedAt: new Date()
            });
        } catch (error) {
            logger.error("Error deleting multiple enrollments: " + error);
            return new serviceResponse(false, 500, "Failed to delete enrollments", null);
        }
    }

    // Get enrollment deletion summary (what will be affected)
    getEnrollmentDeletionSummary = async (enrollmentId: string) => {
        try {
            console.log('getEnrollmentDeletionSummary repository called with enrollmentId:', enrollmentId);
            
            // Get the enrollment with populated data
            const enrollment = await Enrollment.findById(enrollmentId)
                .populate('student_id', 'first_name last_name email contact_number')
                .populate('course_id', 'title description')
                .populate('pricing_plan_id', 'name price');

            if (!enrollment) {
                console.log('Enrollment not found');
                return new serviceResponse(false, 404, "Enrollment not found", null);
            }

            // Get related data that might be affected
            const summary = {
                enrollment: {
                    _id: enrollment._id,
                    student: enrollment.student_id,
                    course: enrollment.course_id,
                    pricingPlan: enrollment.pricing_plan_id,
                    status: enrollment.status,
                    paymentStatus: enrollment.payment_status,
                    paymentIntentId: enrollment.payment_intent_id,
                    paymentId: enrollment.payment_id,
                    createdAt: enrollment.createdAt,
                    updatedAt: enrollment.updatedAt
                },
                impact: {
                    willDeleteEnrollment: true,
                    willAffectStudent: true,
                    willAffectCourse: true,
                    willAffectPayments: enrollment.payment_id ? true : false,
                    note: "This will permanently delete the enrollment record. Payment records will be preserved for audit purposes."
                }
            };

            console.log('Enrollment deletion summary generated for:', enrollmentId);
            
            return new serviceResponse(true, 200, "Enrollment deletion summary retrieved successfully", summary);
        } catch (error) {
            logger.error("Error getting enrollment deletion summary: " + error);
            return new serviceResponse(false, 500, "Failed to get enrollment deletion summary", null);
        }
    }
}

export default EnrollmentRepository;
