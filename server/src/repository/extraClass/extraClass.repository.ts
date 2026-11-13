import Profile from "@/models/Profile/profile.model";
import ExtraClass from "@/models/Courses/extraClass.model";
import BatchSchedule from "@/models/Courses/batch_schedules";
import { IExtraClass } from "@/Types/Models.Types";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";
import mongoose from "mongoose";

class ExtraClassRepository {

    /**
     * Check available email for the meeting based on time slot
     * Uses the same logic as batch schedule with 1-hour buffer
     * Checks conflicts with both BatchSchedule and ExtraClass
     */
    async checkAvailableEmailForTheMeeting(date: Date, startTime: string, endTime: string, excludeExtraClassId?: string) {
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
                if (minutes < 0) {
                    minutes += 24 * 60;
                }
                if (minutes >= 24 * 60) {
                    minutes -= 24 * 60;
                }
                const hours = Math.floor(minutes / 60);
                const mins = minutes % 60;
                return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
            };

            // Calculate buffer times (1 hour before and after)
            const requestedStartMinutes = timeToMinutes(startTime);
            const requestedEndMinutes = timeToMinutes(endTime);
            
            const bufferStartTime = minutesToTime(requestedStartMinutes - 60); // 1 hour before
            const bufferEndTime = minutesToTime(requestedEndMinutes + 60); // 1 hour after

            logger.info(`Checking email availability for extra class on ${date.toISOString().split('T')[0]} at ${startTime}-${endTime} with buffer ${bufferStartTime}-${bufferEndTime}`);

            // Get day of week for the date to check against BatchSchedule
            const dayOfWeek = date.getDay();

            // Build query for conflicting batch schedules on the same day of week
            const batchConflictQuery = {
                day_of_week: dayOfWeek,
                $or: [
                    { start_time: { $gte: bufferStartTime, $lt: bufferEndTime } },
                    { end_time: { $gt: bufferStartTime, $lte: bufferEndTime } },
                    { start_time: { $lte: bufferStartTime }, end_time: { $gte: bufferEndTime } },
                    { start_time: { $gte: bufferStartTime }, end_time: { $lte: bufferEndTime } }
                ]
            };

            // Find conflicting batch schedules
            const conflictingBatchSchedules = await BatchSchedule.find(batchConflictQuery);
            logger.info(`Found ${conflictingBatchSchedules.length} conflicting batch schedules on day ${dayOfWeek}`);

            // Build query for conflicting extra classes on the same date
            const startOfDay = new Date(date);
            startOfDay.setHours(0, 0, 0, 0);
            const endOfDay = new Date(date);
            endOfDay.setHours(23, 59, 59, 999);

            const extraClassConflictQuery: any = {
                date: { $gte: startOfDay, $lte: endOfDay },
                $or: [
                    { start_time: { $gte: bufferStartTime, $lt: bufferEndTime } },
                    { end_time: { $gt: bufferStartTime, $lte: bufferEndTime } },
                    { start_time: { $lte: bufferStartTime }, end_time: { $gte: bufferEndTime } },
                    { start_time: { $gte: bufferStartTime }, end_time: { $lte: bufferEndTime } }
                ]
            };

            // Exclude current extra class if updating
            if (excludeExtraClassId) {
                extraClassConflictQuery._id = { $ne: excludeExtraClassId };
            }

            // Find conflicting extra classes
            const conflictingExtraClasses = await ExtraClass.find(extraClassConflictQuery);
            logger.info(`Found ${conflictingExtraClasses.length} conflicting extra classes on ${date.toISOString().split('T')[0]}`);

            // Collect used emails from both sources
            const usedEmails = new Set<string>();
            
            conflictingBatchSchedules.forEach(schedule => {
                if (schedule.emailforTheMeeting) {
                    usedEmails.add(schedule.emailforTheMeeting);
                }
            });
            
            conflictingExtraClasses.forEach(extraClass => {
                if (extraClass.emailForTheMeeting) {
                    usedEmails.add(extraClass.emailForTheMeeting);
                }
            });

            logger.info(`Emails in use during buffer window: ${Array.from(usedEmails).join(', ')}`);

            // Find the first available email that's not in use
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

    /**
     * Create a new extra class
     */
    async createExtraClass(userId: string, extraClassData: IExtraClass) {
        try {
            const user = await Profile.findById(userId);
            if (!user) {
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            if (user.role !== "admin") {
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "User is not an admin", null);
            }

            // Validate trainer exists
            if (!mongoose.Types.ObjectId.isValid(extraClassData.trainer_id.toString())) {
                logger.error("Invalid trainer_id format");
                return new serviceResponse<null>(false, 400, "Invalid trainer_id format", null);
            }

            const trainer = await Profile.findById(extraClassData.trainer_id);
            if (!trainer) {
                logger.error("Trainer not found");
                return new serviceResponse<null>(false, 404, "Trainer not found", null);
            }
            if (trainer.role !== "trainer") {
                logger.error("Selected user is not a trainer");
                return new serviceResponse<null>(false, 400, "Selected user is not a trainer", null);
            }

            // Validate student IDs if provided
            if (extraClassData.student_id && extraClassData.student_id.length > 0) {
                for (const studentId of extraClassData.student_id) {
                    if (!mongoose.Types.ObjectId.isValid(studentId.toString())) {
                        logger.error(`Invalid studentId format: ${studentId}`);
                        return new serviceResponse<null>(false, 400, `Invalid studentId format: ${studentId}`, null);
                    }
                    const student = await Profile.findById(studentId);
                    if (!student) {
                        logger.error(`Student not found: ${studentId}`);
                        return new serviceResponse<null>(false, 404, `Student not found: ${studentId}`, null);
                    }
                }
            }

            // Dynamically select email based on time conflicts.
            // (Temporary classes always carry date/start/end — validated by the controller.)
            const classDate = new Date(extraClassData.date!);
            const availableEmailResponse = await this.checkAvailableEmailForTheMeeting(
                classDate,
                extraClassData.start_time!,
                extraClassData.end_time!
            );

            if (!availableEmailResponse?.success || !availableEmailResponse.data?.availableEmail) {
                logger.error(`No available email found for extra class at ${extraClassData.start_time}-${extraClassData.end_time}`);
                return new serviceResponse<null>(false, 409, "No available email found for this time slot", null);
            }

            extraClassData.emailForTheMeeting = availableEmailResponse.data.availableEmail;
            logger.info(`Selected email ${extraClassData.emailForTheMeeting} for extra class on ${classDate.toISOString().split('T')[0]} at ${extraClassData.start_time}-${extraClassData.end_time}`);

            const newExtraClass = await ExtraClass.create(extraClassData);
            if (!newExtraClass) {
                logger.error("Extra class could not be created");
                return new serviceResponse<null>(false, 400, "Extra class could not be created", null);
            }

            // Populate the created extra class
            const populatedExtraClass = await ExtraClass.findById(newExtraClass._id)
                .populate('trainer_id', 'first_name last_name email phone')
                .populate('student_id', 'first_name last_name email phone');

            if (!populatedExtraClass) {
                logger.error("Extra class could not be populated after creation");
                return new serviceResponse<null>(false, 500, "Extra class created but could not be retrieved", null);
            }

            return new serviceResponse<{ extraClass: IExtraClass }>(true, 200, "Extra class created successfully", { extraClass: populatedExtraClass });
        } catch (error: any) {
            logger.error(`Error creating extra class: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error creating extra class: ${error.message}`, null);
        }
    }

    /**
     * Get extra class by ID
     */
    async getExtraClassById(id: string) {
        try {
            if (!mongoose.Types.ObjectId.isValid(id)) {
                logger.error("Invalid Extra Class ID format");
                return new serviceResponse<null>(false, 400, "Invalid Extra Class ID format", null);
            }

            const extraClass = await ExtraClass.findById(id)
                .populate('trainer_id', 'first_name last_name email phone')
                .populate('student_id', 'first_name last_name email phone');
            
            if (!extraClass) {
                logger.error("Extra class not found");
                return new serviceResponse<null>(false, 404, "Extra class not found", null);
            }
            
            return new serviceResponse<{ extraClass: IExtraClass }>(true, 200, "Extra class found successfully", { extraClass: extraClass });
        } catch (error: any) {
            logger.error(`Error fetching extra class: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error fetching extra class: ${error.message}`, null);
        }
    }

    /**
     * Get all extra classes
     */
    async getAllExtraClasses() {
        try {
            // Admin list: show temporary classes and permanent templates (both parent-less),
            // but hide the generated occurrence docs (they're an implementation detail).
            const parentless = await ExtraClass.find({ parent_extra_class_id: null })
                .populate('trainer_id', 'first_name last_name email phone')
                .populate('student_id', 'first_name last_name email phone')
                .sort({ date: 1, start_time: 1 })
                .lean();

            // A permanent template is undated, so its own Zoom fields are always empty —
            // the start/join links live on the dated OCCURRENCE. Attach the current/next
            // occurrence's Zoom links + timing to each template row so the admin can Start
            // or Join the imminent session directly (previously templates showed "—",
            // leaving the admin with no way to start a recurring class).
            const now = new Date();
            const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

            const extraClasses = await Promise.all((parentless as any[]).map(async (ec: any) => {
                if (ec.class_type !== 'permanent') return ec;

                // Skip sessions that have already ENDED today, otherwise the row keeps
                // advertising a finished session as "Next" for the rest of the day (e.g. at
                // 9:50 PM it still showed a 10:00-11:00 class that ended 11 hours earlier).
                const candidates: any[] = await ExtraClass.find({
                    parent_extra_class_id: ec._id,
                    date: { $gte: startOfToday },
                })
                    .sort({ date: 1, start_time: 1 })
                    .select('date start_time end_time zoom_meeting_id zoom_start_url zoom_join_url zoom_meeting_password')
                    .lean();

                const startOfTomorrow = new Date(startOfToday);
                startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);
                const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

                const occ: any = candidates.find((o) => {
                    const d = new Date(o.date);
                    const isToday = d >= startOfToday && d < startOfTomorrow;
                    // Future dates always qualify; today's only while it hasn't ended yet.
                    return !isToday || o.end_time > nowHHMM;
                });

                if (!occ) return ec;

                return {
                    ...ec,
                    // Surface the imminent session so the admin row can render Start/Join.
                    active_occurrence_id: occ._id,
                    occurrence_date: occ.date,
                    occurrence_start_time: occ.start_time,
                    occurrence_end_time: occ.end_time,
                    zoom_meeting_id: occ.zoom_meeting_id,
                    zoom_start_url: occ.zoom_start_url,
                    zoom_join_url: occ.zoom_join_url,
                    zoom_meeting_password: occ.zoom_meeting_password,
                };
            }));

            return new serviceResponse<{ extraClasses: IExtraClass[] }>(
                true,
                200,
                extraClasses.length > 0 ? "Extra classes found successfully" : "No extra classes found",
                { extraClasses: extraClasses as any }
            );
        } catch (error: any) {
            logger.error(`Error fetching extra classes: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error fetching extra classes: ${error.message}`, null);
        }
    }

    /**
     * Get extra classes by trainer ID
     */
    async getExtraClassesByTrainerId(trainerId: string) {
        try {
            if (!mongoose.Types.ObjectId.isValid(trainerId)) {
                logger.error("Invalid trainerId format");
                return new serviceResponse<null>(false, 400, "Invalid trainerId format", null);
            }

            // Only concrete, dated sessions (temporary + permanent occurrences).
            // Undated permanent templates are excluded.
            const extraClasses = await ExtraClass.find({ trainer_id: trainerId, date: { $exists: true, $ne: null } })
                .populate('trainer_id', 'first_name last_name email phone')
                .populate('student_id', 'first_name last_name email phone')
                .sort({ date: 1, start_time: 1 });

            return new serviceResponse<{ extraClasses: IExtraClass[] }>(
                true,
                200,
                extraClasses.length > 0 ? "Extra classes found successfully" : "No extra classes found for this trainer",
                { extraClasses: extraClasses }
            );
        } catch (error: any) {
            logger.error(`Error fetching extra classes by trainerId: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error fetching extra classes: ${error.message}`, null);
        }
    }

    /**
     * Get extra classes by student ID
     */
    async getExtraClassesByStudentId(studentId: string) {
        try {
            if (!mongoose.Types.ObjectId.isValid(studentId)) {
                logger.error("Invalid studentId format");
                return new serviceResponse<null>(false, 400, "Invalid studentId format", null);
            }

            // Only concrete, dated sessions (temporary + permanent occurrences).
            // Undated permanent templates are excluded.
            const extraClasses = await ExtraClass.find({ student_id: studentId, date: { $exists: true, $ne: null } })
                .populate('trainer_id', 'first_name last_name email phone')
                .populate('student_id', 'first_name last_name email phone')
                .sort({ date: 1, start_time: 1 });

            return new serviceResponse<{ extraClasses: IExtraClass[] }>(
                true,
                200,
                extraClasses.length > 0 ? "Extra classes found successfully" : "No extra classes found for this student",
                { extraClasses: extraClasses }
            );
        } catch (error: any) {
            logger.error(`Error fetching extra classes by studentId: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error fetching extra classes: ${error.message}`, null);
        }
    }

    /**
     * Get extra classes scheduled for today
     */
    async getTodayExtraClasses() {
        try {
            const now = new Date();
            const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

            const extraClasses = await ExtraClass.find({
                date: { $gte: startOfDay, $lte: endOfDay }
            })
                .populate('trainer_id', 'first_name last_name email phone')
                .populate('student_id', 'first_name last_name email phone')
                .sort({ start_time: 1 });
            
            return new serviceResponse<{ extraClasses: IExtraClass[] }>(
                true, 
                200, 
                extraClasses.length > 0 ? "Today's extra classes found successfully" : "No extra classes scheduled for today", 
                { extraClasses: extraClasses }
            );
        } catch (error: any) {
            logger.error(`Error fetching today's extra classes: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error fetching today's extra classes: ${error.message}`, null);
        }
    }

    /**
     * Update extra class
     */
    async updateExtraClass(id: string, extraClassData: Partial<IExtraClass>) {
        try {
            if (!mongoose.Types.ObjectId.isValid(id)) {
                logger.error("Invalid Extra Class ID format");
                return new serviceResponse<null>(false, 400, "Invalid Extra Class ID format", null);
            }

            // Get existing extra class
            const existingExtraClass = await ExtraClass.findById(id);
            if (!existingExtraClass) {
                logger.error("Extra class not found for update");
                return new serviceResponse<null>(false, 404, "Extra class not found", null);
            }

            // Check if date, start_time, or end_time changed - if so, re-validate email.
            // (updateExtraClass only handles dated docs — templates go through updatePermanentTemplate.)
            const dateChanged = extraClassData.date !== undefined &&
                new Date(extraClassData.date).getTime() !== new Date(existingExtraClass.date!).getTime();
            const startTimeChanged = extraClassData.start_time !== undefined &&
                extraClassData.start_time !== existingExtraClass.start_time;
            const endTimeChanged = extraClassData.end_time !== undefined &&
                extraClassData.end_time !== existingExtraClass.end_time;

            if (dateChanged || startTimeChanged || endTimeChanged) {
                const newDate = extraClassData.date ? new Date(extraClassData.date) : new Date(existingExtraClass.date!);
                const newStartTime = (extraClassData.start_time ?? existingExtraClass.start_time)!;
                const newEndTime = (extraClassData.end_time ?? existingExtraClass.end_time)!;

                // Check for available email, excluding current extra class from conflict check
                const availableEmailResponse = await this.checkAvailableEmailForTheMeeting(
                    newDate,
                    newStartTime,
                    newEndTime,
                    id
                );

                if (!availableEmailResponse?.success || !availableEmailResponse.data?.availableEmail) {
                    logger.error(`No available email found for updated extra class at ${newStartTime}-${newEndTime}`);
                    return new serviceResponse<null>(false, 409, "No available email found for this time slot", null);
                }

                // Update the email for the extra class
                extraClassData.emailForTheMeeting = availableEmailResponse.data.availableEmail;
                logger.info(`Updated email for extra class ${id}: ${existingExtraClass.emailForTheMeeting} -> ${availableEmailResponse.data.availableEmail}`);
            }

            // Validate trainer if being updated
            if (extraClassData.trainer_id) {
                if (!mongoose.Types.ObjectId.isValid(extraClassData.trainer_id.toString())) {
                    logger.error("Invalid trainer_id format");
                    return new serviceResponse<null>(false, 400, "Invalid trainer_id format", null);
                }
                const trainer = await Profile.findById(extraClassData.trainer_id);
                if (!trainer) {
                    logger.error("Trainer not found");
                    return new serviceResponse<null>(false, 404, "Trainer not found", null);
                }
            }

            // Validate student IDs if provided
            if (extraClassData.student_id && extraClassData.student_id.length > 0) {
                for (const studentId of extraClassData.student_id) {
                    if (!mongoose.Types.ObjectId.isValid(studentId.toString())) {
                        logger.error(`Invalid studentId format: ${studentId}`);
                        return new serviceResponse<null>(false, 400, `Invalid studentId format: ${studentId}`, null);
                    }
                    const student = await Profile.findById(studentId);
                    if (!student) {
                        logger.error(`Student not found: ${studentId}`);
                        return new serviceResponse<null>(false, 404, `Student not found: ${studentId}`, null);
                    }
                }
            }

            const updatedExtraClass = await ExtraClass.findByIdAndUpdate(id, extraClassData, { new: true })
                .populate('trainer_id', 'first_name last_name email phone')
                .populate('student_id', 'first_name last_name email phone');
            
            if (!updatedExtraClass) {
                logger.error("Extra class could not be updated");
                return new serviceResponse<null>(false, 400, "Extra class could not be updated", null);
            }
            
            return new serviceResponse<{ extraClass: IExtraClass }>(true, 200, "Extra class updated successfully", { extraClass: updatedExtraClass });
        } catch (error: any) {
            logger.error(`Error updating extra class: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error updating extra class: ${error.message}`, null);
        }
    }

    /**
     * Delete extra class
     */
    async deleteExtraClass(id: string) {
        try {
            if (!mongoose.Types.ObjectId.isValid(id)) {
                logger.error("Invalid Extra Class ID format");
                return new serviceResponse<null>(false, 400, "Invalid Extra Class ID format", null);
            }

            const deletedExtraClass = await ExtraClass.findByIdAndDelete(id);
            if (!deletedExtraClass) {
                logger.error("Extra class not found for deletion");
                return new serviceResponse<null>(false, 404, "Extra class not found", null);
            }

            // If this was a permanent template, remove ALL of its occurrences (past, current
            // and future) so the class disappears everywhere — admin, trainer AND student —
            // immediately. An explicit admin delete means "remove it entirely"; the 3-day
            // recording retention only applies to the automatic expiry cleanup, not to a
            // manual delete. (Previously only future occurrences were removed, so today's /
            // recent sessions lingered and stayed visible to trainers and students.)
            const isTemplate = deletedExtraClass.class_type === 'permanent' && !deletedExtraClass.parent_extra_class_id;
            if (isTemplate) {
                const result = await ExtraClass.deleteMany({ parent_extra_class_id: id });
                logger.info(`Deleted ${result.deletedCount} occurrence(s) for permanent template ${id}`);
            }

            logger.info(`Successfully deleted extra class ${id}`);
            return new serviceResponse<{ extraClass: IExtraClass }>(true, 200, "Extra class deleted successfully", { extraClass: deletedExtraClass });
        } catch (error: any) {
            logger.error(`Error deleting extra class: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error deleting extra class: ${error.message}`, null);
        }
    }

    /**
     * Create a permanent (recurring) extra-class TEMPLATE. The template is undated and
     * only carries the recurrence rule; the occurrence generator materializes concrete
     * dated sessions from it. Reuses the same admin/trainer/student validation as a
     * temporary class but skips date/time and Zoom-email selection.
     */
    /**
     * Anchor the WEEKLY/MONTHLY_ALTERNATE parity to the FIRST occurrence date (first date on
     * or after `from` that matches the recurrence's days), NOT the creation day. Using the
     * creation day was wrong whenever the first matching weekday fell in a later week/month
     * than creation — e.g. a Sunday-only class created on a Saturday got timing #2 first
     * instead of the #1 the admin entered. Anchoring to the first occurrence guarantees the
     * first session uses the first timing, and alternation proceeds from there.
     */
    private computeAnchorDate(recurrence: any, from: Date): Date {
        const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
        if (!recurrence?.days?.length) return start;
        const isMonthly = String(recurrence.rule || '').startsWith('MONTHLY');
        for (let off = 0; off <= 366; off++) {
            const d = new Date(start);
            d.setDate(start.getDate() + off);
            if (!recurrence.days.includes(d.getDay())) continue;
            if (isMonthly && d.getDate() > 7) continue; // monthly rules fire on the first matching weekday
            return d;
        }
        return start;
    }

    async createPermanentTemplate(userId: string, data: Partial<IExtraClass>) {
        try {
            const user = await Profile.findById(userId);
            if (!user) {
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            if (user.role !== "admin") {
                return new serviceResponse<null>(false, 403, "User is not an admin", null);
            }

            if (!data.trainer_id || !mongoose.Types.ObjectId.isValid(data.trainer_id.toString())) {
                return new serviceResponse<null>(false, 400, "Invalid trainer_id format", null);
            }
            const trainer = await Profile.findById(data.trainer_id);
            if (!trainer) {
                return new serviceResponse<null>(false, 404, "Trainer not found", null);
            }
            if (trainer.role !== "trainer") {
                return new serviceResponse<null>(false, 400, "Selected user is not a trainer", null);
            }

            if (data.student_id && data.student_id.length > 0) {
                for (const studentId of data.student_id) {
                    if (!mongoose.Types.ObjectId.isValid(studentId.toString())) {
                        return new serviceResponse<null>(false, 400, `Invalid studentId format: ${studentId}`, null);
                    }
                    const student = await Profile.findById(studentId);
                    if (!student) {
                        return new serviceResponse<null>(false, 404, `Student not found: ${studentId}`, null);
                    }
                }
            }

            // Anchor to the first occurrence so the first session uses the first timing.
            const anchorDate = this.computeAnchorDate(data.recurrence, new Date());

            const template = await ExtraClass.create({
                class_type: 'permanent',
                parent_extra_class_id: null,
                trainer_id: data.trainer_id,
                student_id: data.student_id || [],
                batch_ids: data.batch_ids || [],
                recurrence: {
                    days: data.recurrence!.days,
                    timings: data.recurrence!.timings,
                    rule: data.recurrence!.rule,
                    anchor_date: anchorDate,
                },
                student_selection_mode: data.student_selection_mode || 'manual',
                selection_course_ids: data.student_selection_mode === 'course' ? (data.selection_course_ids || []) : [],
                qa_form_enabled: !!data.qa_form_enabled,
                qa_form_link: data.qa_form_enabled ? data.qa_form_link : undefined,
            } as Partial<IExtraClass>);

            const populated = await ExtraClass.findById(template._id)
                .populate('trainer_id', 'first_name last_name email phone')
                .populate('student_id', 'first_name last_name email phone');

            return new serviceResponse<{ extraClass: IExtraClass }>(true, 200, "Permanent extra class created successfully", { extraClass: populated as IExtraClass });
        } catch (error: any) {
            logger.error(`Error creating permanent extra class: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error creating permanent extra class: ${error.message}`, null);
        }
    }

    /**
     * Update a permanent template's recurrence/trainer/students. Deletes future
     * un-started occurrences so the caller can regenerate them from the new rule.
     */
    async updatePermanentTemplate(id: string, data: Partial<IExtraClass>) {
        try {
            if (!mongoose.Types.ObjectId.isValid(id)) {
                return new serviceResponse<null>(false, 400, "Invalid Extra Class ID format", null);
            }
            const existing = await ExtraClass.findById(id);
            if (!existing) {
                return new serviceResponse<null>(false, 404, "Extra class not found", null);
            }
            const isTemplate = existing.class_type === 'permanent' && !existing.parent_extra_class_id;
            if (!isTemplate) {
                return new serviceResponse<null>(false, 400, "Target is not a permanent extra class template", null);
            }

            if (data.trainer_id) {
                if (!mongoose.Types.ObjectId.isValid(data.trainer_id.toString())) {
                    return new serviceResponse<null>(false, 400, "Invalid trainer_id format", null);
                }
                const trainer = await Profile.findById(data.trainer_id);
                if (!trainer) {
                    return new serviceResponse<null>(false, 404, "Trainer not found", null);
                }
            }
            if (data.student_id && data.student_id.length > 0) {
                for (const studentId of data.student_id) {
                    if (!mongoose.Types.ObjectId.isValid(studentId.toString())) {
                        return new serviceResponse<null>(false, 400, `Invalid studentId format: ${studentId}`, null);
                    }
                    const student = await Profile.findById(studentId);
                    if (!student) {
                        return new serviceResponse<null>(false, 404, `Student not found: ${studentId}`, null);
                    }
                }
            }

            const update: any = {};
            if (data.trainer_id) update.trainer_id = data.trainer_id;
            if (data.student_id) update.student_id = data.student_id;
            if (data.batch_ids) update.batch_ids = data.batch_ids;
            if (data.student_selection_mode !== undefined) {
                update.student_selection_mode = data.student_selection_mode;
                update.selection_course_ids = data.student_selection_mode === 'course' ? (data.selection_course_ids || []) : [];
            }
            if (data.qa_form_enabled !== undefined) {
                update.qa_form_enabled = !!data.qa_form_enabled;
                update.qa_form_link = data.qa_form_enabled ? data.qa_form_link : undefined;
            }
            if (data.recurrence) {
                // PRESERVE the existing anchor. For *_ALTERNATE rules the anchor defines the
                // alternation PHASE (which week gets which timing), so re-anchoring to "the
                // next occurrence" on every edit silently shifts the whole schedule by one
                // week — e.g. a Sat 10-11am / 7-8pm alternating class flipped to the wrong
                // slot just because an admin changed the roster. Only compute an anchor when
                // there isn't one yet (legacy templates), or when the recurrence changed in a
                // way that makes the old phase meaningless (different weekdays or rule).
                const prev: any = existing.recurrence || {};
                const daysChanged = JSON.stringify([...(data.recurrence.days || [])].sort())
                    !== JSON.stringify([...(prev.days || [])].sort());
                const ruleChanged = data.recurrence.rule !== prev.rule;
                const keepAnchor = prev.anchor_date && !daysChanged && !ruleChanged;

                update.recurrence = {
                    days: data.recurrence.days,
                    timings: data.recurrence.timings,
                    rule: data.recurrence.rule,
                    anchor_date: keepAnchor
                        ? prev.anchor_date
                        : this.computeAnchorDate(data.recurrence, new Date()),
                };
            }

            const updated = await ExtraClass.findByIdAndUpdate(id, update, { new: true })
                .populate('trainer_id', 'first_name last_name email phone')
                .populate('student_id', 'first_name last_name email phone');

            // Drop future un-started occurrences; caller regenerates from the new rule.
            await this.deleteFutureOccurrences(id);

            return new serviceResponse<{ extraClass: IExtraClass }>(true, 200, "Permanent extra class updated successfully", { extraClass: updated as IExtraClass });
        } catch (error: any) {
            logger.error(`Error updating permanent extra class: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error updating permanent extra class: ${error.message}`, null);
        }
    }

    /**
     * Delete a template's future, not-yet-started occurrences. Past/ongoing occurrences
     * are preserved (their recordings expire via the normal 3-day cleanup).
     */
    async deleteFutureOccurrences(templateId: string) {
        try {
            const now = new Date();
            const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

            const occurrences = await ExtraClass.find({
                parent_extra_class_id: templateId,
                date: { $gte: startOfToday },
            }).select('_id date start_time');

            const idsToDelete = occurrences
                .filter((occ: any) => {
                    const occDay = new Date(occ.date);
                    const isToday = occDay.getFullYear() === startOfToday.getFullYear()
                        && occDay.getMonth() === startOfToday.getMonth()
                        && occDay.getDate() === startOfToday.getDate();
                    // Future day → always; today → only if it hasn't started yet.
                    return isToday ? (occ.start_time > nowHHMM) : true;
                })
                .map((occ: any) => occ._id);

            if (idsToDelete.length > 0) {
                await ExtraClass.deleteMany({ _id: { $in: idsToDelete } });
                logger.info(`Deleted ${idsToDelete.length} future occurrence(s) for template ${templateId}`);
            }
            return idsToDelete.length;
        } catch (error: any) {
            logger.error(`Error deleting future occurrences for template ${templateId}: ${error.message}`);
            return 0;
        }
    }

    /**
     * Clear Zoom meeting links from all extra classes (for daily cleanup).
     *
     * Note: zoom_meeting_id is intentionally NOT cleared here. The recording-fetch
     * automation needs it to retrieve recordings up to several hours after a class
     * ends (including past midnight for late-evening classes). Clearing it daily
     * caused late classes to silently lose their recordings. The student-facing
     * join/start links are still cleared. Stale meeting IDs are removed when the
     * extra class itself is deleted by the expiration cleanup.
     */
    async clearZoomMeetingLinksFromAllExtraClasses() {
        try {
            logger.info('Starting to clear Zoom meeting links from all extra classes...');

            const result = await ExtraClass.updateMany(
                {},
                {
                    $unset: {
                        zoom_meeting_password: "",
                        zoom_join_url: "",
                        zoom_start_url: ""
                    }
                }
            );

            logger.info(`Cleanup completed: Modified ${result.modifiedCount} extra classes`);
            
            return new serviceResponse<{ clearedCount: number }>(
                true,
                200,
                `Cleared Zoom meeting links from ${result.modifiedCount} extra classes`,
                { clearedCount: result.modifiedCount }
            );
        } catch (error) {
            logger.error(`Error clearing Zoom meeting links from extra classes: ${error}`);
            return new serviceResponse<{ clearedCount: number }>(
                false, 
                500, 
                `Error clearing Zoom meeting links: ${error}`, 
                { clearedCount: 0 }
            );
        }
    }

    /**
     * Add recording URL to extra class
     */
    async addMeetingRecordingUrl(extraClassId: string, recordingUrl: string, recordingPassword?: string) {
        try {
            logger.info(`Attempting to add recording URL to extra class ${extraClassId}: ${recordingUrl}`);
            
            const extraClass = await ExtraClass.findById(extraClassId);
            if (!extraClass) {
                logger.error(`Extra class not found with ID: ${extraClassId}`);
                return new serviceResponse<null>(false, 404, "Extra class not found", null);
            }

            // Check if this exact recording URL already exists to avoid duplicates
            const existingRecording = extraClass.recordings?.find(
                (rec: any) => rec.recording_url === recordingUrl
            );
            
            if (existingRecording) {
                logger.info(`Recording URL already exists for extra class ${extraClassId}, skipping duplicate`);
                return new serviceResponse<{ extraClass: IExtraClass }>(true, 200, "Recording already exists", { extraClass });
            }

            // Calculate expiry date - 72 hours (3 days) from now
            const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
            
            // Create new recording entry
            const newRecording = {
                recording_url: recordingUrl,
                recording_password: recordingPassword || undefined,
                recorded_at: new Date(),
                expires_at: expiresAt
            };

            // Initialize recordings array if it doesn't exist
            if (!extraClass.recordings) {
                extraClass.recordings = [];
            }

            // Add new recording to the array
            extraClass.recordings.push(newRecording as any);
            
            const savedExtraClass = await extraClass.save();
            
            logger.info(`Successfully added recording to extra class ${extraClassId}. Total recordings: ${savedExtraClass.recordings?.length || 0}`);
            
            return new serviceResponse<{ extraClass: IExtraClass }>(true, 200, "Meeting recording url added successfully", { extraClass: savedExtraClass });
        } catch (error: any) {
            logger.error(`Error adding recording to extra class: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error adding recording: ${error.message}`, null);
        }
    }

    /**
     * Update Zoom meeting details for an extra class
     */
    async updateZoomMeetingDetails(
        extraClassId: string, 
        zoomData: {
            zoom_meeting_id: string;
            zoom_meeting_password?: string; // absent for Google Meet (no meeting password)
            zoom_join_url: string;
            zoom_start_url: string;
        }
    ) {
        try {
            const extraClass = await ExtraClass.findById(extraClassId);
            if (!extraClass) {
                logger.error(`Extra class not found with ID: ${extraClassId}`);
                return new serviceResponse<null>(false, 404, "Extra class not found", null);
            }

            extraClass.zoom_meeting_id = zoomData.zoom_meeting_id;
            extraClass.zoom_meeting_password = zoomData.zoom_meeting_password;
            extraClass.zoom_join_url = zoomData.zoom_join_url;
            extraClass.zoom_start_url = zoomData.zoom_start_url;

            await extraClass.save();

            logger.info(`Updated Zoom meeting details for extra class ${extraClassId}`);
            return new serviceResponse<{ extraClass: IExtraClass }>(true, 200, "Zoom meeting details updated successfully", { extraClass });
        } catch (error: any) {
            logger.error(`Error updating Zoom meeting details: ${error.message}`);
            return new serviceResponse<null>(false, 500, `Error updating Zoom meeting details: ${error.message}`, null);
        }
    }
}

export default new ExtraClassRepository();

