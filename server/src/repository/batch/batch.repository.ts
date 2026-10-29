import Profile from "@/models/Profile/profile.model";
import Batch from "@/models/Courses/batches.model";
import BatchSchedule from "@/models/Courses/batch_schedules";
import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
import ZoomMeeting from "@/models/Meeting/meeting.model";
import Attendance from "@/models/Meeting/attendence.model";
import { IBatch } from "@/Types/Models.Types";
import { IBatchSchedule } from "@/Types/Models.Types";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";
import mongoose from "mongoose";
import { isEnrollmentExpired } from "@/utils/enrollmentExpiration";

class BatchRepository {

    async checkAvailableEmailForTheMeeting(startTime:Date,endTime:Date, dayOfWeek?: number) {
        try {
            // Available email options
            const availableEmails = [
                "support@pregnancy101.in",
                "rita@pregnancy101.in", 
                "info@pregnancy101.in"
            ];

            // Convert time strings to minutes for easier comparison
            const timeToMinutes = (timeStr: string): number => {
                const [hours, minutes] = timeStr.split(':').map(Number);
                return hours * 60 + minutes;
            };

            // Helper function to convert minutes back to time string
            const minutesToTime = (minutes: number): string => {
                // Handle negative minutes (e.g., for times before midnight)
                if (minutes < 0) {
                    minutes += 24 * 60; // Add 24 hours
                }
                // Handle minutes exceeding 24 hours
                if (minutes >= 24 * 60) {
                    minutes -= 24 * 60; // Subtract 24 hours
                }
                const hours = Math.floor(minutes / 60);
                const mins = minutes % 60;
                return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
            };

            const requestedStartTime = startTime.toTimeString().slice(0, 5);
            const requestedEndTime = endTime.toTimeString().slice(0, 5);

            // Calculate buffer times (1 hour before and after)
            const requestedStartMinutes = timeToMinutes(requestedStartTime);
            const requestedEndMinutes = timeToMinutes(requestedEndTime);
            
            const bufferStartTime = minutesToTime(requestedStartMinutes - 60); // 1 hour before
            const bufferEndTime = minutesToTime(requestedEndMinutes + 60); // 1 hour after

            logger.info(`Checking email availability for ${requestedStartTime}-${requestedEndTime} with buffer ${bufferStartTime}-${bufferEndTime}`);

            // Build query for conflicting schedules with buffer
            const conflictQuery: any = {
                $or: [
                    // Check if any existing meeting overlaps with our buffer window
                    // Case 1: Existing meeting starts within our buffer window
                    {
                        start_time: { $gte: bufferStartTime, $lt: bufferEndTime }
                    },
                    // Case 2: Existing meeting ends within our buffer window
                    {
                        end_time: { $gt: bufferStartTime, $lte: bufferEndTime }
                    },
                    // Case 3: Existing meeting completely encompasses our buffer window
                    {
                        start_time: { $lte: bufferStartTime },
                        end_time: { $gte: bufferEndTime }
                    },
                    // Case 4: Our buffer window completely encompasses existing meeting
                    {
                        start_time: { $gte: bufferStartTime },
                        end_time: { $lte: bufferEndTime }
                    }
                ]
            };

            // If dayOfWeek is provided, only check conflicts on the same day
            if (dayOfWeek !== undefined) {
                conflictQuery.day_of_week = dayOfWeek;
            }

            // Find all batch schedules that have time conflicts with the requested time + buffer
            const conflictingSchedules = await BatchSchedule.find(conflictQuery);

            logger.info(`Found ${conflictingSchedules.length} conflicting schedules within buffer time`);

            // Get all emails that are currently in use during the conflicting time (including buffer)
            const usedEmails = new Set(conflictingSchedules.map(schedule => schedule.emailforTheMeeting));

            logger.info(`Emails in use during buffer window: ${Array.from(usedEmails).join(', ')}`);

            // Find the first available email that's not in use
            const availableEmail = availableEmails.find(email => !usedEmails.has(email));

            if (!availableEmail) {
                logger.error("No available email found for the requested time slot with 1-hour buffer");
                return new serviceResponse(false, 409, "No available email found for the requested time slot with 1-hour buffer", {availableEmail:""});
            }

            logger.info(`Available email found: ${availableEmail} for time slot ${startTime} - ${endTime} (buffer: ${bufferStartTime} - ${bufferEndTime})`);
            return new serviceResponse<{ availableEmail: string }>(true, 200, "Available email found", { availableEmail });

        } catch (error) {
            logger.error(`Error checking available email for meeting: ${error}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    // Same as checkAvailableEmailForTheMeeting but excludes a specific schedule (for updates)
    async checkAvailableEmailForTheMeetingExcludingSchedule(startTime: Date, endTime: Date, dayOfWeek: number, excludeScheduleId: string) {
        try {
            const availableEmails = [
                "support@pregnancy101.in",
                "rita@pregnancy101.in", 
                "info@pregnancy101.in"
            ];

            const timeToMinutes = (timeStr: string): number => {
                const [hours, minutes] = timeStr.split(':').map(Number);
                return hours * 60 + minutes;
            };

            const minutesToTime = (minutes: number): string => {
                if (minutes < 0) minutes += 24 * 60;
                if (minutes >= 24 * 60) minutes -= 24 * 60;
                const hours = Math.floor(minutes / 60);
                const mins = minutes % 60;
                return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
            };

            const requestedStartTime = startTime.toTimeString().slice(0, 5);
            const requestedEndTime = endTime.toTimeString().slice(0, 5);

            const requestedStartMinutes = timeToMinutes(requestedStartTime);
            const requestedEndMinutes = timeToMinutes(requestedEndTime);
            
            const bufferStartTime = minutesToTime(requestedStartMinutes - 60);
            const bufferEndTime = minutesToTime(requestedEndMinutes + 60);

            logger.info(`Checking email availability (excluding ${excludeScheduleId}) for ${requestedStartTime}-${requestedEndTime} with buffer ${bufferStartTime}-${bufferEndTime}`);

            const conflictQuery: any = {
                _id: { $ne: excludeScheduleId }, // Exclude the schedule being updated
                day_of_week: dayOfWeek,
                $or: [
                    { start_time: { $gte: bufferStartTime, $lt: bufferEndTime } },
                    { end_time: { $gt: bufferStartTime, $lte: bufferEndTime } },
                    { start_time: { $lte: bufferStartTime }, end_time: { $gte: bufferEndTime } },
                    { start_time: { $gte: bufferStartTime }, end_time: { $lte: bufferEndTime } }
                ]
            };

            const conflictingSchedules = await BatchSchedule.find(conflictQuery);

            logger.info(`Found ${conflictingSchedules.length} conflicting schedules (excluding current) within buffer time`);

            const usedEmails = new Set(conflictingSchedules.map(schedule => schedule.emailforTheMeeting));

            logger.info(`Emails in use during buffer window: ${Array.from(usedEmails).join(', ')}`);

            const availableEmail = availableEmails.find(email => !usedEmails.has(email));

            if (!availableEmail) {
                logger.error("No available email found for the requested time slot with 1-hour buffer");
                return new serviceResponse(false, 409, "No available email found for the requested time slot with 1-hour buffer", { availableEmail: "" });
            }

            logger.info(`Available email found: ${availableEmail} for time slot ${startTime} - ${endTime}`);
            return new serviceResponse<{ availableEmail: string }>(true, 200, "Available email found", { availableEmail });

        } catch (error) {
            logger.error(`Error checking available email for meeting: ${error}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    async createBatch(userId:string,batch: IBatch) {

        const user = await Profile.findById(userId);
        if(!user){
            logger.error("User not found");
            return new serviceResponse<null>(false, 404, "User not found", null);
        }
        if(user.role !== "admin"){
            logger.error("User is not an admin");
            return new serviceResponse<null>(false, 403, "User is not an admin", null);
        }
        const newBatch = await Batch.create(batch);
        if (!newBatch) {
            logger.error("Batch could not be created");
            return new serviceResponse<null>(false, 400, "Batch could not be created", null);
        }
        // Note: Email selection now happens dynamically when creating schedules/meetings
        return new serviceResponse<{ batch: IBatch }>(true, 200, "Batch created successfully", { batch: newBatch });
    }

    async createBatchSchedule(userId:string,batchSchedule: IBatchSchedule) {
        console.log("DEBUG: Repository - createBatchSchedule called");
        console.log("DEBUG: Repository - userId:", userId);
        console.log("DEBUG: Repository - batchSchedule:", batchSchedule);
        console.log("DEBUG: Repository - batch_id:", batchSchedule.batch_id);
        console.log("DEBUG: Repository - batch_id type:", typeof batchSchedule.batch_id);

        // Validate ObjectId format
        if (!mongoose.Types.ObjectId.isValid(batchSchedule.batch_id.toString())) {
            logger.error("Invalid batch_id format");
            return new serviceResponse<null>(false, 400, "Invalid batch_id format", null);
        }

        const user = await Profile.findById(userId);
        if(!user){
            logger.error("User not found");
            return new serviceResponse<null>(false, 404, "User not found", null);
        }
        if(user.role !== "admin"){
            logger.error("User is not an admin");
            return new serviceResponse<null>(false, 403, "User is not an admin", null);
        }

        console.log("DEBUG: Repository - Looking for batch with ID:", batchSchedule.batch_id);
        const batch = await Batch.findById(batchSchedule.batch_id).populate('course_id', 'title types');
        
        if(!batch){
            logger.error("Batch not found");
            return new serviceResponse<null>(false, 404, "Batch not found", null);
        }

        const courseType = (batch.course_id as any)?.types;
        const isWebinarCourse = courseType === 'webinar';
        if (isWebinarCourse && !batchSchedule.webinar_link) {
            logger.error("Webinar link is required for webinar course schedules");
            return new serviceResponse<null>(false, 400, "Webinar link is required for webinar course schedules", null);
        }

        // Dynamically select email based on time conflicts for Zoom-backed schedules.
        // Webinar courses use a permanent webinar link and do not need a Zoom host email.
        // Calculate meeting start and end times for the schedule.
        const today = new Date();
        const [startHour, startMin] = batchSchedule.start_time.split(':').map(Number);
        const [endHour, endMin] = batchSchedule.end_time.split(':').map(Number);
        
        const meetingStartTime = new Date(today);
        meetingStartTime.setHours(startHour, startMin, 0, 0);
        
        const meetingEndTime = new Date(today);
        meetingEndTime.setHours(endHour, endMin, 0, 0);

        if (!isWebinarCourse) {
            // Get available email for this time slot and day
            const availableEmailResponse = await this.checkAvailableEmailForTheMeeting(
                meetingStartTime,
                meetingEndTime,
                batchSchedule.day_of_week
            );

            if (!availableEmailResponse?.success || !availableEmailResponse.data?.availableEmail) {
                logger.error(`No available email found for schedule at ${batchSchedule.start_time}-${batchSchedule.end_time} on day ${batchSchedule.day_of_week}`);
                return new serviceResponse<null>(false, 409, "No available email found for this time slot", null);
            }

            batchSchedule.emailforTheMeeting = availableEmailResponse.data.availableEmail;
            batchSchedule.webinar_link = undefined;
            batchSchedule.webinar_link_mode = undefined;
            batchSchedule.trial_webinar_link = undefined;
            batchSchedule.trial_webinar_link_mode = undefined;
            console.log(`DEBUG: Repository - Selected email ${batchSchedule.emailforTheMeeting} for schedule ${batchSchedule.start_time}-${batchSchedule.end_time}`)
        } else {
            batchSchedule.emailforTheMeeting = undefined;
            // Anything other than an explicit 'multiple' means the link is a single
            // webinar — the pre-existing behaviour for schedules created before this field.
            batchSchedule.webinar_link_mode = batchSchedule.webinar_link_mode === 'multiple' ? 'multiple' : 'single';
            if (batchSchedule.trial_webinar_link) {
                batchSchedule.trial_webinar_link_mode = batchSchedule.trial_webinar_link_mode === 'multiple' ? 'multiple' : 'single';
            } else {
                batchSchedule.trial_webinar_link_mode = undefined;
            }
        }
        
        let newBatchSchedule;
        try {
            newBatchSchedule = await BatchSchedule.create(batchSchedule);
            if (!newBatchSchedule) {
                logger.error("Batch schedule could not be created");
                return new serviceResponse<null>(false, 400, "Batch schedule could not be created", null);
            }
            console.log("DEBUG: Repository - Schedule created successfully:", newBatchSchedule);
        } catch (error: any) {
            console.log("DEBUG: Repository - Error creating schedule:", error);
            if (error.code === 11000) {
                logger.error("Schedule already exists for this batch and day");
                return new serviceResponse<null>(false, 409, "Schedule already exists for this batch and day", null);
            }
            logger.error(`Error creating batch schedule:${error.message}`);
            return new serviceResponse<null>(false, 400, `Error creating batch schedule: ${error.message}`, null);
        }
        const batchToUpdate = await Batch.findById(batchSchedule.batch_id);
        if(!batchToUpdate){
            logger.error("Batch not found");
            return new serviceResponse<null>(false, 404, "Batch not found", null);
        }
        if (!batchToUpdate.schedule) {
            batchToUpdate.schedule = [];
        }
        batchToUpdate.schedule.push(newBatchSchedule._id as any);
        await batchToUpdate.save();
        return new serviceResponse<{ batchSchedule: IBatchSchedule }>(true, 200, "Batch schedule created successfully", { batchSchedule: newBatchSchedule });
    }

    async getBatchById(id: string) {
        const batch = await Batch.findById(id)
            .populate('course_id', 'title types')
            .populate('trainer_id', 'first_name last_name')
            .populate('students', 'first_name last_name email phone role');
        if (!batch) {
            logger.error("Batch not found");
            return new serviceResponse<null>(false, 404, "Batch not found", null);
        }

        // Enhance students with expiration info from their enrollments
        const now = new Date();
        const courseId = (batch.course_id as any)?._id || batch.course_id;
        
        if (batch.students && batch.students.length > 0 && courseId) {
            const studentIds = batch.students.map((s: any) => s._id);
            
            // Get enrollments for all students in this batch for the course
            const enrollments = await Enrollment.find({
                student_id: { $in: studentIds },
                course_id: courseId
            }).select('student_id expire_date');
            
            // Create a map of student_id -> enrollment data
            const enrollmentMap = new Map();
            enrollments.forEach((enrollment: any) => {
                const studentIdStr = enrollment.student_id.toString();
                // If multiple enrollments exist, use the one with latest expire_date
                const existing = enrollmentMap.get(studentIdStr);
                if (!existing || (enrollment.expire_date && (!existing.expire_date || enrollment.expire_date > existing.expire_date))) {
                    enrollmentMap.set(studentIdStr, {
                        expire_date: enrollment.expire_date,
                        is_expired: enrollment.expire_date ? new Date(enrollment.expire_date) < now : false
                    });
                }
            });
            
            // Enhance each student with expiration info
            const enhancedStudents = batch.students.map((student: any) => {
                const studentData = student.toObject ? student.toObject() : student;
                const enrollmentInfo = enrollmentMap.get(studentData._id.toString());
                return {
                    ...studentData,
                    expire_date: enrollmentInfo?.expire_date || null,
                    is_expired: enrollmentInfo?.is_expired || false
                };
            });
            
            // Return batch with enhanced students
            const batchData = batch.toObject ? batch.toObject() : batch;
            return new serviceResponse<{ batch: any }>(true, 200, "Batch found successfully", { 
                batch: { ...batchData, students: enhancedStudents } 
            });
        }
        
        return new serviceResponse<{ batch: IBatch }>(true, 200, "Batch found successfully", { batch: batch });
    }

    async getBatchScheduleById(id: string) {
        const batchSchedule = await BatchSchedule.findById(id);
        if (!batchSchedule) {
            logger.error("Batch schedule not found");
            return new serviceResponse<null>(false, 404, "Batch schedule not found", null);
        }
        return new serviceResponse<{ batchSchedule: IBatchSchedule }>(true, 200, "Batch schedule found successfully", { batchSchedule: batchSchedule });
    }

    async getBatchByCourseId(courseId: string) {
        const batch = await Batch.find({ course_id: courseId });
        if (!batch || batch.length === 0) {
            logger.error("Batch not found");
            return new serviceResponse<null>(false, 404, "Batch not found", null);
        }
        return new serviceResponse<{ batch: IBatch[] }>(true, 200, "Batch found successfully", { batch: batch });
    }

    async getBatchScheduleByBatchId(batchId: string) {
        const batchSchedule = await BatchSchedule.find({ batch_id: batchId });
        if (!batchSchedule || batchSchedule.length === 0) {
            logger.error("Batch schedule not found");
            return new serviceResponse<null>(false, 404, "Batch schedule not found", null);
        }
        return new serviceResponse<{ batchSchedule: IBatchSchedule[] }>(true, 200, "Batch schedule found successfully", { batchSchedule: batchSchedule });
    }

    async updateBatch(id: string, batch: IBatch) {
        const updatedBatch = await Batch.findByIdAndUpdate(id, batch, { new: true });
        if (!updatedBatch) {
            logger.error("Batch could not be updated");
            return new serviceResponse<null>(false, 400, "Batch could not be updated", null);
        }
        return new serviceResponse<{ batch: IBatch }>(true, 200, "Batch updated successfully", { batch: updatedBatch });
    }

    async updateBatchSchedule(id: string, batchSchedule: IBatchSchedule) {
        // Get the existing schedule to check if time/day changed
        const existingSchedule = await BatchSchedule.findById(id).populate({
            path: 'batch_id',
            select: 'course_id',
            populate: {
                path: 'course_id',
                select: 'types'
            }
        });
        if (!existingSchedule) {
            logger.error("Batch schedule not found for update");
            return new serviceResponse<null>(false, 404, "Batch schedule not found", null);
        }

        const batch = existingSchedule.batch_id as any;
        const courseType = batch?.course_id?.types;
        const isWebinarCourse = courseType === 'webinar';
        const nextWebinarLink = batchSchedule.webinar_link ?? existingSchedule.webinar_link;

        if (isWebinarCourse && !nextWebinarLink) {
            logger.error("Webinar link is required for webinar course schedules");
            return new serviceResponse<null>(false, 400, "Webinar link is required for webinar course schedules", null);
        }

        // Check if day_of_week, start_time, or end_time changed - if so, re-validate email
        const dayChanged = batchSchedule.day_of_week !== undefined && batchSchedule.day_of_week !== existingSchedule.day_of_week;
        const startTimeChanged = batchSchedule.start_time !== undefined && batchSchedule.start_time !== existingSchedule.start_time;
        const endTimeChanged = batchSchedule.end_time !== undefined && batchSchedule.end_time !== existingSchedule.end_time;

        if (!isWebinarCourse && (dayChanged || startTimeChanged || endTimeChanged)) {
            // Time or day changed - need to re-check email availability
            const newDayOfWeek = batchSchedule.day_of_week ?? existingSchedule.day_of_week;
            const newStartTime = batchSchedule.start_time ?? existingSchedule.start_time;
            const newEndTime = batchSchedule.end_time ?? existingSchedule.end_time;

            // Calculate meeting times
            const today = new Date();
            const [startHour, startMin] = newStartTime.split(':').map(Number);
            const [endHour, endMin] = newEndTime.split(':').map(Number);
            
            const meetingStartTime = new Date(today);
            meetingStartTime.setHours(startHour, startMin, 0, 0);
            
            const meetingEndTime = new Date(today);
            meetingEndTime.setHours(endHour, endMin, 0, 0);

            // Check for available email, excluding current schedule from conflict check
            const availableEmailResponse = await this.checkAvailableEmailForTheMeetingExcludingSchedule(
                meetingStartTime,
                meetingEndTime,
                newDayOfWeek,
                id // Exclude current schedule from conflict check
            );

            if (!availableEmailResponse?.success || !availableEmailResponse.data?.availableEmail) {
                logger.error(`No available email found for updated schedule at ${newStartTime}-${newEndTime} on day ${newDayOfWeek}`);
                return new serviceResponse<null>(false, 409, "No available email found for this time slot", null);
            }

            // Update the email for the schedule
            batchSchedule.emailforTheMeeting = availableEmailResponse.data.availableEmail;
            logger.info(`Updated email for schedule ${id}: ${existingSchedule.emailforTheMeeting} -> ${availableEmailResponse.data.availableEmail}`);
        }

        if (isWebinarCourse) {
            batchSchedule.emailforTheMeeting = undefined;
            if (batchSchedule.webinar_link_mode !== undefined) {
                batchSchedule.webinar_link_mode = batchSchedule.webinar_link_mode === 'multiple' ? 'multiple' : 'single';
            }
            if (batchSchedule.trial_webinar_link) {
                batchSchedule.trial_webinar_link_mode = batchSchedule.trial_webinar_link_mode === 'multiple' ? 'multiple' : 'single';
            } else if (batchSchedule.trial_webinar_link !== undefined) {
                batchSchedule.trial_webinar_link_mode = undefined;
            }
        } else {
            batchSchedule.webinar_link = undefined;
            batchSchedule.webinar_link_mode = undefined;
            batchSchedule.trial_webinar_link = undefined;
            batchSchedule.trial_webinar_link_mode = undefined;
        }

        const updatedBatchSchedule = await BatchSchedule.findByIdAndUpdate(id, batchSchedule, { new: true });
        if (!updatedBatchSchedule) {
            logger.error("Batch schedule could not be updated");
            return new serviceResponse<null>(false, 400, "Batch schedule could not be updated", null);
        }
        return new serviceResponse<{ batchSchedule: IBatchSchedule }>(true, 200, "Batch schedule updated successfully", { batchSchedule: updatedBatchSchedule });
    }

    async deleteBatch(id: string) {
        try {
            // First, get the batch to check for assigned students
            const batchToDelete = await Batch.findById(id);
            if (!batchToDelete) {
                logger.error("Batch not found for deletion");
                return new serviceResponse<null>(false, 404, "Batch not found", null);
            }
            
            const assignedStudentsCount = batchToDelete.students ? batchToDelete.students.length : 0;
            logger.info(`Deleting batch ${id} with ${assignedStudentsCount} assigned students`);
            
            // Delete all related entities associated with this batch
            
            // 1. Delete all batch schedules
            const deletedSchedules = await BatchSchedule.deleteMany({ batch_id: id });
            logger.info(`Deleted ${deletedSchedules.deletedCount} schedules for batch ${id}`);
            
            // 2. Delete all zoom meetings
            const deletedMeetings = await ZoomMeeting.deleteMany({ batch_id: id });
            logger.info(`Deleted ${deletedMeetings.deletedCount} zoom meetings for batch ${id}`);
            
            // 3. Delete all attendance records
            const deletedAttendance = await Attendance.deleteMany({ batch_id: id });
            logger.info(`Deleted ${deletedAttendance.deletedCount} attendance records for batch ${id}`);
            
            // 4. Finally, delete the batch itself
            const deletedBatch = await Batch.findByIdAndDelete(id);
            if (!deletedBatch) {
                logger.error("Batch could not be deleted");
                return new serviceResponse<null>(false, 400, "Batch could not be deleted", null);
            }
            
            const totalDeleted = deletedSchedules.deletedCount + deletedMeetings.deletedCount + deletedAttendance.deletedCount;
            logger.info(`Successfully deleted batch ${id} and ${totalDeleted} associated records (${deletedSchedules.deletedCount} schedules, ${deletedMeetings.deletedCount} meetings, ${deletedAttendance.deletedCount} attendance records). ${assignedStudentsCount} students were unassigned from this batch.`);
            
            return new serviceResponse<{ 
                batch: IBatch; 
                deletedSchedulesCount: number;
                deletedMeetingsCount: number;
                deletedAttendanceCount: number;
                totalDeletedCount: number;
                assignedStudentsCount: number;
            }>(
                true, 
                200, 
                "Batch and all associated records deleted successfully", 
                { 
                    batch: deletedBatch, 
                    deletedSchedulesCount: deletedSchedules.deletedCount,
                    deletedMeetingsCount: deletedMeetings.deletedCount,
                    deletedAttendanceCount: deletedAttendance.deletedCount,
                    totalDeletedCount: totalDeleted,
                    assignedStudentsCount: assignedStudentsCount
                }
            );
        } catch (error) {
            logger.error("Error deleting batch and related records: " + error);
            return new serviceResponse<null>(false, 500, "Failed to delete batch and related records", null);
        }
    }

    async deleteBatchSchedule(id: string) {
        const deletedBatchSchedule = await BatchSchedule.findByIdAndDelete(id);
        if (!deletedBatchSchedule) {
            logger.error("Batch schedule could not be deleted");
            return new serviceResponse<null>(false, 400, "Batch schedule could not be deleted", null);
        }
        return new serviceResponse<{ batchSchedule: IBatchSchedule }>(true, 200, "Batch schedule deleted successfully", { batchSchedule: deletedBatchSchedule });
    }

    async getAllBatches() {
        const batches = await Batch.find()
            .populate('course_id', 'title types')
            .populate('trainer_id', 'first_name last_name')
            .populate({
                path: 'schedule',
                select: 'day_of_week start_time end_time webinar_link webinar_link_mode',
                options: { sort: { day_of_week: 1 } } // Sort by day of week
            });
        if (!batches) {
            logger.error("Error fetching batches");
            return new serviceResponse<null>(false, 500, "Error fetching batches", null);
        }
        // Return success even if array is empty
        return new serviceResponse<{ batches: IBatch[] }>(true, 200, batches.length > 0 ? "Batches found successfully" : "No batches found", { batches: batches });
    }

    async getAllBatchSchedules() {
        const batchSchedules = await BatchSchedule.find().sort({ createdAt: -1 });
        if (!batchSchedules) {
            logger.error("Error fetching batch schedules");
            return new serviceResponse<null>(false, 500, "Error fetching batch schedules", null);
        }
        // Return success even if array is empty
        return new serviceResponse<IBatchSchedule[]>(true, 200, batchSchedules.length > 0 ? "Batch schedules found successfully" : "No batch schedules found", batchSchedules);
    }

    async getAllBatchesByCourseId(courseId: string) {
        const batches = await Batch.find({ course_id: courseId })
            .populate('course_id', 'title types')
            .populate('trainer_id', 'first_name last_name')
            .populate({
                path: 'schedule',
                select: 'day_of_week start_time end_time webinar_link webinar_link_mode',
                options: { sort: { day_of_week: 1 } } // Sort by day of week
            });
        if (!batches) {
            logger.error("Error fetching batches");
            return new serviceResponse<null>(false, 500, "Error fetching batches", null);
        }
        
        console.log("DEBUG: Repository - getAllBatchesByCourseId - Raw batches:", batches);
        console.log("DEBUG: Repository - First batch _id:", batches[0]?._id);
        console.log("DEBUG: Repository - First batch id:", batches[0]?.id);
        
        // Return success even if array is empty
        return new serviceResponse<{ batches: IBatch[] }>(true, 200, batches.length > 0 ? "Batches found successfully" : "No batches found", { batches: batches });
    }

    /**
     * A STUDENT puts themselves on a batch roster (time-slot selection).
     *
     * Deliberately separate from updateBatch(): that one is an admin route which
     * takes a whole `students` array, so letting students call it meant any
     * logged-in user could rewrite any roster, and two students choosing at the
     * same moment clobbered each other (read-modify-write, last write wins).
     * Here the student comes from the token, and the append is atomic.
     *
     * A course can run many batches (7 AM / 9 AM / 2 PM …) and the roster is the
     * ONLY record of which slot a student attends — reminders are driven off it
     * (see batchReminderAutomation.service.ts). So re-selecting MOVES the
     * student instead of adding a second membership.
     */
    async joinBatch(studentId: string, batchId: string) {
        if (!mongoose.Types.ObjectId.isValid(batchId)) {
            logger.error(`joinBatch: invalid batch id ${batchId}`);
            return new serviceResponse<null>(false, 400, "Invalid batch ID", null);
        }

        const batch = await Batch.findById(batchId).select('course_id title students max_students');
        if (!batch) {
            logger.error(`joinBatch: batch ${batchId} not found`);
            return new serviceResponse<null>(false, 404, "Batch not found", null);
        }

        // The student must actually own an active, paid, unexpired enrollment on
        // this batch's course — otherwise a valid token alone would be enough to
        // join any batch of any course.
        const enrollment = await Enrollment.findOne({
            student_id: studentId,
            course_id: batch.course_id
        });

        if (!enrollment) {
            logger.error(`joinBatch: student ${studentId} has no enrollment on course ${batch.course_id}`);
            return new serviceResponse<null>(false, 403, "You are not enrolled in this course", null);
        }

        if (enrollment.payment_status !== 'paid' || enrollment.status !== 'active') {
            logger.error(`joinBatch: enrollment ${enrollment._id} is ${enrollment.status}/${enrollment.payment_status}`);
            return new serviceResponse<null>(false, 403, "Your enrollment for this course is not active", null);
        }

        if (isEnrollmentExpired(enrollment)) {
            logger.error(`joinBatch: enrollment ${enrollment._id} expired on ${enrollment.expire_date}`);
            return new serviceResponse<null>(false, 403, "Your enrollment for this course has expired. Please renew to select a batch.", null);
        }

        const alreadyOnThisBatch = (batch.students || []).some(
            (id: any) => id?.toString() === studentId.toString()
        );
        if (alreadyOnThisBatch) {
            return new serviceResponse<{ batch: IBatch }>(true, 200, "You are already in this batch", { batch });
        }

        // Drop the student from any OTHER batch of the same course first, so a
        // change of slot doesn't leave them receiving both slots' reminders.
        // Done before the join so a failure here can't strand them in two slots.
        await Batch.updateMany(
            { course_id: batch.course_id, _id: { $ne: batch._id }, students: studentId },
            { $pull: { students: studentId } }
        );

        // Atomic seat claim: the capacity check and the append happen in one
        // document update, so concurrent joins can't oversubscribe the batch.
        // findOneAndUpdate (not updateOne) keeps the roster hooks on
        // batches.model.ts firing, which sync permanent-class membership.
        const updated = await Batch.findOneAndUpdate(
            {
                _id: batch._id,
                $expr: { $lt: [{ $size: { $ifNull: ["$students", []] } }, "$max_students"] }
            },
            { $addToSet: { students: studentId } },
            { new: true }
        );

        if (!updated) {
            logger.error(`joinBatch: batch ${batchId} is full`);
            return new serviceResponse<null>(false, 409, "This batch is full. Please select another batch.", null);
        }

        logger.info(`Student ${studentId} joined batch ${updated._id} ("${updated.title}")`);
        return new serviceResponse<{ batch: IBatch }>(true, 200, "Batch selected successfully", { batch: updated });
    }

    async getAllBatchSchedulesByBatchId(batchId: string) {
        const batchSchedules = await BatchSchedule.find({batch_id:batchId})
            .populate({
                path: 'batch_id',
                select: 'title course_id',
                populate: {
                    path: 'course_id',
                    select: 'title types'
                }
            });
        if(!batchSchedules || batchSchedules.length === 0){
            logger.error("Batch schedules not found");
            return new serviceResponse<null>(false, 404, "Batch schedules not found", null);
        }
        return new serviceResponse<{ batchSchedules: IBatchSchedule[] }>(true, 200, "Batch schedules found successfully", { batchSchedules: batchSchedules });
    }

    async getAvailableStudentsForCourse(courseId: string) {
        try {
            logger.info(`Fetching available students for course: ${courseId}`);
            
            // Validate courseId
            if (!courseId || courseId === 'undefined' || courseId === 'null') {
                logger.error(`Invalid courseId provided: ${courseId}`);
                return new serviceResponse<{ students: any[] }>(false, 400, "Invalid course ID provided", { students: [] });
            }
            
            // Get all paid enrollments for the course
            const enrollments = await Enrollment.find({ 
                course_id: courseId, 
                payment_status: 'paid' 
            }).populate('student_id', 'first_name last_name email phone');

            logger.info(`Found ${enrollments.length} paid enrollments for course ${courseId}`);
            
            // Debug: Log enrollment details to identify null references
            if (enrollments && enrollments.length > 0) {
                enrollments.forEach((enrollment: any, index: number) => {
                    logger.info(`Enrollment ${index}: ID=${enrollment._id}, student_id=${enrollment.student_id ? enrollment.student_id._id : 'NULL'}`);
                });
            }

            if (!enrollments || enrollments.length === 0) {
                // Let's also check if there are ANY enrollments for this course
                const allEnrollments = await Enrollment.find({ course_id: courseId });
                logger.info(`Total enrollments for course ${courseId}: ${allEnrollments.length}`);
                
                if (allEnrollments.length > 0) {
                    logger.info(`Enrollment statuses: ${allEnrollments.map(e => e.payment_status).join(', ')}`);
                }
                
                return new serviceResponse<{ students: any[] }>(true, 200, "No enrolled students found for this course", { students: [] });
            }

            // Get all batches for this course and extract student IDs already assigned
            const batches = await Batch.find({ course_id: courseId }).select('students');
            logger.info(`Found ${batches.length} batches for course ${courseId}`);
            
            const assignedStudentIds = new Set();
            
            batches.forEach(batch => {
                if (batch.students) {
                    logger.info(`Batch ${batch._id} has ${batch.students.length} students assigned`);
                    batch.students.forEach(studentId => {
                        assignedStudentIds.add(studentId.toString());
                    });
                }
            });

            logger.info(`Total assigned student IDs: ${assignedStudentIds.size}`);

            // Filter out students who are already assigned to batches
            const now = new Date();
            const availableStudents = enrollments
                .filter((enrollment: any) => {
                    // Check if student_id is populated and not null
                    if (!enrollment.student_id || !enrollment.student_id._id) {
                        logger.warn(`Enrollment ${enrollment._id} has null or missing student_id, skipping`);
                        return false;
                    }
                    
                    const studentId = enrollment.student_id._id.toString();
                    const isAssigned = assignedStudentIds.has(studentId);
                    logger.info(`Student ${studentId} assigned: ${isAssigned}`);
                    return !isAssigned;
                })
                .map((enrollment: any) => {
                    // Check if enrollment has expired
                    const expireDate = enrollment.expire_date ? new Date(enrollment.expire_date) : null;
                    const isExpired = expireDate ? expireDate < now : false;
                    
                    return {
                        _id: enrollment.student_id._id.toString(),
                        id: enrollment.student_id._id.toString(),
                        first_name: enrollment.student_id.first_name || 'Unknown',
                        last_name: enrollment.student_id.last_name || '',
                        email: enrollment.student_id.email || 'N/A',
                        phone: enrollment.student_id.phone || 'N/A',
                        enrollment_id: enrollment._id.toString(),
                        payment_status: 'paid' as const,
                        expire_date: enrollment.expire_date || null,
                        is_expired: isExpired
                    };
                });

            logger.info(`Available students after filtering: ${availableStudents.length}`);

            return new serviceResponse<{ students: any[] }>(
                true, 
                200, 
                availableStudents.length > 0 ? "Available students found successfully" : "All enrolled students are already assigned to batches", 
                { students: availableStudents }
            );

        } catch (error) {
            logger.error("Error fetching available students: " + (error instanceof Error ? error.message : String(error)));
            return new serviceResponse<null>(false, 500, "Error fetching available students", null);
        }
    }

    // Get all students from all batches of a course
    async getAllStudentsByCourse(courseId: string) {
        try {
            logger.info(`Fetching all students enrolled in course: ${courseId}`);

            // Validate courseId
            if (!courseId || courseId === 'undefined' || courseId === 'null') {
                logger.error(`Invalid courseId provided: ${courseId}`);
                return new serviceResponse<{ students: any[] }>(false, 400, "Invalid course ID provided", { students: [] });
            }

            // "Students in a course" = everyone ENROLLED in it (independent of batch assignment).
            const enrollments = await Enrollment.find({ course_id: courseId, status: { $ne: 'inactive' } })
                .populate('student_id', 'first_name last_name email phone role');

            logger.info(`Found ${enrollments.length} active enrollments for course ${courseId}`);

            // Collect unique students, excluding trainers / non-students and expired-not-renewed.
            const studentMap = new Map<string, any>();
            enrollments.forEach((enrollment: any) => {
                if (isEnrollmentExpired(enrollment)) return; // course access expired → not a member
                const student = enrollment.student_id;
                if (student && student._id && student.role === 'student') {
                    const studentId = student._id.toString();
                    if (!studentMap.has(studentId)) {
                        studentMap.set(studentId, {
                            _id: studentId,
                            id: studentId,
                            first_name: student.first_name || '',
                            last_name: student.last_name || '',
                            email: student.email || '',
                            phone: student.phone || ''
                        });
                    }
                }
            });

            const allStudents = Array.from(studentMap.values());
            logger.info(`Total unique students enrolled in course: ${allStudents.length}`);

            return new serviceResponse<{ students: any[] }>(
                true,
                200,
                allStudents.length > 0 ? "Students fetched successfully" : "No students enrolled in this course",
                { students: allStudents }
            );

        } catch (error) {
            logger.error("Error fetching all students by course: " + (error instanceof Error ? error.message : String(error)));
            return new serviceResponse<null>(false, 500, "Error fetching students by course", null);
        }
    }

    // Get student schedules for next class calculation.
    // Used by: Class Schedules page, Upcoming Classes page, and Dashboard. Expired/inactive
    // enrollments are excluded so those users see no schedules and no upcoming classes.
    async getStudentSchedules(studentId: string) {
        try {
            console.log('getStudentSchedules repository called with studentId:', studentId);
            
            // Get all enrollments for the student (paid only)
            const enrollments = await Enrollment.find({ 
                student_id: studentId,
                payment_status: 'paid'
            }).populate('course_id', 'title description types');
            
            console.log('Found enrollments for student:', enrollments.length);
            
            // Exclude expired or inactive enrollments so expired users don't see schedules, upcoming classes, or meeting links
            const activeEnrollments = enrollments.filter(
                e => e.course_id && !isEnrollmentExpired(e) && e.status !== 'inactive'
            );
            
            if (activeEnrollments.length === 0) {
                return new serviceResponse(true, 200, "No active enrollments found for student", {
                    schedules: [],
                    totalCount: 0
                });
            }
            
            // Get course IDs from active (non-expired) enrollments
            const courseIds = activeEnrollments.map(e => (e.course_id as any)?._id ?? e.course_id);
            console.log('Course IDs from enrollments:', courseIds);
            
            if (courseIds.length === 0) {
                return new serviceResponse(true, 200, "No valid course enrollments found", {
                    schedules: [],
                    totalCount: 0
                });
            }
            
            // Get live batches where the student is explicitly assigned
            const now = new Date();
            const studentBatches = await Batch.find({
                course_id: { $in: courseIds },
                students: studentId,
                start_date: { $lte: now },
                end_date: { $gte: now }
            }).populate('course_id', 'title description');
            
            console.log('Found student batches (assigned):', studentBatches.length);
            
            if (studentBatches.length === 0) {
                return new serviceResponse(true, 200, "No batches found for student", {
                    schedules: [],
                    totalCount: 0
                });
            }
            
            // Get batch IDs
            const batchIds = studentBatches.map(batch => batch._id);
            console.log('Batch IDs:', batchIds);
            
            // Get all schedules for these specific batches
            const schedules = await BatchSchedule.find({
                batch_id: { $in: batchIds }
            }).populate({
                path: 'batch_id',
                select: 'title course_id zoom_join_url zoom_meeting_id zoom_meeting_password',
                populate: {
                    path: 'course_id',
                    select: 'title types'
                }
            });
            
            console.log('Found schedules for student batches:', schedules.length);
            console.log('Sample schedule:', schedules[0]);
            
            return new serviceResponse(true, 200, "Student schedules fetched successfully", {
                schedules,
                totalCount: schedules.length
            });
        } catch (error) {
            logger.error("Error fetching student schedules: " + error);
            return new serviceResponse(false, 500, "Failed to fetch student schedules", null);
        }
    }

    // Get upcoming batch schedule meetings for enrolled student
    async getUpcomingMeetingsForStudent(studentId: string) {
        try {
            console.log('getUpcomingMeetingsForStudent repository called with studentId:', studentId);
            
            // Get current date and time
            const now = new Date();
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const currentDayOfWeek = now.getDay(); // 0 = Sunday, 1 = Monday, etc.
            const currentTime = now.toTimeString().slice(0, 5); // HH:MM format
            
            // Get all enrollments for the student (paid only)
            const enrollments = await Enrollment.find({ 
                student_id: studentId,
                payment_status: 'paid'
            }).populate('course_id', 'title description types');
            
            console.log('Found enrollments for student:', enrollments.length);
            
            // Exclude expired or inactive enrollments so expired users don't see meeting links
            const activeEnrollments = enrollments.filter(
                e => e.course_id && !isEnrollmentExpired(e) && e.status !== 'inactive'
            );
            
            if (activeEnrollments.length === 0) {
                return new serviceResponse(true, 200, "No active enrollments found for student", {
                    upcomingMeetings: [],
                    totalCount: 0
                });
            }
            
            // Get course IDs from active (non-expired) enrollments
            const courseIds = activeEnrollments.map(e => (e.course_id as any)?._id ?? e.course_id);
            
            // Get live batches where the student is explicitly assigned
            const liveBatches = await Batch.find({
                course_id: { $in: courseIds },
                students: studentId,
                start_date: { $lte: now },
                end_date: { $gte: now }
            }).populate('course_id', 'title description');
            
            if (liveBatches.length === 0) {
                return new serviceResponse(true, 200, "No live batches found", {
                    upcomingMeetings: [],
                    totalCount: 0
                });
            }
            
            // Get batch IDs
            const batchIds = liveBatches.map(batch => batch._id);
            
            // Get all schedules for these batches
            const schedules = await BatchSchedule.find({
                batch_id: { $in: batchIds }
            }).populate({
                path: 'batch_id',
                select: 'title course_id zoom_join_url zoom_meeting_id',
                populate: {
                    path: 'course_id',
                    select: 'title types'
                }
            });
            
            console.log('Found schedules:', schedules.length);
            
            // Filter for upcoming meetings (today or future, and if today, then after current time)
            const upcomingMeetings = schedules.filter(schedule => {
                const scheduleDay = schedule.day_of_week;
                const scheduleTime = schedule.start_time;
                
                // If it's a future day of the week
                if (scheduleDay > currentDayOfWeek) {
                    return true;
                }
                
                // If it's today and the time is in the future
                if (scheduleDay === currentDayOfWeek && scheduleTime > currentTime) {
                    return true;
                }
                
                return false;
            });
            
            // Sort by day of week and time
            upcomingMeetings.sort((a, b) => {
                if (a.day_of_week !== b.day_of_week) {
                    return a.day_of_week - b.day_of_week;
                }
                return a.start_time.localeCompare(b.start_time);
            });
            
            console.log('Found upcoming meetings:', upcomingMeetings.length);
            
            return new serviceResponse(true, 200, "Upcoming meetings fetched successfully", {
                upcomingMeetings,
                totalCount: upcomingMeetings.length
            });
        } catch (error) {
            logger.error("Error fetching upcoming meetings for student: " + error);
            return new serviceResponse(false, 500, "Failed to fetch upcoming meetings", null);
        }
    }

    // Get today's schedules with start and join links
    async getTodaySchedules() {
        try {
            const now = new Date();
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const currentDayOfWeek = now.getDay(); // 0 = Sunday, 1 = Monday, etc.
            
            logger.info(`Fetching schedules for day of week: ${currentDayOfWeek} (${this.getDayName(currentDayOfWeek)})`);
            
            // Get all batch schedules for today's day of week
            const todaySchedules = await BatchSchedule.find({
                day_of_week: currentDayOfWeek
            }).populate({
                path: 'batch_id',
                select: 'title course_id zoom_join_url zoom_start_url zoom_meeting_id zoom_meeting_password start_date end_date',
                populate: {
                    path: 'course_id',
                    select: 'title description types'
                }
            });
            
            logger.info(`Found ${todaySchedules.length} schedules for today`);
            
            // Filter out schedules from batches that are not currently active
            const activeTodaySchedules = todaySchedules.filter(schedule => {
                const batch = schedule.batch_id as any;
                if (!batch) return false;
                
                // Handle both string and Date object formats
                let batchStartDate: Date;
                let batchEndDate: Date;
                
                if (typeof batch.start_date === 'string') {
                    // Parse string dates properly to avoid timezone issues
                    const [batchStartYear, batchStartMonth, batchStartDay] = batch.start_date.split('-').map(Number);
                    batchStartDate = new Date(batchStartYear, batchStartMonth - 1, batchStartDay);
                } else {
                    // Handle Date objects
                    batchStartDate = new Date(batch.start_date);
                    batchStartDate.setHours(0, 0, 0, 0); // Reset time to start of day
                }
                
                if (typeof batch.end_date === 'string') {
                    // Parse string dates properly to avoid timezone issues
                    const [batchEndYear, batchEndMonth, batchEndDay] = batch.end_date.split('-').map(Number);
                    batchEndDate = new Date(batchEndYear, batchEndMonth - 1, batchEndDay);
                } else {
                    // Handle Date objects
                    batchEndDate = new Date(batch.end_date);
                    batchEndDate.setHours(0, 0, 0, 0); // Reset time to start of day
                }
                
                const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                
                // Check if batch is currently active (today is between start and end date)
                const isActive = todayDate >= batchStartDate && todayDate <= batchEndDate;
                
                logger.info(`Batch ${batch.title}: Start: ${batchStartDate.toISOString()}, End: ${batchEndDate.toISOString()}, Today: ${todayDate.toISOString()}, Active: ${isActive}`);
                
                return isActive;
            });
            
            logger.info(`Found ${activeTodaySchedules.length} active schedules for today`);
            
            // Format the response with all required information
            const formattedSchedules = activeTodaySchedules.map(schedule => {
                const batch = schedule.batch_id as any;
                const course = batch?.course_id;
                
                return {
                    _id: schedule._id,
                    batch_id: batch?._id || schedule.batch_id,
                    batch_title: batch?.title || 'Unknown Batch',
                    course_title: course?.title || 'Unknown Course',
                    course_description: course?.description || '',
                    course_type: course?.types || null,
                    day_of_week: schedule.day_of_week,
                    day_name: this.getDayName(schedule.day_of_week),
                    start_time: schedule.start_time,
                    end_time: schedule.end_time,
                    webinar_link: schedule.webinar_link || null,
                    webinar_link_mode: schedule.webinar_link_mode || 'single',
                    zoom_join_url: batch?.zoom_join_url || null,
                    zoom_start_url: batch?.zoom_start_url || null,
                    zoom_meeting_id: batch?.zoom_meeting_id || null,
                    zoom_meeting_password: batch?.zoom_meeting_password || null,
                    emailforTheMeeting: schedule.emailforTheMeeting || null,
                    batch_start_date: batch?.start_date,
                    batch_end_date: batch?.end_date
                };
            });
            
            // Sort by start time
            formattedSchedules.sort((a, b) => a.start_time.localeCompare(b.start_time));
            
            return new serviceResponse<{ schedules: any[] }>(
                true, 
                200, 
                formattedSchedules.length > 0 ? "Today's schedules found successfully" : "No schedules found for today", 
                { schedules: formattedSchedules }
            );
            
        } catch (error) {
            logger.error("Error fetching today's schedules: " + (error instanceof Error ? error.message : String(error)));
            return new serviceResponse<null>(false, 500, "Error fetching today's schedules", null);
        }
    }
    
    // Helper method to get day name from day of week number
    private getDayName(dayOfWeek: number): string {
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        return days[dayOfWeek] || 'Unknown';
    }

    // Get finished and ongoing meetings without recordings for manual fetch (only current day)
    async getFinishedMeetingsWithoutRecordings() {
        try {
            // Get current time in IST (Asia/Kolkata) timezone to match schedule times
            const now = new Date();
            
            // Get time in IST (HH:MM format)
            const istTimeString = now.toLocaleString('en-US', {
                timeZone: 'Asia/Kolkata',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false
            });
            const currentTime = istTimeString; // HH:MM format in IST
            
            // Get day of week in IST timezone
            // Create a date formatter for IST timezone
            const istDateFormatter = new Intl.DateTimeFormat('en-US', {
                timeZone: 'Asia/Kolkata',
                weekday: 'long'
            });
            const weekdayName = istDateFormatter.format(now);
            // Convert weekday name to day of week number (0 = Sunday, 1 = Monday, etc.)
            const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
            const currentDayOfWeek = weekdays.indexOf(weekdayName);
            
            if (currentDayOfWeek === -1) {
                logger.error(`Invalid weekday name: ${weekdayName}`);
                throw new Error(`Invalid weekday name: ${weekdayName}`);
            }

            // Find only today's batch schedules (current day of week in IST)
            const allSchedules = await BatchSchedule.find({
                day_of_week: currentDayOfWeek
            })
                .populate({
                    path: 'batch_id',
                    populate: [
                        { path: 'course_id', select: 'title' },
                        { path: 'trainer_id', select: 'first_name last_name' }
                    ]
                });

            const meetings: any[] = [];

            for (const schedule of allSchedules) {
                const batch = schedule.batch_id as any;
                
                // Skip if batch doesn't have zoom_meeting_id
                if (!batch || !batch.zoom_meeting_id) {
                    continue;
                }

                // Don't skip if batch already has recording - allow replacing it

                const scheduleStartTime = schedule.start_time;
                const scheduleEndTime = schedule.end_time;
                let meetingStatus: 'ongoing' | 'finished' | null = null;
                let meetingEndDate: Date | null = null;
                let hoursSinceEnd: number = 0;

                // Helper function to create a Date object representing a specific IST time today
                const createISTDate = (hours: number, minutes: number): Date => {
                    // Get current date components in IST
                    const istYear = parseInt(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric' }));
                    const istMonth = parseInt(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', month: 'numeric' })) - 1; // Month is 0-indexed
                    const istDay = parseInt(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric' }));
                    
                    // Create date string in IST format and parse it
                    // IST is UTC+5:30, so we need to create a date that represents the IST time
                    // We'll create an ISO string with IST offset
                    const istDateString = `${istYear}-${String(istMonth + 1).padStart(2, '0')}-${String(istDay).padStart(2, '0')}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00+05:30`;
                    return new Date(istDateString);
                };

                // Since we're only getting today's schedules, check if meeting is ongoing or finished
                if (scheduleStartTime <= currentTime && scheduleEndTime > currentTime) {
                    // Meeting is ongoing
                    meetingStatus = 'ongoing';
                    // Meeting will end today - create end date in IST
                    const [endHours, endMinutes] = scheduleEndTime.split(':').map(Number);
                    meetingEndDate = createISTDate(endHours, endMinutes);
                } else if (scheduleEndTime <= currentTime) {
                    // Meeting has ended today - create end date in IST
                    meetingStatus = 'finished';
                    const [endHours, endMinutes] = scheduleEndTime.split(':').map(Number);
                    meetingEndDate = createISTDate(endHours, endMinutes);
                    // Calculate hours since end (now is in UTC milliseconds, meetingEndDate is also in UTC milliseconds)
                    hoursSinceEnd = (now.getTime() - meetingEndDate.getTime()) / (1000 * 60 * 60);
                } else {
                    // Meeting hasn't started yet - skip it
                    continue;
                }

                if (meetingStatus && meetingEndDate) {
                    meetings.push({
                        batchId: batch._id.toString(),
                        batchTitle: batch.title,
                        courseName: batch.course_id?.title || 'N/A',
                        trainerName: batch.trainer_id 
                            ? `${batch.trainer_id.first_name} ${batch.trainer_id.last_name}` 
                            : 'N/A',
                        scheduleId: schedule._id.toString(),
                        dayOfWeek: schedule.day_of_week,
                        dayName: this.getDayName(schedule.day_of_week),
                        startTime: schedule.start_time,
                        endTime: schedule.end_time,
                        meetingEndDate: meetingEndDate.toISOString(),
                        hoursSinceEnd: hoursSinceEnd,
                        zoomMeetingId: batch.zoom_meeting_id,
                        status: meetingStatus,
                        canFetch: meetingStatus === 'ongoing' || (meetingStatus === 'finished' && hoursSinceEnd >= 1) // Allow fetch for ongoing meetings and finished meetings after 1 hour
                    });
                }
            }

            // Sort by meeting end date (most recent first), then by status (ongoing first)
            meetings.sort((a, b) => {
                if (a.status !== b.status) {
                    return a.status === 'ongoing' ? -1 : 1;
                }
                return new Date(b.meetingEndDate).getTime() - new Date(a.meetingEndDate).getTime();
            });

            return new serviceResponse(true, 200, "Meetings fetched successfully", {
                meetings: meetings,
                totalCount: meetings.length
            });
        } catch (error) {
            logger.error("Error fetching meetings: " + (error instanceof Error ? error.message : String(error)));
            return new serviceResponse<null>(false, 500, "Error fetching meetings", null);
        }
    }

    /**
     * Get all conflicting batches with their schedules and emails
     * Returns batches that have overlapping times on the same day
     */
    async getConflictingBatches(): Promise<serviceResponse<{
        conflicts: Array<{
            dayOfWeek: number;
            dayName: string;
            timeSlot: string;
            conflictingSchedules: Array<{
                scheduleId: string;
                batchId: string;
                batchTitle: string;
                startTime: string;
                endTime: string;
                email: string;
                courseId: string;
                courseTitle: string;
            }>;
            emailDistribution: {
                vidhi: number;
                rita: number;
                info: number;
            };
            hasEmailConflict: boolean;
        }>;
        summary: {
            totalConflicts: number;
            totalSchedulesWithConflicts: number;
            emailConflicts: number;
        };
    }>> {
        try {
            // Get all schedules with populated batch and course info
            const allSchedules = await BatchSchedule.find({})
                .populate({
                    path: 'batch_id',
                    populate: {
                        path: 'course_id',
                        select: 'title'
                    }
                });

            const conflictsMap = new Map<string, any[]>();

            // Check each schedule against all others for conflicts
            for (let i = 0; i < allSchedules.length; i++) {
                const schedule1 = allSchedules[i] as any;
                const batch1 = schedule1.batch_id;
                const course1 = batch1?.course_id;

                if (!batch1) continue;

                for (let j = i + 1; j < allSchedules.length; j++) {
                    const schedule2 = allSchedules[j] as any;
                    const batch2 = schedule2.batch_id;
                    const course2 = batch2?.course_id;

                    if (!batch2) continue;

                    // Only check conflicts on the same day
                    if (schedule1.day_of_week !== schedule2.day_of_week) continue;

                    // Check if times overlap
                    const hasConflict = this.checkTimeOverlap(
                        schedule1.start_time,
                        schedule1.end_time,
                        schedule2.start_time,
                        schedule2.end_time
                    );

                    if (hasConflict) {
                        const conflictKey = `${schedule1.day_of_week}-${this.getConflictTimeSlot(
                            schedule1.start_time,
                            schedule1.end_time,
                            schedule2.start_time,
                            schedule2.end_time
                        )}`;

                        if (!conflictsMap.has(conflictKey)) {
                            conflictsMap.set(conflictKey, []);
                        }

                        const conflictGroup = conflictsMap.get(conflictKey)!;

                        // Add schedule1 if not already in group
                        if (!conflictGroup.find(s => s.scheduleId === schedule1._id.toString())) {
                            conflictGroup.push({
                                scheduleId: schedule1._id.toString(),
                                batchId: batch1._id.toString(),
                                batchTitle: batch1.title || 'Unknown',
                                startTime: schedule1.start_time,
                                endTime: schedule1.end_time,
                                email: schedule1.emailforTheMeeting || 'Not assigned',
                                courseId: course1?._id?.toString() || 'Unknown',
                                courseTitle: course1?.title || 'Unknown'
                            });
                        }

                        // Add schedule2 if not already in group
                        if (!conflictGroup.find(s => s.scheduleId === schedule2._id.toString())) {
                            conflictGroup.push({
                                scheduleId: schedule2._id.toString(),
                                batchId: batch2._id.toString(),
                                batchTitle: batch2.title || 'Unknown',
                                startTime: schedule2.start_time,
                                endTime: schedule2.end_time,
                                email: schedule2.emailforTheMeeting || 'Not assigned',
                                courseId: course2?._id?.toString() || 'Unknown',
                                courseTitle: course2?.title || 'Unknown'
                            });
                        }
                    }
                }
            }

            // Format conflicts
            const conflicts = Array.from(conflictsMap.entries()).map(([key, schedules]) => {
                const [dayOfWeek, timeSlot] = key.split('-');
                const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
                
                // Count email distribution
                const emails = schedules.map(s => s.email);
                const emailDistribution = {
                    vidhi: emails.filter(e => e === 'support@pregnancy101.in').length,
                    rita: emails.filter(e => e === 'rita@pregnancy101.in').length,
                    info: emails.filter(e => e === 'info@pregnancy101.in').length
                };

                // Check if there are email conflicts (same email used by multiple schedules)
                const uniqueEmails = new Set(emails.filter(e => e && e !== 'Not assigned'));
                const hasEmailConflict = uniqueEmails.size < schedules.length && schedules.length > 1;

                return {
                    dayOfWeek: parseInt(dayOfWeek),
                    dayName: dayNames[parseInt(dayOfWeek)],
                    timeSlot,
                    conflictingSchedules: schedules,
                    emailDistribution,
                    hasEmailConflict
                };
            });

            // Calculate summary
            const allConflictingScheduleIds = new Set<string>();
            conflicts.forEach(conflict => {
                conflict.conflictingSchedules.forEach(schedule => {
                    allConflictingScheduleIds.add(schedule.scheduleId);
                });
            });

            const summary = {
                totalConflicts: conflicts.length,
                totalSchedulesWithConflicts: allConflictingScheduleIds.size,
                emailConflicts: conflicts.filter(c => c.hasEmailConflict).length
            };

            return new serviceResponse(true, 200, "Conflicting batches retrieved successfully", {
                conflicts,
                summary
            });

        } catch (error) {
            logger.error(`Error getting conflicting batches: ${error}`);
            return new serviceResponse(false, 500, "Error getting conflicting batches", {
                conflicts: [],
                summary: {
                    totalConflicts: 0,
                    totalSchedulesWithConflicts: 0,
                    emailConflicts: 0
                }
            });
        }
    }

    /**
     * Helper function to check if two time slots overlap
     */
    private checkTimeOverlap(
        start1: string,
        end1: string,
        start2: string,
        end2: string
    ): boolean {
        // Case 1: Meeting 1 starts within meeting 2
        if (start1 >= start2 && start1 < end2) return true;
        
        // Case 2: Meeting 1 ends within meeting 2
        if (end1 > start2 && end1 <= end2) return true;
        
        // Case 3: Meeting 1 completely encompasses meeting 2
        if (start1 <= start2 && end1 >= end2) return true;
        
        // Case 4: Meeting 2 completely encompasses meeting 1
        if (start2 <= start1 && end2 >= end1) return true;
        
        return false;
    }

    /**
     * Helper function to get conflict time slot string
     */
    private getConflictTimeSlot(
        start1: string,
        end1: string,
        start2: string,
        end2: string
    ): string {
        const starts = [start1, start2].sort();
        const ends = [end1, end2].sort();
        return `${starts[0]}-${ends[ends.length - 1]}`;
    }

}

export default new BatchRepository();
