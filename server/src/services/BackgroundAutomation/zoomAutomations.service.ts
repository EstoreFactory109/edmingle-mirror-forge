import 'dotenv/config';
import cron from 'node-cron';
import Batch from '@/models/Courses/batches.model';
import BatchSchedule from '@/models/Courses/batch_schedules';
import ZoomService from '@/services/zoom/zoom.service';
import ZoomRepository from '@/repository/zoom/zoom.repository';
import BatchRepository from '@/repository/batch/batch.repository';
import logger from '@/utils/logger';
import { ObjectId } from 'mongoose';
import automationSettings, { AutomationSettings } from '@/config/automation.settings';

export class ZoomAutomationService {
    private static instance: ZoomAutomationService;
    private isRunning = false;

    private constructor() {}

    public static getInstance(): ZoomAutomationService {
        if (!ZoomAutomationService.instance) {
            ZoomAutomationService.instance = new ZoomAutomationService();
        }
        return ZoomAutomationService.instance;
    }

    /**
     * Start the automation service with cron jobs
     */
    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Zoom automation service is already running');
            return;
        }

        logger.info('Starting Zoom automation service...');

        // Run every 15 minutes to check for upcoming meetings (if enabled)
        // More frequent checks to catch schedules that might be missed
        if (automationSettings.enableMeetingCreation) {
            cron.schedule('*/15 * * * *', async () => {
                logger.info('Running scheduled meeting creation check...');
                await this.checkAndCreateUpcomingMeetings();
            });
            logger.info('Meeting creation automation enabled - runs every 15 minutes from 5:45AM to 11PM');
        } else {
            logger.info('Meeting creation automation disabled in settings');
        }

        // Run every 30 minutes to check for completed meetings and fetch recordings (if enabled)
        if (automationSettings.enableRecordingFetch) {
            cron.schedule('*/30 * * * *', async () => {
                logger.info('Running scheduled recording fetch check...');
                await this.checkAndFetchRecordings();
            });
            logger.info('Recording fetch automation enabled - runs every 30 minutes from 10AM to 1AM');
        } else {
            logger.info('Recording fetch automation disabled in settings');
        }

        // Run daily at 11 PM to clear Zoom meeting links
        cron.schedule('0 23 * * *', async () => {
            logger.info('Running daily Zoom meeting links cleanup...');
            await this.clearZoomMeetingLinks();
        });
        logger.info('Daily Zoom links cleanup enabled - runs every day at 11 PM');

        this.isRunning = true;
        logger.info('Zoom automation service started successfully');
    }

    /**
     * Stop the automation service
     */
    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('Zoom automation service is not running');
            return;
        }

        cron.getTasks().forEach(task => task.destroy());
        this.isRunning = false;
        logger.info('Zoom automation service stopped');
    }

    /**
     * Check for batches that need Zoom meetings created (30 minutes before start time)
     */
    private async checkAndCreateUpcomingMeetings(): Promise<void> {
        try {
            const now = new Date();
            const currentHour = now.getHours();
            
            // Check if we're within the allowed time window (5:45AM to 11PM)
            // Start at 5:45 AM to catch 6:15 AM classes (30 minutes before)
            if ((currentHour < 5 || (currentHour === 5 && now.getMinutes() < 45)) || currentHour >= 23) {
                logger.info('Meeting creation check skipped - outside allowed time window (5:45AM to 11PM)');
                return;
            }
            
            const thirtyMinutesFromNow = new Date(now.getTime() + 30 * 60 * 1000);
            
            // Get current day of week (0 = Sunday, 1 = Monday, etc.)
            const currentDayOfWeek = now.getDay();
            
            // Get current time in HH:MM format
            const currentTime = now.toTimeString().slice(0, 5);
            
            // Find batch schedules for today that start within the next 30 minutes
            // OR schedules that should have been created but don't have Zoom meetings yet
            // Use aggregation to properly join with Batch collection and filter
            const twoHoursAgoTime = new Date(now.getTime() - 2 * 60 * 60 * 1000).toTimeString().slice(0, 5);
            const thirtyMinutesFromNowTime = thirtyMinutesFromNow.toTimeString().slice(0, 5);
            
            // First, get all schedules that match our time criteria
            const allMatchingSchedules = await BatchSchedule.find({
                day_of_week: currentDayOfWeek,
                $or: [
                    // Schedules starting within next 30 minutes (normal case - always create to refresh links)
                    {
                        start_time: {
                            $gte: currentTime,
                            $lte: thirtyMinutesFromNowTime
                        }
                    },
                    // Schedules that started in the last 2 hours (catch-up case - only if no meeting exists)
                    {
                        start_time: {
                            $gte: twoHoursAgoTime,
                            $lte: currentTime
                        }
                    }
                ]
            }).populate({
                path: 'batch_id',
                populate: {
                    path: 'course_id',
                    select: 'types'
                }
            });

            // Filter schedules based on whether they need meetings
            const upcomingSchedules = [];
            logger.info(`Checking ${allMatchingSchedules.length} matching schedules for today (day ${currentDayOfWeek}, current time: ${currentTime})`);
            
            for (const schedule of allMatchingSchedules) {
                const batch = schedule.batch_id as any;
                const scheduleStartTime = schedule.start_time;
                
                // Parse schedule start time to compare
                const [scheduleHour, scheduleMin] = scheduleStartTime.split(':').map(Number);
                const scheduleStartMinutes = scheduleHour * 60 + scheduleMin;
                const [currentHour, currentMin] = currentTime.split(':').map(Number);
                const currentMinutes = currentHour * 60 + currentMin;
                const thirtyMinutesFromNowMinutes = currentMinutes + 30;
                
                logger.info(`Schedule for batch ${batch?._id || 'unknown'} starts at ${scheduleStartTime}, has zoom_meeting_id: ${!!batch?.zoom_meeting_id}`);
                
                // If schedule starts within next 30 minutes, always include it (to refresh links)
                if (scheduleStartMinutes >= currentMinutes && scheduleStartMinutes <= thirtyMinutesFromNowMinutes) {
                    logger.info(`Schedule ${scheduleStartTime} is within next 30 minutes - will create/refresh meeting`);
                    upcomingSchedules.push(schedule);
                }
                // If schedule started in the last 2 hours and doesn't have a meeting, include it
                else if (scheduleStartMinutes < currentMinutes && scheduleStartMinutes >= currentMinutes - 120) {
                    if (!batch.zoom_meeting_id) {
                        logger.info(`Schedule ${scheduleStartTime} started in last 2 hours and has no meeting - will create meeting`);
                        upcomingSchedules.push(schedule);
                    } else {
                        logger.info(`Schedule ${scheduleStartTime} started in last 2 hours but already has meeting - skipping`);
                    }
                } else {
                    logger.info(`Schedule ${scheduleStartTime} doesn't match criteria for meeting creation`);
                }
            }

            logger.info(`Found ${upcomingSchedules.length} upcoming batch schedules that need meetings`);

            if (upcomingSchedules.length === 0) {
                logger.info('No upcoming schedules found - automation will not create any meetings');
                return;
            }

            for (const schedule of upcomingSchedules) {
                const batch = schedule.batch_id as any;
                const courseType = batch?.course_id?.types;

                if (courseType === 'webinar') {
                    logger.info(`Batch ${batch._id} belongs to a webinar course, skipping Zoom meeting creation`);
                    continue;
                }
                
                logger.info(`Processing schedule for batch ${batch._id} (${batch.title})`);
                
                // Check if batch is within its active period
                const batchStartDate = new Date(batch.start_date);
                const batchEndDate = new Date(batch.end_date);
                
                logger.info(`Batch ${batch._id} period: ${batchStartDate.toISOString()} to ${batchEndDate.toISOString()}, Current: ${now.toISOString()}`);
                
                if (now < batchStartDate || now > batchEndDate) {
                    logger.info(`Batch ${batch._id} is not in active period, skipping...`);
                    continue;
                }

                // Check if batch has required fields
                if (!batch.course_id) {
                    logger.error(`Batch ${batch._id} has no course_id, skipping...`);
                    continue;
                }

                // Note: emailforTheMeeting will be selected dynamically based on time slot availability
                // No need to check for it here as we'll find an available email when creating the meeting

                // Check if meeting already exists and is still valid (not ended yet)
                if (batch.zoom_meeting_id) {
                    // Check if the meeting has already ended
                    const scheduleEndTime = schedule.end_time;
                    const [endHour, endMin] = scheduleEndTime.split(':').map(Number);
                    const currentMinutes = parseInt(currentTime.split(':')[0]) * 60 + parseInt(currentTime.split(':')[1]);
                    const endMinutes = endHour * 60 + endMin;
                    
                    // If meeting hasn't ended yet, skip creating a new one
                    if (currentMinutes < endMinutes) {
                        logger.info(`Batch ${batch._id} already has a Zoom meeting (${batch.zoom_meeting_id}) and meeting hasn't ended yet (ends at ${scheduleEndTime}), skipping creation to avoid duplicate meetings`);
                        continue;
                    } else {
                        logger.info(`Batch ${batch._id} has a Zoom meeting but it has ended (ended at ${scheduleEndTime}), will create new meeting for next occurrence...`);
                    }
                } else {
                    logger.info(`Creating new Zoom meeting for batch ${batch._id}...`);
                }

                await this.createMeetingForBatch(batch, schedule);
            }
        } catch (error) {
            logger.error(`Error in checkAndCreateUpcomingMeetings: ${error}`);
        }
    }

    /**
     * Check for completed meetings and fetch recordings (2 hours after end time)
     */
    private async checkAndFetchRecordings(): Promise<void> {
        try {
            const now = new Date();
            const currentHour = now.getHours();
            
            // Check if we're within the allowed time window (10AM to 1AM next day)
            // Note: 1AM is hour 1, so we check for hours 10-23 (10AM-11PM) or 0-1 (12AM-1AM)
            if (!((currentHour >= 10 && currentHour <= 23) || (currentHour >= 0 && currentHour <= 1))) {
                logger.info('Recording fetch check skipped - outside allowed time window (10AM to 1AM)');
                return;
            }
            
            // Look for batches that ended 1-4 hours ago (wider window for better coverage)
            const oneHourAgo = new Date(now.getTime() - 1 * 60 * 60 * 1000);
            const fourHoursAgo = new Date(now.getTime() - 4 * 60 * 60 * 1000);
            
            // Get current day of week
            const currentDayOfWeek = now.getDay();
            
            // Get time ranges in HH:MM format
            const fourHoursAgoTime = fourHoursAgo.toTimeString().slice(0, 5);
            const oneHourAgoTime = oneHourAgo.toTimeString().slice(0, 5);
            
            logger.info(`Looking for batches that ended between ${fourHoursAgoTime} and ${oneHourAgoTime} on day ${currentDayOfWeek}`);
            
            // Find batch schedules that ended 1-4 hours ago
            const completedSchedules = await BatchSchedule.find({
                day_of_week: currentDayOfWeek,
                end_time: {
                    $gte: fourHoursAgoTime,
                    $lte: oneHourAgoTime
                }
            }).populate('batch_id');

            logger.info(`Found ${completedSchedules.length} completed batch schedules in time window`);

            for (const schedule of completedSchedules) {
                const batch = schedule.batch_id as any;
                
                // Check if batch has a Zoom meeting ID
                if (!batch.zoom_meeting_id) {
                    logger.info(`Batch ${batch._id} has no Zoom meeting ID, skipping recording fetch`);
                    continue;
                }

                // DUPLICATE PREVENTION: Check if we already have a recording from today for this batch
                // This prevents fetching the same recording multiple times when the cron runs repeatedly
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                
                const hasRecordingFromToday = batch.recordings?.some((rec: any) => {
                    if (!rec.recorded_at) return false;
                    const recordedAt = new Date(rec.recorded_at);
                    recordedAt.setHours(0, 0, 0, 0);
                    return recordedAt.getTime() === today.getTime();
                });

                if (hasRecordingFromToday) {
                    logger.info(`Batch ${batch._id} already has a recording from today, skipping to prevent duplicates`);
                    continue;
                }

                // Check if batch is within its active period
                const batchStartDate = new Date(batch.start_date);
                const batchEndDate = new Date(batch.end_date);
                
                if (now < batchStartDate || now > batchEndDate) {
                    logger.info(`Batch ${batch._id} is not in active period, skipping recording fetch`);
                    continue;
                }

                logger.info(`Processing batch ${batch._id} for recording fetch (ended at ${schedule.end_time})`);
                await this.fetchRecordingForBatch(batch);
            }
        } catch (error) {
            logger.error(`Error in checkAndFetchRecordings: ${error}`);
        }
    }

    /**
     * Create a Zoom meeting for a specific batch
     */
    private async createMeetingForBatch(batch: any, schedule: any): Promise<void> {
        try {
            logger.info(`Creating Zoom meeting for batch ${batch._id} (${batch.title})`);

            // Check if schedule has emailforTheMeeting
            if (!schedule.emailforTheMeeting) {
                logger.error(`No email for meeting found for batch ${batch._id}, schedule ${schedule._id}`);
                return;
            }

            const courseId = batch.course_id?._id ?? batch.course_id;
            if (!courseId) {
                logger.error(`No course_id found for batch ${batch._id}`);
                return;
            }

            // Calculate meeting start and end times
            const today = new Date();
            const [startHour, startMin] = schedule.start_time.split(':').map(Number);
            const [endHour, endMin] = schedule.end_time.split(':').map(Number);
            
            const meetingStartTime = new Date(today);
            meetingStartTime.setHours(startHour, startMin, 0, 0);
            
            const meetingEndTime = new Date(today);
            meetingEndTime.setHours(endHour, endMin, 0, 0);
            
            const duration = (endHour * 60 + endMin) - (startHour * 60 + startMin);

            // Use the email from the schedule instead of dynamically selecting
            const emailForMeeting = schedule.emailforTheMeeting;
            logger.info(`Using schedule's assigned email ${emailForMeeting} for batch ${batch._id} at ${schedule.start_time}-${schedule.end_time}`);

            // Get access token
            const tokenResponse = await ZoomService.getAccessToken();
            if (!tokenResponse?.success || !tokenResponse.data?.access_token) {
                logger.error(`Failed to get Zoom access token for batch ${batch._id}`);
                return;
            }

            logger.info(`Got Zoom access token for batch ${batch._id}`);

            logger.info(`Meeting details for batch ${batch._id}: Start=${meetingStartTime.toISOString()}, Duration=${duration}min, Email=${emailForMeeting}`);

            // Create the meeting
            const meetingResponse = await ZoomService.createZoomMeeting(
                tokenResponse.data.access_token,
                meetingStartTime.toISOString(),
                duration,
                `${batch.title} - ${today.toDateString()}`,
                batch._id,
                courseId,
                emailForMeeting
            );

            if (meetingResponse?.success) {
                logger.info(`Successfully created Zoom meeting for batch ${batch._id} using email ${emailForMeeting}`);
            } else {
                logger.error(`Failed to create Zoom meeting for batch ${batch._id}: ${meetingResponse?.message || 'Unknown error'}`);
            }
        } catch (error) {
            logger.error(`Error creating meeting for batch ${batch._id}: ${error}`);
        }
    }

    /**
     * Fetch recording for a completed batch
     */
    private async fetchRecordingForBatch(batch: any): Promise<void> {
        try {
            logger.info(`Fetching recording for batch ${batch._id} (meeting ID: ${batch.zoom_meeting_id})`);

            // Validate batch has a Zoom meeting ID
            if (!batch.zoom_meeting_id) {
                logger.warn(`Batch ${batch._id} has no Zoom meeting ID, skipping recording fetch`);
                return;
            }

            // Get access token
            const tokenResponse = await ZoomService.getAccessToken();
            if (!tokenResponse?.success || !tokenResponse.data?.access_token) {
                logger.error('Failed to get Zoom access token for recording fetch');
                return;
            }

            logger.info(`Got Zoom access token, fetching recording for meeting ${batch.zoom_meeting_id}`);

            // Fetch the recording
            const recordingResponse = await ZoomService.getZoomMeetingRecordingLink(
                batch.zoom_meeting_id,
                tokenResponse.data.access_token,
                batch._id.toString()
            );

            if (recordingResponse?.success) {
                logger.info(`Successfully fetched and stored recording for batch ${batch._id}`);
            } else {
                const errorMessage = recordingResponse?.message || 'Unknown error';
                const errorCode = recordingResponse?.status || 'Unknown';
                
                // Log different error types with appropriate severity
                if (errorCode === 404) {
                    logger.warn(`No recording found for batch ${batch._id} (meeting ${batch.zoom_meeting_id}) - this is normal if the meeting hasn't been recorded yet`);
                } else if (errorCode === 401) {
                    logger.error(`Authentication failed for batch ${batch._id}: ${errorMessage}`);
                } else if (errorCode === 403) {
                    logger.error(`Permission denied for batch ${batch._id}: ${errorMessage}`);
                } else {
                    logger.error(`Failed to fetch recording for batch ${batch._id}: ${errorMessage} (Code: ${errorCode})`);
                }
            }
        } catch (error) {
            logger.error(`Error fetching recording for batch ${batch._id}: ${error}`);
        }
    }

    /**
     * Manual trigger for testing purposes
     */
    public async manualTriggerMeetingCreation(): Promise<void> {
        logger.info('Manual trigger: Checking for upcoming meetings...');
        await this.checkAndCreateUpcomingMeetings();
    }

    /**
     * Manual trigger for testing purposes
     */
    public async manualTriggerRecordingFetch(): Promise<void> {
        logger.info('Manual trigger: Checking for completed meetings...');
        await this.checkAndFetchRecordings();
    }

    /**
     * Clear Zoom meeting links from all batches (daily cleanup at 11 PM)
     */
    private async clearZoomMeetingLinks(): Promise<void> {
        try {
            logger.info('Starting daily cleanup of Zoom meeting links...');
            
            const result = await ZoomRepository.clearZoomMeetingLinksFromAllBatches();
            
            if (result?.success) {
                logger.info(`Daily cleanup completed: Cleared Zoom meeting links from ${result.data?.clearedCount || 0} batches`);
            } else {
                logger.error(`Daily cleanup failed: ${result?.message || 'Unknown error'}`);
            }
        } catch (error) {
            logger.error(`Error in daily Zoom links cleanup: ${error}`);
        }
    }

    /**
     * Manual trigger for clearing Zoom meeting links
     */
    public async manualTriggerClearZoomLinks(): Promise<void> {
        logger.info('Manual trigger: Clearing Zoom meeting links...');
        await this.clearZoomMeetingLinks();
    }

    /**
     * Get the current status of the automation service
     */
    public getStatus(): { 
        isRunning: boolean; 
        settings: AutomationSettings;
        cronJobs: { 
            meetingCreation: { schedule: string; timeWindow: string; enabled: boolean }; 
            recordingFetch: { schedule: string; timeWindow: string; enabled: boolean };
            dailyCleanup: { schedule: string; timeWindow: string; enabled: boolean };
        } 
    } {
        return {
            isRunning: this.isRunning,
            settings: automationSettings,
            cronJobs: {
                meetingCreation: { 
                    schedule: "*/15 * * * *", // Every 15 minutes
                    timeWindow: "5:45AM to 11PM",
                    enabled: automationSettings.enableMeetingCreation
                },
                recordingFetch: { 
                    schedule: "*/30 * * * *", // Every 30 minutes
                    timeWindow: "10AM to 1AM",
                    enabled: automationSettings.enableRecordingFetch
                },
                dailyCleanup: {
                    schedule: "0 23 * * *", // Every day at 11 PM
                    timeWindow: "11 PM daily",
                    enabled: true
                }
            }
        };
    }

    /**
     * TEMPORARY FUNCTION: Update emails for all batches and schedules
     * This function redistributes emails across the three available emails
     * based on time conflicts to ensure proper load balancing
     */
    public async updateEmailsForAllBatchesAndSchedules(): Promise<{ 
        success: boolean; 
        message: string; 
        stats: { 
            schedulesUpdated: number; 
            errors: number;
        } 
    }> {
        try {
            logger.info('Starting email update for all batches and schedules...');
            
            const availableEmails = [
                "support@pregnancy101.in",
                "rita@pregnancy101.in", 
                "info@pregnancy101.in"
            ];

            // Get all batch schedules
            const allSchedules = await BatchSchedule.find({}).populate('batch_id');
            logger.info(`Found ${allSchedules.length} schedules to process`);

            let schedulesUpdated = 0;
            let errors = 0;

            // Process each schedule
            for (const schedule of allSchedules) {
                try {
                    // Calculate meeting times for this schedule (using today as reference)
                    const today = new Date();
                    const [startHour, startMin] = schedule.start_time.split(':').map(Number);
                    const [endHour, endMin] = schedule.end_time.split(':').map(Number);
                    
                    const meetingStartTime = new Date(today);
                    meetingStartTime.setHours(startHour, startMin, 0, 0);
                    
                    const meetingEndTime = new Date(today);
                    meetingEndTime.setHours(endHour, endMin, 0, 0);

                    // Helper function to convert time to minutes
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

                    // Calculate buffer times (1 hour before and after)
                    const requestedStartMinutes = timeToMinutes(schedule.start_time);
                    const requestedEndMinutes = timeToMinutes(schedule.end_time);
                    
                    const bufferStartTime = minutesToTime(requestedStartMinutes - 60); // 1 hour before
                    const bufferEndTime = minutesToTime(requestedEndMinutes + 60); // 1 hour after

                    // Find conflicting schedules (same day and overlapping time including buffer)
                    const conflictingSchedules = await BatchSchedule.find({
                        day_of_week: schedule.day_of_week,
                        _id: { $ne: schedule._id }, // Exclude current schedule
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
                    });

                    // Get emails already assigned to conflicting schedules
                    const usedEmails = new Set(
                        conflictingSchedules
                            .map(s => s.emailforTheMeeting)
                            .filter(email => email && availableEmails.includes(email))
                    );

                    // Find first available email
                    const availableEmail = availableEmails.find(email => !usedEmails.has(email)) || availableEmails[0];

                    // Update schedule email
                    const oldScheduleEmail = schedule.emailforTheMeeting;
                    if (oldScheduleEmail !== availableEmail) {
                        schedule.emailforTheMeeting = availableEmail;
                        await schedule.save();
                        schedulesUpdated++;
                        logger.info(`Updated schedule ${schedule._id}: ${oldScheduleEmail || 'none'} -> ${availableEmail}`);
                    }

                    // Note: Batch no longer stores emailforTheMeeting as emails are now selected dynamically per schedule

                } catch (error) {
                    errors++;
                    logger.error(`Error updating schedule ${schedule._id}: ${error}`);
                }
            }

            const result = {
                success: true,
                message: `Email update completed: ${schedulesUpdated} schedules updated`,
                stats: {
                    schedulesUpdated,
                    errors
                }
            };

            logger.info(`Email update completed: ${JSON.stringify(result.stats)}`);
            return result;

        } catch (error) {
            logger.error(`Error in updateEmailsForAllBatchesAndSchedules: ${error}`);
            return {
                success: false,
                message: `Error updating emails: ${error}`,
                stats: {
                    schedulesUpdated: 0,
                    errors: 1
                }
            };
        }
    }
}

export default ZoomAutomationService.getInstance();
