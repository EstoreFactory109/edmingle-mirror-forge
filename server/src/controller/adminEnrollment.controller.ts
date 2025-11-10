import { Request, Response } from "express";
import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
import Profile from "@/models/Profile/profile.model";
import Course from "@/models/Courses/course.model";
import PricingPlan from "@/models/Payments/pricing_plans.model";
import logger from "@/utils/logger";
import { Types } from "mongoose";

class AdminEnrollmentController {
    // Create enrollment with user update
    createEnrollmentWithUserUpdate = asyncHandler(async (req: Request, res: Response) => {
        const userDetails = req.User;
        if (!userDetails || userDetails.role !== 'admin') {
            logger.error("Only admins can create manual enrollments");
            return res.status(403).json(new asyncError(403, "Only admins can create manual enrollments", []));
        }

        const { studentId, courseId, batchId, pricingPlanId, status = 'active', payment_status = 'paid', expire_date } = req.body;

        // Validate required fields
        if (!studentId || !courseId) {
            return res.status(400).json(new asyncError(400, "Student ID and Course ID are required", []));
        }

        try {
            // Check if student exists
            const student = await Profile.findById(studentId);
            if (!student) {
                return res.status(404).json(new asyncError(404, "Student not found", []));
            }

            // Check if course exists
            const course = await Course.findById(courseId);
            if (!course) {
                return res.status(404).json(new asyncError(404, "Course not found", []));
            }

            // Check if already enrolled
            const existingEnrollment = await Enrollment.findOne({
                student_id: studentId,
                course_id: courseId
            });

            if (existingEnrollment) {
                return res.status(409).json(new asyncError(409, "Student is already enrolled in this course", []));
            }

            // Create enrollment data
            const enrollmentData: any = {
                student_id: new Types.ObjectId(studentId),
                course_id: new Types.ObjectId(courseId),
                status,
                payment_status
            };

            if (batchId) {
                enrollmentData.batch_id = new Types.ObjectId(batchId);
            }

            if (pricingPlanId) {
                enrollmentData.pricing_plan_id = new Types.ObjectId(pricingPlanId);
            }

            // Add expire_date if provided (from form or calculate from pricing plan)
            if (expire_date) {
                // Validate and convert the date string to Date object
                const expireDateObj = new Date(expire_date);
                if (!isNaN(expireDateObj.getTime())) {
                    enrollmentData.expire_date = expireDateObj;
                } else {
                    logger.warn(`Invalid expire_date format: ${expire_date}`);
                }
            } else if (pricingPlanId) {
                // If no expire_date provided, try to calculate from pricing plan
                try {
                    const pricingPlan = await PricingPlan.findById(pricingPlanId);
                    if (pricingPlan) {
                        // PricingPlan model might have different structure, adapt as needed
                        const expireDate = new Date();
                        // Default to 30 days if no duration info available
                        expireDate.setDate(expireDate.getDate() + 30);
                        enrollmentData.expire_date = expireDate;
                    }
                } catch (error) {
                    logger.error(`Error calculating expire_date: ${error}`);
                }
            }

            // Create enrollment
            const enrollment = await Enrollment.create(enrollmentData);
            if (!enrollment) {
                return res.status(500).json(new asyncError(500, "Failed to create enrollment", []));
            }

            // Update student's courses array and status
            const updatedStudent = await Profile.findByIdAndUpdate(
                studentId,
                { 
                    $push: { courses: courseId },
                    status: 'Enrolled'
                },
                { new: true }
            );

            if (!updatedStudent) {
                // Rollback enrollment if user update fails
                await Enrollment.findByIdAndDelete(enrollment._id);
                return res.status(500).json(new asyncError(500, "Failed to update student record", []));
            }

            // Populate enrollment data
            const populatedEnrollment = await Enrollment.findById(enrollment._id)
                .populate('student_id', 'first_name last_name email phone')
                .populate('course_id', 'title description')
                .populate('pricing_plan_id', 'name price duration durationType');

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

            return res.status(201).json(
                new asyncResponse(201, "Enrollment created successfully", {
                    enrollment: populatedEnrollment,
                    userUpdated: true
                })
            );
        } catch (error) {
            logger.error(`Error creating enrollment: ${error}`);
            return res.status(500).json(new asyncError(500, "Failed to create enrollment", []));
        }
    });

    // Update user to add course (for existing enrollments)
    addCourseToUser = asyncHandler(async (req: Request, res: Response) => {
        const userDetails = req.User;
        if (!userDetails || userDetails.role !== 'admin') {
            logger.error("Only admins can update user courses");
            return res.status(403).json(new asyncError(403, "Only admins can update user courses", []));
        }

        const { userId } = req.params;
        const { courseId, status } = req.body;

        if (!courseId) {
            return res.status(400).json(new asyncError(400, "Course ID is required", []));
        }

        try {
            // Check if user already has this course
            const user = await Profile.findById(userId);
            if (!user) {
                return res.status(404).json(new asyncError(404, "User not found", []));
            }

            if (user.courses && user.courses.includes(courseId)) {
                return res.status(400).json(new asyncError(400, "User already has this course", []));
            }

            // Update user
            const updateData: any = { $push: { courses: courseId } };
            if (status) {
                updateData.status = status;
            }

            const updatedUser = await Profile.findByIdAndUpdate(
                userId,
                updateData,
                { new: true }
            );

            return res.status(200).json(
                new asyncResponse(200, "User courses updated successfully", {
                    user: updatedUser
                })
            );
        } catch (error) {
            logger.error(`Error updating user courses: ${error}`);
            return res.status(500).json(new asyncError(500, "Failed to update user courses", []));
        }
    });
}

export default new AdminEnrollmentController();
