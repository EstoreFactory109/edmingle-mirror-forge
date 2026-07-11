import 'dotenv/config';
import cron from 'node-cron';
import ExtraClass from '@/models/Courses/extraClass.model';
import ZoomService from '@/services/zoom/zoom.service';
import ExtraClassRepository from '@/repository/extraClass/extraClass.repository';
import logger from '@/utils/logger';
import automationSettings from '@/config/automation.settings';
import SendReminderService from '@/services/Whatsapp/sendReminder.service';
import Profile from '@/models/Profile/profile.model';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';

export class ExtraClassZoomAutomationService {
    private static instance: ExtraClassZoomAutomationService;
    private isRunning = false;

    private constructor() {}

    public static getInstance(): ExtraClassZoomAutomationService {
        if (!ExtraClassZoomAutomationService.instance) {
            ExtraClassZoomAutomationService.instance = new ExtraClassZoomAutomationService();
        }
        return ExtraClassZoomAutomationService.instance;
    }

    /**
     * Start the automation service with cron jobs
     */
    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Extra Class Zoom automation service is already running');
            return;
        }

        logger.info('Starting Extra Class Zoom automation service...');

        // Run every 15 minutes to check for upcoming extra class meetings (if enabled)
        if (automationSettings.enableMeetingCreation) {
            cron.schedule('*/15 * * * *', async () => {
                logger.info('Running scheduled extra class meeting creation check...');
                await this.checkAndCreateUpcomingMeetings();
            });
            logger.info('Extra Class meeting creation automation enabled - runs every 15 minutes from 5:45AM to 11PM');
        } else {
            logger.info('Extra Class meeting creation automation disabled in settings');
        }

        // Run every 30 minutes to check for completed extra class meetings and fetch recordings (if enabled)
        if (automationSettings.enableRecordingFetch) {
            cron.schedule('*/30 * * * *', async () => {
                logger.info('Running scheduled extra class recording fetch check...');
                await this.checkAndFetchRecordings();
            });
            logger.info('Extra Class recording fetch automation enabled - runs every 30 minutes from 10AM to 1AM');
        } else {
            logger.info('Extra Class recording fetch automation disabled in settings');
        }

        // Run daily at 11 PM to clear Zoom meeting links from extra classes
        cron.schedule('0 23 * * *', async () => {
            logger.info('Running daily Extra Class Zoom meeting links cleanup...');
            await this.clearZoomMeetingLinks();
        });
        logger.info('Daily Extra Class Zoom links cleanup enabled - runs every day at 11 PM');

        // Run daily at midnight to delete extra classes older than 3 days
        // (recording links are kept available for 3 days after the class date)
        cron.schedule('0 0 * * *', async () => {
            logger.info('Running daily expired Extra Class cleanup...');
            await this.deleteExpiredExtraClasses();
        }, { timezone: 'Asia/Kolkata' });
        logger.info('Extra Class expiration cleanup enabled - runs daily at midnight IST, deletes classes older than 3 days');

        this.isRunning = true;
        logger.info('Extra Class Zoom automation service started successfully');
    }

    /**
     * Stop the automation service
     */
    public stopAutomation(): void {
        if (!this.isRunning) {
            logger.warn('Extra Class Zoom automation service is not running');
            return;
        }

        // Note: This doesn't actually stop the cron jobs as they're shared with main automation
        // This is just a flag to indicate the service state
        this.isRunning = false;
        logger.info('Extra Class Zoom automation service stopped');
    }

    /**
     * Check for extra classes that need Zoom meetings created (30 minutes before start time)
     */
    private async checkAndCreateUpcomingMeetings(): Promise<void> {
        try {
            const now = new Date();
            const currentHour = now.getHours();
            
            // Check if we're within the allowed time window (5:45AM to 11PM)
            if ((currentHour < 5 || (currentHour === 5 && now.getMinutes() < 45)) || currentHour >= 23) {
                logger.info('Extra Class meeting creation check skipped - outside allowed time window (5:45AM to 11PM)');
                return;
            }
            
            const thirtyMinutesFromNow = new Date(now.getTime() + 30 * 60 * 1000);
            const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
            
            // Get current time in HH:MM format
            const currentTime = now.toTimeString().slice(0, 5);
            const thirtyMinutesFromNowTime = thirtyMinutesFromNow.toTimeString().slice(0, 5);
            const twoHoursAgoTime = twoHoursAgo.toTimeString().slice(0, 5);
            
            // Get today's date boundaries
            const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
            
            logger.info(`Checking for extra classes scheduled for today (${startOfDay.toISOString().split('T')[0]}) around current time (${currentTime})`);
            
            // Find extra classes scheduled for today that start within the next 30 minutes
            // OR classes that should have been created but don't have Zoom meetings yet
            const allMatchingExtraClasses = await ExtraClass.find({
                date: { $gte: startOfDay, $lte: endOfDay },
                $or: [
                    // Classes starting within next 30 minutes (normal case)
                    {
                        start_time: {
                            $gte: currentTime,
                            $lte: thirtyMinutesFromNowTime
                        }
                    },
                    // Classes that started in the last 2 hours (catch-up case - only if no meeting exists)
                    {
                        start_time: {
                            $gte: twoHoursAgoTime,
                            $lte: currentTime
                        }
                    }
                ]
            }).populate('trainer_id', 'first_name last_name email phone')
              .populate('student_id', 'first_name last_name email phone');

            logger.info(`Found ${allMatchingExtraClasses.length} extra classes matching time criteria for today`);

            // Filter extra classes based on whether they need meetings
            const upcomingClasses = [];
            
            for (const extraClass of allMatchingExtraClasses) {
                const classStartTime = extraClass.start_time!; // dated docs always have times
                const classEndTime = extraClass.end_time!;

                // Parse class start/end times to compare
                const [classHour, classMin] = classStartTime.split(':').map(Number);
                const classStartMinutes = classHour * 60 + classMin;
                const [endHour, endMin] = classEndTime.split(':').map(Number);
                const classEndMinutes = endHour * 60 + endMin;
                const [currentHour, currentMin] = currentTime.split(':').map(Number);
                const currentMinutes = currentHour * 60 + currentMin;
                const thirtyMinutesFromNowMinutes = currentMinutes + 30;

                logger.info(`Extra class ${extraClass._id} starts at ${classStartTime}, has zoom_meeting_id: ${!!extraClass.zoom_meeting_id}`);

                // Never create/refresh a meeting for a class that has already ended — a link
                // is useless post-class and this previously produced junk Zoom meetings when
                // the catch-up window caught a class an hour+ after it finished.
                if (currentMinutes >= classEndMinutes) {
                    logger.info(`Extra class ${extraClass._id} (${classStartTime}-${classEndTime}) has already ended - skipping meeting creation`);
                    continue;
                }

                // If class starts within next 30 minutes, always include it (to refresh links)
                if (classStartMinutes >= currentMinutes && classStartMinutes <= thirtyMinutesFromNowMinutes) {
                    logger.info(`Extra class ${extraClass._id} (${classStartTime}) is within next 30 minutes - will create/refresh meeting`);
                    upcomingClasses.push(extraClass);
                }
                // If class started in the last 2 hours (and hasn't ended) and doesn't have a meeting, include it
                else if (classStartMinutes < currentMinutes && classStartMinutes >= currentMinutes - 120) {
                    if (!extraClass.zoom_meeting_id) {
                        logger.info(`Extra class ${extraClass._id} (${classStartTime}) started in last 2 hours, is ongoing, and has no meeting - will create meeting`);
                        upcomingClasses.push(extraClass);
                    } else {
                        logger.info(`Extra class ${extraClass._id} (${classStartTime}) started in last 2 hours but already has meeting - skipping`);
                    }
                }
            }

            logger.info(`Found ${upcomingClasses.length} extra classes that need meetings`);

            if (upcomingClasses.length === 0) {
                logger.info('No upcoming extra classes found - automation will not create any meetings');
                return;
            }

            for (const extraClass of upcomingClasses) {
                // Check if meeting already exists and hasn't ended yet
                if (extraClass.zoom_meeting_id) {
                    const classEndTime = extraClass.end_time!; // dated docs always have times
                    const [endHour, endMin] = classEndTime.split(':').map(Number);
                    const currentMinutes = parseInt(currentTime.split(':')[0]) * 60 + parseInt(currentTime.split(':')[1]);
                    const endMinutes = endHour * 60 + endMin;
                    
                    if (currentMinutes < endMinutes) {
                        logger.info(`Extra class ${extraClass._id} already has a Zoom meeting (${extraClass.zoom_meeting_id}) and meeting hasn't ended yet (ends at ${classEndTime}), skipping creation`);
                        continue;
                    } else {
                        logger.info(`Extra class ${extraClass._id} has a Zoom meeting but it has ended (ended at ${classEndTime}), creating new meeting...`);
                    }
                } else {
                    logger.info(`Creating new Zoom meeting for extra class ${extraClass._id}...`);
                }

                await this.createMeetingForExtraClass(extraClass);
            }
        } catch (error) {
            logger.error(`Error in checkAndCreateUpcomingMeetings for extra classes: ${error}`);
        }
    }

    /**
     * Check for completed extra class meetings and fetch recordings (2 hours after end time)
     */
    private async checkAndFetchRecordings(): Promise<void> {
        try {
            const now = new Date();
            const currentHour = now.getHours();

            // Check if we're within the allowed time window (10AM to 4AM next day).
            // Extends past midnight so late-evening classes whose 1-4h recording window
            // falls after midnight are still covered.
            if (!((currentHour >= 10 && currentHour <= 23) || (currentHour >= 0 && currentHour <= 4))) {
                logger.info('Extra Class recording fetch check skipped - outside allowed time window (10AM to 4AM)');
                return;
            }

            // Look for extra classes that ended 1-4 hours ago (absolute datetimes, so the
            // comparison is correct even when the window crosses midnight).
            const oneHourAgo = new Date(now.getTime() - 1 * 60 * 60 * 1000);
            const fourHoursAgo = new Date(now.getTime() - 4 * 60 * 60 * 1000);

            // Search classes scheduled yesterday or today, so a class that ended late
            // last night is still found after midnight (its calendar date is yesterday).
            const searchStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            searchStart.setDate(searchStart.getDate() - 1);
            const searchEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

            logger.info(`Looking for extra classes that ended between ${fourHoursAgo.toISOString()} and ${oneHourAgo.toISOString()}`);

            const candidateClasses = await ExtraClass.find({
                date: { $gte: searchStart, $lte: searchEnd }
            });

            // Keep only classes whose actual end datetime (class date + end_time) falls
            // within the 1-4 hour window. This replaces the previous "HH:MM" string
            // comparison, which broke once the window crossed midnight.
            const completedClasses = candidateClasses.filter((extraClass: any) => {
                if (!extraClass.end_time) return false;
                const [endHour, endMin] = extraClass.end_time.split(':').map(Number);
                if (Number.isNaN(endHour) || Number.isNaN(endMin)) return false;
                const endDateTime = new Date(extraClass.date);
                endDateTime.setHours(endHour, endMin, 0, 0);
                return endDateTime >= fourHoursAgo && endDateTime <= oneHourAgo;
            });

            logger.info(`Found ${completedClasses.length} completed extra classes in time window (ended 1-4 hours ago)`);

            for (const extraClass of completedClasses) {
                // Check if extra class has a Zoom meeting ID
                if (!extraClass.zoom_meeting_id) {
                    logger.info(`Extra class ${extraClass._id} has no Zoom meeting ID, skipping recording fetch`);
                    continue;
                }

                // DUPLICATE PREVENTION: Check if we already have a recording from today for this extra class
                // This prevents fetching the same recording multiple times when the cron runs repeatedly
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                
                const hasRecordingFromToday = extraClass.recordings?.some((rec: any) => {
                    if (!rec.recorded_at) return false;
                    const recordedAt = new Date(rec.recorded_at);
                    recordedAt.setHours(0, 0, 0, 0);
                    return recordedAt.getTime() === today.getTime();
                });

                if (hasRecordingFromToday) {
                    logger.info(`Extra class ${extraClass._id} already has a recording from today, skipping to prevent duplicates`);
                    continue;
                }

                logger.info(`Processing extra class ${extraClass._id} for recording fetch (ended at ${extraClass.end_time})`);
                await this.fetchRecordingForExtraClass(extraClass);
            }
        } catch (error) {
            logger.error(`Error in checkAndFetchRecordings for extra classes: ${error}`);
        }
    }

    /**
     * Create a Zoom meeting for a specific extra class.
     * Returns the created meeting's links on success, or null on failure — callers that
     * need the links (on-demand creation) use the return value; the cron ignores it.
     */
    private async createMeetingForExtraClass(extraClass: any): Promise<{ join_url: string; start_url: string; meeting_id: string; password: string } | null> {
        try {
            logger.info(`Creating Zoom meeting for extra class ${extraClass._id}`);

            // Check if extra class has emailForTheMeeting
            if (!extraClass.emailForTheMeeting) {
                logger.error(`No email for meeting found for extra class ${extraClass._id}`);
                return null;
            }

            // Calculate meeting start time
            const classDate = new Date(extraClass.date);
            const [startHour, startMin] = extraClass.start_time.split(':').map(Number);
            const [endHour, endMin] = extraClass.end_time.split(':').map(Number);
            
            const meetingStartTime = new Date(classDate);
            meetingStartTime.setHours(startHour, startMin, 0, 0);
            
            const duration = (endHour * 60 + endMin) - (startHour * 60 + startMin);

            // Get trainer name for meeting title
            const trainer = extraClass.trainer_id as any;
            const trainerName = trainer ? `${trainer.first_name || ''} ${trainer.last_name || ''}`.trim() : 'Trainer';
            const meetingTitle = `Extra Class - ${trainerName} - ${classDate.toDateString()}`;

            const emailForMeeting = extraClass.emailForTheMeeting;
            logger.info(`Using email ${emailForMeeting} for extra class ${extraClass._id} at ${extraClass.start_time}-${extraClass.end_time}`);

            // Get access token
            const tokenResponse = await ZoomService.getAccessToken();
            if (!tokenResponse?.success || !tokenResponse.data?.access_token) {
                logger.error(`Failed to get Zoom access token for extra class ${extraClass._id}`);
                return null;
            }

            logger.info(`Got Zoom access token for extra class ${extraClass._id}`);
            logger.info(`Meeting details for extra class ${extraClass._id}: Start=${meetingStartTime.toISOString()}, Duration=${duration}min, Email=${emailForMeeting}`);

            // Create the meeting (using a dummy batch_id and course_id since extra class doesn't have these)
            // We use the extra class's own _id as reference
            const meetingResponse = await ZoomService.createZoomMeetingForExtraClass(
                tokenResponse.data.access_token,
                meetingStartTime.toISOString(),
                duration,
                meetingTitle,
                extraClass._id,
                emailForMeeting
            );

            if (meetingResponse?.success && meetingResponse.data) {
                logger.info(`Successfully created Zoom meeting for extra class ${extraClass._id} using email ${emailForMeeting}`);

                // Send WhatsApp reminders to all students in the extra class
                await this.sendRemindersToStudents(extraClass, meetingResponse.data.join_url);
                return meetingResponse.data;
            } else {
                logger.error(`Failed to create Zoom meeting for extra class ${extraClass._id}: ${meetingResponse?.message || 'Unknown error'}`);
                return null;
            }
        } catch (error) {
            logger.error(`Error creating meeting for extra class ${extraClass._id}: ${error}`);
            return null;
        }
    }

    /**
     * On-demand meeting creation for a single dated occurrence (or temporary class).
     *
     * This is the reliability backstop for the just-in-time cron: whenever the admin
     * opens the Start link or a student opens Join, the UI calls this to guarantee a
     * LIVE meeting exists right then — so a missed/failed cron tick (e.g. a transient
     * Zoom error in the narrow pre-class window) never leaves a class with no link.
     * It also produces a FRESH host start_url, whose ZAK token expires ~2h after
     * creation, exactly when the admin needs it.
     *
     * Rules: the class must exist, be dated, and not have ended. If a live (not-ended)
     * meeting already exists it is returned as-is; otherwise a new one is created.
     */
    public async ensureMeetingForExtraClass(extraClassId: string): Promise<{ success: boolean; status: number; message: string; data?: { join_url: string; start_url: string; meeting_id?: string; password?: string } }> {
        try {
            const extraClass: any = await ExtraClass.findById(extraClassId)
                .populate('trainer_id', 'first_name last_name email phone')
                .populate('student_id', 'first_name last_name email phone');

            if (!extraClass) {
                return { success: false, status: 404, message: 'Extra class not found' };
            }
            if (!extraClass.date || !extraClass.start_time || !extraClass.end_time) {
                return { success: false, status: 400, message: 'This is a recurring template, not a scheduled session' };
            }

            const now = new Date();
            const classEnd = new Date(extraClass.date);
            const [endHour, endMin] = extraClass.end_time.split(':').map(Number);
            classEnd.setHours(endHour, endMin, 0, 0);
            if (now.getTime() > classEnd.getTime()) {
                return { success: false, status: 409, message: 'This class has already ended' };
            }

            // A live meeting already exists → hand back its links (don't churn Zoom meetings).
            if (extraClass.zoom_meeting_id && extraClass.zoom_join_url && extraClass.zoom_start_url) {
                return {
                    success: true,
                    status: 200,
                    message: 'Meeting already available',
                    data: {
                        join_url: extraClass.zoom_join_url,
                        start_url: extraClass.zoom_start_url,
                        meeting_id: extraClass.zoom_meeting_id,
                        password: extraClass.zoom_meeting_password,
                    },
                };
            }

            const created = await this.createMeetingForExtraClass(extraClass);
            if (!created) {
                return { success: false, status: 502, message: 'Could not create the Zoom meeting right now. Please try again in a moment.' };
            }
            return {
                success: true,
                status: 201,
                message: 'Meeting created',
                data: {
                    join_url: created.join_url,
                    start_url: created.start_url,
                    meeting_id: created.meeting_id,
                    password: created.password,
                },
            };
        } catch (error: any) {
            logger.error(`ensureMeetingForExtraClass failed for ${extraClassId}: ${error?.message || error}`);
            return { success: false, status: 500, message: 'Internal error creating meeting' };
        }
    }

    /**
     * Send WhatsApp reminders to students in the extra class
     */
    private async sendRemindersToStudents(extraClass: any, joinUrl: string): Promise<void> {
        try {
            if (!(await isAutomationEnabled('extra_class_reminders'))) {
                logger.info('Extra class reminders automation is disabled — skipping WhatsApp reminders (Zoom meeting creation is unaffected).');
                return;
            }
            if (!extraClass.student_id || extraClass.student_id.length === 0) {
                logger.info(`No students found for extra class ${extraClass._id}`);
                return;
            }

            const studentPhones: string[] = [];
            
            for (const student of extraClass.student_id) {
                if (typeof student === 'object' && 'phone' in student) {
                    if (student.phone) {
                        studentPhones.push(student.phone);
                    }
                }
            }
            
            if (studentPhones.length > 0) {
                logger.info(`Sending WhatsApp reminders to ${studentPhones.length} students for extra class`);
                
                SendReminderService.sendBulkReminders(studentPhones, joinUrl)
                    .then(result => {
                        if (result.success) {
                            logger.info(`WhatsApp reminders sent successfully for extra class: ${result.message}`);
                        } else {
                            logger.error(`Some WhatsApp reminders failed for extra class: ${result.message}`);
                        }
                    })
                    .catch(error => {
                        logger.error(`Error sending WhatsApp reminders for extra class: ${error}`);
                    });
            } else {
                logger.info(`No student phone numbers found for extra class ${extraClass._id}`);
            }
        } catch (error) {
            logger.error(`Error sending reminders for extra class ${extraClass._id}: ${error}`);
        }
    }

    /**
     * Fetch recording for a completed extra class
     */
    private async fetchRecordingForExtraClass(extraClass: any): Promise<void> {
        try {
            logger.info(`Fetching recording for extra class ${extraClass._id} (meeting ID: ${extraClass.zoom_meeting_id})`);

            if (!extraClass.zoom_meeting_id) {
                logger.warn(`Extra class ${extraClass._id} has no Zoom meeting ID, skipping recording fetch`);
                return;
            }

            // Get access token
            const tokenResponse = await ZoomService.getAccessToken();
            if (!tokenResponse?.success || !tokenResponse.data?.access_token) {
                logger.error('Failed to get Zoom access token for recording fetch');
                return;
            }

            logger.info(`Got Zoom access token, fetching recording for meeting ${extraClass.zoom_meeting_id}`);

            // Fetch the recording using the extra class repository
            const recordingResponse = await ZoomService.getZoomMeetingRecordingLinkForExtraClass(
                extraClass.zoom_meeting_id,
                tokenResponse.data.access_token,
                extraClass._id.toString()
            );

            if (recordingResponse?.success) {
                logger.info(`Successfully fetched and stored recording for extra class ${extraClass._id}`);
            } else {
                const errorMessage = recordingResponse?.message || 'Unknown error';
                const errorCode = recordingResponse?.status || 'Unknown';
                
                if (errorCode === 404) {
                    logger.warn(`No recording found for extra class ${extraClass._id} (meeting ${extraClass.zoom_meeting_id}) - this is normal if the meeting hasn't been recorded yet`);
                } else {
                    logger.error(`Failed to fetch recording for extra class ${extraClass._id}: ${errorMessage} (Code: ${errorCode})`);
                }
            }
        } catch (error) {
            logger.error(`Error fetching recording for extra class ${extraClass._id}: ${error}`);
        }
    }

    /**
     * Clear Zoom meeting links from all extra classes (daily cleanup at 11 PM)
     */
    private async clearZoomMeetingLinks(): Promise<void> {
        try {
            logger.info('Starting daily cleanup of Zoom meeting links from extra classes...');
            
            const result = await ExtraClassRepository.clearZoomMeetingLinksFromAllExtraClasses();
            
            if (result?.success) {
                logger.info(`Daily cleanup completed: Cleared Zoom meeting links from ${result.data?.clearedCount || 0} extra classes`);
            } else {
                logger.error(`Daily cleanup failed: ${result?.message || 'Unknown error'}`);
            }
        } catch (error) {
            logger.error(`Error in daily Extra Class Zoom links cleanup: ${error}`);
        }
    }

    /**
     * Manual trigger for testing purposes
     */
    public async manualTriggerMeetingCreation(): Promise<void> {
        logger.info('Manual trigger: Checking for upcoming extra class meetings...');
        await this.checkAndCreateUpcomingMeetings();
    }

    /**
     * Manual trigger for testing purposes
     */
    public async manualTriggerRecordingFetch(): Promise<void> {
        logger.info('Manual trigger: Checking for completed extra class meetings...');
        await this.checkAndFetchRecordings();
    }

    /**
     * Manual trigger for clearing Zoom meeting links
     */
    public async manualTriggerClearZoomLinks(): Promise<void> {
        logger.info('Manual trigger: Clearing Zoom meeting links from extra classes...');
        await this.clearZoomMeetingLinks();
    }

    /**
     * Delete extra classes older than 3 days.
     * Classes (and their recording links) are retained for 3 days after the class date.
     */
    private async deleteExpiredExtraClasses(): Promise<void> {
        try {
            const cutoff = new Date();
            cutoff.setHours(0, 0, 0, 0);
            cutoff.setDate(cutoff.getDate() - 3);

            const result = await ExtraClass.deleteMany({ date: { $lt: cutoff } });

            if (result.deletedCount > 0) {
                logger.info(`Expired Extra Class cleanup: deleted ${result.deletedCount} extra class(es) older than 3 days`);
            } else {
                logger.info('Expired Extra Class cleanup: no extra classes older than 3 days found');
            }
        } catch (error: any) {
            logger.error(`Error deleting expired extra classes: ${error.message}`);
        }
    }

    /**
     * Get the current status of the automation service
     */
    public getStatus(): { 
        isRunning: boolean; 
        cronJobs: { 
            meetingCreation: { schedule: string; timeWindow: string; enabled: boolean }; 
            recordingFetch: { schedule: string; timeWindow: string; enabled: boolean };
            dailyCleanup: { schedule: string; timeWindow: string; enabled: boolean };
        } 
    } {
        return {
            isRunning: this.isRunning,
            cronJobs: {
                meetingCreation: { 
                    schedule: "*/15 * * * *",
                    timeWindow: "5:45AM to 11PM",
                    enabled: automationSettings.enableMeetingCreation
                },
                recordingFetch: { 
                    schedule: "*/30 * * * *",
                    timeWindow: "10AM to 1AM",
                    enabled: automationSettings.enableRecordingFetch
                },
                dailyCleanup: {
                    schedule: "0 23 * * *",
                    timeWindow: "11 PM daily",
                    enabled: true
                }
            }
        };
    }
}

export default ExtraClassZoomAutomationService.getInstance();

