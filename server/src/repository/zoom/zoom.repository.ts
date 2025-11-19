import { IBatch, IZoomMeeting } from "@/Types/Models.Types";
import Attendance from '@/models/Meeting/attendence.model';
import ZoomMeeting from "@/models/Meeting/meeting.model";
import serviceResponse from "@/utils/serviceResponse";
import Batch from "@/models/Courses/batches.model";
import logger from "@/utils/logger";
import { IAttendance } from "@/Types/Models.Types";
import { IAttendanceParent } from "@/Types/Models.Types";
import { ObjectId } from "mongoose";
import SendReminderService from "@/services/Whatsapp/sendReminder.service";
import Profile from "@/models/Profile/profile.model";



class ZoomRepository {
    async createZoomMeeting(batchId: ObjectId, zoomMeeting: Partial<IZoomMeeting>) {
        const newZoomMeeting = await ZoomMeeting.create(zoomMeeting);
        if (!newZoomMeeting) {
            logger.error("Zoom meeting could not be created");
            return new serviceResponse<null>(false, 400, "Zoom meeting could not be created", null);
        }
        const batch = await Batch.findById(batchId);
        if (!batch) {
            logger.error("Batch not found");
            return new serviceResponse<null>(false, 404, "Batch not found", null);
        }
        // Log incoming data
        logger.info(`ZoomRepository.createZoomMeeting - Incoming meeting data:`);
        logger.info(`  newZoomMeeting.meeting_url (join): ${newZoomMeeting.meeting_url}`);
        logger.info(`  newZoomMeeting.meeting_start_url: ${newZoomMeeting.meeting_start_url}`);
        
        
        // Final validation before assignment
        const joinUrl = newZoomMeeting.meeting_url;
        const startUrl = newZoomMeeting.meeting_start_url;
        
        if (!joinUrl || !startUrl) {
            logger.error(`CRITICAL: Missing URL values - joinUrl: ${joinUrl}, startUrl: ${startUrl}`);
            throw new Error('Missing URL values in zoom meeting data');
        }
        
        if (joinUrl === startUrl) {
            logger.error(`CRITICAL: Attempting to save identical URLs!`);
            logger.error(`Both URLs are: ${joinUrl}`);
            // Don't throw error, but log it prominently
        }
        
        batch.zoom_meeting_id = newZoomMeeting.meeting_id;
        batch.zoom_meeting_password = newZoomMeeting.meeting_password;
        batch.zoom_join_url = joinUrl;
        batch.zoom_start_url = startUrl;
        
        logger.info(`Batch assignment complete:`);
        logger.info(`  batch.zoom_join_url = ${batch.zoom_join_url}`);
        logger.info(`  batch.zoom_start_url = ${batch.zoom_start_url}`);
        
        await batch.save();
        
        // Send WhatsApp reminders to all students in the batch
        try {
            logger.info(`Fetching students for batch ${batchId} to send WhatsApp reminders`);
            
            // Populate the students to get their phone numbers
            const populatedBatch = await Batch.findById(batchId).populate('students');
            
            if (populatedBatch && populatedBatch.students && populatedBatch.students.length > 0) {
                const studentPhones: string[] = [];
                
                // Extract phone numbers from student profiles
                for (const student of populatedBatch.students) {
                    if (typeof student === 'object' && 'phone' in student) {
                        const profile = student as any; // Type assertion since we know it's populated
                        if (profile.phone) {
                            studentPhones.push(profile.phone);
                        }
                    }
                }
                
                if (studentPhones.length > 0) {
                    logger.info(`Sending WhatsApp reminders to ${studentPhones.length} students`);
                    
                    // Send bulk reminders asynchronously (don't wait for completion)
                    SendReminderService.sendBulkReminders(studentPhones, joinUrl)
                        .then(result => {
                            if (result.success) {
                                logger.info(`WhatsApp reminders sent successfully: ${result.message}`);
                            } else {
                                logger.error(`Some WhatsApp reminders failed: ${result.message}`);
                            }
                        })
                        .catch(error => {
                            logger.error(`Error sending WhatsApp reminders: ${error}`);
                        });
                } else {
                    logger.info(`No student phone numbers found for batch ${batchId}`);
                }
            } else {
                logger.info(`No students enrolled in batch ${batchId} yet`);
            }
        } catch (error) {
            // Don't fail the zoom meeting creation if reminder sending fails
            logger.error(`Error processing WhatsApp reminders for batch ${batchId}: ${error}`);
        }
        
        return new serviceResponse<{ zoomMeeting: IZoomMeeting }>(true, 200, "Zoom meeting created successfully", { zoomMeeting: newZoomMeeting });
    }

    async getZoomMeeting(batchId: string) {



        const zoomMeeting = await ZoomMeeting.findOne({ batch_id: batchId });
        if (!zoomMeeting) {
            logger.error("Zoom meeting not found");
            return new serviceResponse<null>(false, 404, "Zoom meeting not found", null);
        }
        return new serviceResponse<{ zoomMeeting: IZoomMeeting }>(true, 200, "Zoom meeting found successfully", { zoomMeeting: zoomMeeting });
    }

    async getAllMettingsData() {

        const startOfYesterday = new Date();
        startOfYesterday.setHours(0, 0, 0, 0); // Start of 5th October
        startOfYesterday.setDate(startOfYesterday.getDate() - 1);

        const endOfYesterday = new Date(startOfYesterday);
        endOfYesterday.setHours(23, 59, 59, 999);

        const zoomMeetings = await ZoomMeeting.find(
            {
                createdAt: {
                  $gte: startOfYesterday, // 5th October 00:00:00
                  $lte: endOfYesterday    // 5th October 23:59:59
                }
              }
        );
        if (!zoomMeetings) {
            logger.error("Zoom meetings not found");
            return new serviceResponse<null>(false, 404, "Zoom meetings not found", null);
        }
        return new serviceResponse<{ zoomMeetings: IZoomMeeting[] }>(true, 200, "Zoom meetings found successfully", { zoomMeetings: zoomMeetings });
    }

    async updateZoomMeeting(batchId: string, zoomMeeting: IZoomMeeting) {
        const updatedZoomMeeting = await ZoomMeeting.findByIdAndUpdate(batchId, zoomMeeting, { new: true });
        if (!updatedZoomMeeting) {
            logger.error("Zoom meeting could not be updated");
            return new serviceResponse<null>(false, 400, "Zoom meeting could not be updated", null);
        }
        const batch = await Batch.findById(batchId);
        if (!batch) {
            logger.error("Batch not found");
            return new serviceResponse<null>(false, 404, "Batch not found", null);
        }
        // Validate URLs before saving
        if (updatedZoomMeeting.meeting_url === updatedZoomMeeting.meeting_start_url) {
            logger.warn(`Warning: Same URL being stored for join and start URLs in batch ${batchId} during update`);
            logger.warn(`meeting_url: ${updatedZoomMeeting.meeting_url}`);
            logger.warn(`meeting_start_url: ${updatedZoomMeeting.meeting_start_url}`);
        }
        
        batch.zoom_meeting_id = updatedZoomMeeting.meeting_id;
        batch.zoom_meeting_password = updatedZoomMeeting.meeting_password;
        batch.zoom_join_url = updatedZoomMeeting.meeting_url;
        batch.zoom_start_url = updatedZoomMeeting.meeting_start_url;
        
        logger.info(`Updating Zoom URLs for batch ${batchId} - Join: ${batch.zoom_join_url}, Start: ${batch.zoom_start_url}`);
        
        await batch.save();
        return new serviceResponse<{ zoomMeeting: IZoomMeeting }>(true, 200, "Zoom meeting updated successfully", { zoomMeeting: updatedZoomMeeting });
    }

    async createAttendance(batch_id: string, attendance: IAttendance[]) {
        // Filter out attendance records that already exist
        const filteredAttendance: IAttendance[] = [];
        
        for (const attendanceRecord of attendance) {
            let isDuplicate = false;
            
            // Check for duplicates by schedule_id if it exists
            if (attendanceRecord.schedule_id) {
                const existingBySchedule = await Attendance.findOne({
                    attendance: {
                        $elemMatch: {
                            schedule_id: attendanceRecord.schedule_id
                        }
                    }
                });
                
                if (existingBySchedule) {
                    logger.info(`Attendance record with schedule_id ${attendanceRecord.schedule_id} already exists. Skipping creation.`);
                    isDuplicate = true;
                }
            }
            
            // Also check for duplicates by user_id + batch_id + same date (if schedule_id check didn't find a duplicate)
            if (!isDuplicate) {
                const attendanceDate = attendanceRecord.date ? new Date(attendanceRecord.date) : new Date();
                attendanceDate.setHours(0, 0, 0, 0);
                const nextDay = new Date(attendanceDate);
                nextDay.setDate(nextDay.getDate() + 1);
                
                const existingByUserAndDate = await Attendance.findOne({
                    batch_id: batch_id,
                    attendance_date: {
                        $gte: attendanceDate,
                        $lt: nextDay
                    },
                    attendance: {
                        $elemMatch: {
                            user_id: attendanceRecord.user_id
                        }
                    }
                });
                
                if (existingByUserAndDate) {
                    logger.info(`Attendance record for user ${attendanceRecord.user_id} in batch ${batch_id} on ${attendanceDate.toISOString()} already exists. Skipping creation.`);
                    isDuplicate = true;
                }
            }
            
            // Only add if not a duplicate
            if (!isDuplicate) {
                filteredAttendance.push(attendanceRecord);
            }
        }
        
        // If all attendance records were duplicates, return early
        if (filteredAttendance.length === 0) {
            logger.info("All attendance records already exist. No new records to create.");
            return new serviceResponse<null>(true, 200, "All attendance records already exist", null);
        }
        
        const newAttendance = {
            batch_id: batch_id,
            attendance_date: new Date(),
            attendance: filteredAttendance
        }
        const createdAttendance = await Attendance.create(newAttendance);
        if (!createdAttendance) {
            logger.error("Attendance could not be created");
            return new serviceResponse<null>(false, 400, "Attendance could not be created", null);
        }
        return new serviceResponse<{ attendance: IAttendanceParent }>(true, 200, "Attendance created successfully", { attendance: createdAttendance });
    }

    async addMeetingRecordingUrl(batch_id: string, recording_url: string, recording_password?: string) {
        logger.info(`Attempting to add recording URL to batch ${batch_id}: ${recording_url}`);
        
        const batch = await Batch.findById(batch_id);
        if (!batch) {
            logger.error(`Batch not found with ID: ${batch_id}`);
            return new serviceResponse<null>(false, 404, "Batch not found", null);
        }

        logger.info(`Found batch: ${batch._id}, current recording URL: ${batch.zoom_meeting_recording_url}`);
        
        batch.zoom_meeting_recording_url = recording_url;
        if (recording_password) {
            batch.zoom_meeting_recording_password = recording_password;
        }
        const savedBatch = await batch.save();
        
        logger.info(`Successfully saved batch ${batch_id} with recording URL: ${savedBatch.zoom_meeting_recording_url}`);
        
        return new serviceResponse<{ batch: IBatch }>(true, 200, "Meeting recording url added successfully", { batch: savedBatch });
    }

    /**
     * Clear Zoom meeting links from all batches (for daily cleanup)
     */
    async clearZoomMeetingLinksFromAllBatches(): Promise<serviceResponse<{ clearedCount: number; totalBatches: number; batchesWithLinks: number }>> {
        try {
            logger.info('Starting to clear Zoom meeting links from all batches...');
            
            // First, count total batches and batches with zoom links
            const totalBatches = await Batch.countDocuments({});
            const batchesWithLinks = await Batch.countDocuments({
                $or: [
                    { zoom_meeting_id: { $exists: true, $nin: [null, ""] } },
                    { zoom_join_url: { $exists: true, $nin: [null, ""] } },
                    { zoom_start_url: { $exists: true, $nin: [null, ""] } }
                ]
            });
            
            logger.info(`Found ${totalBatches} total batches, ${batchesWithLinks} batches have Zoom links`);
            
            // Clear zoom links from ALL batches - update all documents regardless of whether they have the fields
            // This ensures even batches with null/empty values get processed
            const result = await Batch.updateMany(
                {}, // Empty filter = all batches
                {
                    $unset: {
                        zoom_meeting_id: "",
                        zoom_meeting_password: "",
                        zoom_join_url: "",
                        zoom_start_url: ""
                    }
                },
                { 
                    // Set multi: true to ensure all matching documents are updated
                    // This is the default but being explicit
                }
            );

            // Verify the cleanup worked by checking how many still have links
            const remainingWithLinks = await Batch.countDocuments({
                $or: [
                    { zoom_meeting_id: { $exists: true, $nin: [null, ""] } },
                    { zoom_join_url: { $exists: true, $nin: [null, ""] } },
                    { zoom_start_url: { $exists: true, $nin: [null, ""] } }
                ]
            });

            logger.info(`Cleanup completed: Matched ${result.matchedCount} batches, modified ${result.modifiedCount} batches`);
            logger.info(`After cleanup: ${remainingWithLinks} batches still have Zoom links (should be 0)`);
            
            if (remainingWithLinks > 0) {
                logger.warn(`WARNING: ${remainingWithLinks} batches still have Zoom links after cleanup. This may indicate a problem.`);
                // Log which batches still have links for debugging
                const batchesStillWithLinks = await Batch.find({
                    $or: [
                        { zoom_meeting_id: { $exists: true, $nin: [null, ""] } },
                        { zoom_join_url: { $exists: true, $nin: [null, ""] } },
                        { zoom_start_url: { $exists: true, $nin: [null, ""] } }
                    ]
                }).select('_id title zoom_meeting_id zoom_join_url').limit(10);
                
                if (batchesStillWithLinks.length > 0) {
                    logger.warn(`Sample batches still with links: ${batchesStillWithLinks.map(b => `${b._id}: ${b.title}`).join(', ')}`);
                }
            }

            return new serviceResponse<{ clearedCount: number; totalBatches: number; batchesWithLinks: number }>(
                true,
                200,
                `Cleared Zoom meeting links from ${result.modifiedCount} batches`,
                { 
                    clearedCount: result.modifiedCount,
                    totalBatches,
                    batchesWithLinks: batchesWithLinks // before cleanup
                }
            );
        } catch (error) {
            logger.error(`Error clearing Zoom meeting links: ${error}`);
            return new serviceResponse<{ clearedCount: number; totalBatches: number; batchesWithLinks: number }>(
                false, 
                500, 
                `Error clearing Zoom meeting links: ${error}`, 
                { clearedCount: 0, totalBatches: 0, batchesWithLinks: 0 }
            );
        }
    }
}

export default new ZoomRepository();