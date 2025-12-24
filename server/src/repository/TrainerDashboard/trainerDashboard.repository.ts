import Batch from '@/models/Courses/batches.model';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import serviceResponse from '@/utils/serviceResponse';
import logger from '@/utils/logger';

class TrainerDashboardRepository {
    // Get trainer dashboard statistics
    getTrainerDashboardStats = async (trainerId: string) => {
        try {
            console.log('getTrainerDashboardStats repository called with trainerId:', trainerId);

            // Get trainer's batches
            const batches = await Batch.find({ trainer_id: trainerId })
                .populate('course_id', 'title')
                .populate('students', 'first_name last_name email');

            if (!batches || batches.length === 0) {
                return new serviceResponse(true, 200, "No batches found for trainer", {
                    totalBatches: 0,
                    totalStudents: 0,
                    totalCourses: 0,
                    totalRecordings: 0,
                    upcomingClasses: 0,
                    todaysClasses: 0,
                    activeBatches: 0,
                    completedBatches: 0
                });
            }

            const batchIds = batches.map(batch => batch._id);
            const courseIds = [...new Set(batches.map(batch => (batch.course_id as any)?._id).filter(Boolean))];

            // Get total students enrolled in trainer's batches
            const enrollments = await Enrollment.find({
                course_id: { $in: courseIds },
                status: { $in: ['active', 'completed'] }
            });

            // Get recordings count for trainer's batches (count individual recordings, not batches)
            const batchesWithRecordings = await Batch.find({
                trainer_id: trainerId,
                $or: [
                    { 'recordings.0': { $exists: true } },
                    { zoom_meeting_recording_url: { $exists: true, $nin: [null, ''] } }
                ]
            }).select('recordings zoom_meeting_recording_url');
            
            let recordingsCount = 0;
            for (const batch of batchesWithRecordings) {
                if (batch.recordings && batch.recordings.length > 0) {
                    recordingsCount += batch.recordings.length;
                } else if (batch.zoom_meeting_recording_url) {
                    recordingsCount += 1; // Legacy support
                }
            }

            // Calculate upcoming classes (batches that haven't ended yet)
            const today = new Date();
            const upcomingBatches = batches.filter(batch => new Date(batch.end_date) >= today);
            const todaysBatches = batches.filter(batch => {
                const startDate = new Date(batch.start_date);
                const endDate = new Date(batch.end_date);
                return startDate <= today && endDate >= today;
            });

            // Calculate active and completed batches
            const activeBatches = batches.filter(batch => {
                const startDate = new Date(batch.start_date);
                const endDate = new Date(batch.end_date);
                return startDate <= today && endDate >= today;
            }).length;

            const completedBatches = batches.filter(batch => new Date(batch.end_date) < today).length;

            const stats = {
                totalBatches: batches.length,
                totalStudents: enrollments.length,
                totalCourses: courseIds.length,
                totalRecordings: recordingsCount,
                upcomingClasses: upcomingBatches.length,
                todaysClasses: todaysBatches.length,
                activeBatches,
                completedBatches
            };

            console.log('Trainer dashboard stats calculated:', stats);

            return new serviceResponse(true, 200, "Trainer dashboard stats fetched successfully", stats);
        } catch (error) {
            logger.error("Error fetching trainer dashboard stats: " + error);
            return new serviceResponse(false, 500, "Failed to fetch trainer dashboard stats", null);
        }
    }

    // Get trainer's upcoming classes
    getTrainerUpcomingClasses = async (trainerId: string, limit: number = 5) => {
        try {
            console.log('getTrainerUpcomingClasses repository called with trainerId:', trainerId);

            const today = new Date();
            
            const upcomingBatches = await Batch.find({
                trainer_id: trainerId,
                end_date: { $gte: today }
            })
                .populate('course_id', 'title')
                .populate('schedule', 'day_of_week start_time end_time')
                .sort({ start_date: 1 })
                .limit(limit);

            const formattedClasses = upcomingBatches.map(batch => {
                const course = batch.course_id as any;
                return {
                    _id: batch._id,
                    batchName: batch.title,
                    courseName: course?.title || 'N/A',
                    startDate: batch.start_date,
                    endDate: batch.end_date,
                    schedule: this.formatBatchTiming(batch.schedule),
                    studentCount: batch.students?.length || 0,
                    zoomJoinUrl: batch.zoom_join_url,
                    zoomStartUrl: batch.zoom_start_url
                };
            });

            console.log('Found upcoming classes:', formattedClasses.length);

            return new serviceResponse(true, 200, "Upcoming classes fetched successfully", formattedClasses);
        } catch (error) {
            logger.error("Error fetching trainer upcoming classes: " + error);
            return new serviceResponse(false, 500, "Failed to fetch upcoming classes", null);
        }
    }

    // Get trainer's recent recordings
    getTrainerRecentRecordings = async (trainerId: string, limit: number = 5) => {
        try {
            console.log('getTrainerRecentRecordings repository called with trainerId:', trainerId);

            const batches = await Batch.find({
                trainer_id: trainerId,
                $or: [
                    { 'recordings.0': { $exists: true } },
                    { zoom_meeting_recording_url: { $exists: true, $nin: [null, ''] } }
                ]
            })
                .populate('course_id', 'title')
                .sort({ updatedAt: -1 });

            // Flatten recordings from all batches
            const allRecordings: any[] = [];
            
            for (const batch of batches) {
                const course = batch.course_id as any;
                if (batch.recordings && batch.recordings.length > 0) {
                    for (const recording of batch.recordings) {
                        allRecordings.push({
                            _id: `${batch._id}_${recording._id}`,
                            batchId: batch._id,
                            batchName: batch.title,
                            courseName: course?.title || 'N/A',
                            recordingUrl: recording.recording_url,
                            meetingPassword: recording.recording_password,
                            recordedAt: recording.recorded_at,
                            expiresAt: recording.expires_at,
                            isExpired: new Date() > new Date(recording.expires_at),
                            createdAt: recording.recorded_at,
                            updatedAt: recording.recorded_at
                        });
                    }
                } else if (batch.zoom_meeting_recording_url) {
                    allRecordings.push({
                        _id: batch._id,
                        batchId: batch._id,
                        batchName: batch.title,
                        courseName: course?.title || 'N/A',
                        recordingUrl: batch.zoom_meeting_recording_url,
                        meetingPassword: batch.zoom_meeting_recording_password,
                        recordedAt: batch.updatedAt,
                        expiresAt: null,
                        isExpired: false,
                        createdAt: batch.createdAt,
                        updatedAt: batch.updatedAt
                    });
                }
            }

            // Sort by recordedAt descending and limit
            allRecordings.sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());
            const formattedRecordings = allRecordings.slice(0, limit);

            console.log('Found recent recordings:', formattedRecordings.length);

            return new serviceResponse(true, 200, "Recent recordings fetched successfully", formattedRecordings);
        } catch (error) {
            logger.error("Error fetching trainer recent recordings: " + error);
            return new serviceResponse(false, 500, "Failed to fetch recent recordings", null);
        }
    }

    // Get trainer's student progress summary
    getTrainerStudentProgress = async (trainerId: string) => {
        try {
            console.log('getTrainerStudentProgress repository called with trainerId:', trainerId);

            const batches = await Batch.find({ trainer_id: trainerId })
                .populate('course_id', 'title')
                .populate('students', 'first_name last_name email');

            if (!batches || batches.length === 0) {
                return new serviceResponse(true, 200, "No batches found for trainer", {
                    totalStudents: 0,
                    activeStudents: 0,
                    completedStudents: 0,
                    averageProgress: 0
                });
            }

            const courseIds = [...new Set(batches.map(batch => (batch.course_id as any)?._id).filter(Boolean))];
            
            // Get enrollments for trainer's courses
            const enrollments = await Enrollment.find({
                course_id: { $in: courseIds }
            });

            const activeStudents = enrollments.filter(enrollment => enrollment.status === 'active').length;
            const completedStudents = enrollments.filter(enrollment => enrollment.status === 'completed').length;
            const totalStudents = enrollments.length;

            // Calculate average progress (simplified - you can enhance this based on your progress tracking logic)
            const averageProgress = totalStudents > 0 ? 
                Math.round((completedStudents / totalStudents) * 100) : 0;

            const progressData = {
                totalStudents,
                activeStudents,
                completedStudents,
                averageProgress
            };

            console.log('Student progress calculated:', progressData);

            return new serviceResponse(true, 200, "Student progress fetched successfully", progressData);
        } catch (error) {
            logger.error("Error fetching trainer student progress: " + error);
            return new serviceResponse(false, 500, "Failed to fetch student progress", null);
        }
    }

    // Helper method to format batch timing
    private formatBatchTiming = (schedule: any) => {
        if (!schedule || schedule.length === 0) {
            return 'Not scheduled';
        }

        const firstSchedule = Array.isArray(schedule) ? schedule[0] : schedule;
        
        if (!firstSchedule) {
            return 'Not scheduled';
        }

        const dayOfWeek = firstSchedule.day_of_week || 'N/A';
        const startTime = firstSchedule.start_time || 'N/A';
        const endTime = firstSchedule.end_time || 'N/A';

        // Convert day number to day name
        const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const dayName = typeof dayOfWeek === 'number' && dayOfWeek >= 0 && dayOfWeek <= 6 
            ? dayNames[dayOfWeek] 
            : dayOfWeek;

        // Convert 24-hour time to 12-hour format
        const formatTime = (time: string) => {
            if (!time || time === 'N/A') return 'N/A';
            
            const timeParts = time.split(':');
            if (timeParts.length < 2) return time;
            
            const hours = parseInt(timeParts[0]);
            const minutes = timeParts[1];
            
            if (isNaN(hours)) return time;
            
            const period = hours >= 12 ? 'PM' : 'AM';
            const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
            
            return `${displayHours}:${minutes} ${period}`;
        };

        const formattedStartTime = formatTime(startTime);
        const formattedEndTime = formatTime(endTime);

        return `${dayName} ${formattedStartTime} - ${formattedEndTime}`;
    }

    // Get trainer's complete schedule
    getTrainerSchedule = async (trainerId: string) => {
        try {
            console.log('getTrainerSchedule repository called with trainerId:', trainerId);

            // Get all batches for the trainer with their schedules
            const batches = await Batch.find({ trainer_id: trainerId })
                .populate('course_id', 'title')
                .populate('schedule', 'day_of_week start_time end_time emailforTheMeeting')
                .sort({ start_date: 1 });

            if (!batches || batches.length === 0) {
                return new serviceResponse(true, 200, "No batches found for trainer", []);
            }

            // Format the schedule data
            const scheduleData = batches.map(batch => {
                const course = batch.course_id as any;
                const schedule = Array.isArray(batch.schedule) ? batch.schedule : [batch.schedule];
                
                return {
                    batchId: batch._id,
                    batchName: batch.title,
                    courseName: course?.title || 'N/A',
                    startDate: batch.start_date,
                    endDate: batch.end_date,
                    schedules: schedule.filter(s => s).map(s => {
                        const sched = s as any;
                        return {
                            dayOfWeek: sched?.day_of_week,
                            dayName: this.getDayName(sched?.day_of_week),
                            startTime: sched?.start_time,
                            endTime: sched?.end_time,
                            emailforTheMeeting: sched?.emailforTheMeeting,
                            formattedTime: this.formatScheduleTime(sched?.start_time, sched?.end_time)
                        };
                    }),
                    zoomJoinUrl: batch.zoom_join_url,
                    zoomStartUrl: batch.zoom_start_url,
                    studentCount: batch.students?.length || 0
                };
            });

            console.log('Found schedule data for batches:', scheduleData.length);

            return new serviceResponse(true, 200, "Trainer schedule fetched successfully", scheduleData);
        } catch (error) {
            logger.error("Error fetching trainer schedule: " + error);
            return new serviceResponse(false, 500, "Failed to fetch trainer schedule", null);
        }
    }

    // Helper method to get day name from day number
    private getDayName = (dayOfWeek: number) => {
        const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        return dayNames[dayOfWeek] || 'Unknown';
    }

    // Helper method to format schedule time
    private formatScheduleTime = (startTime: string, endTime: string) => {
        const formatTime = (time: string) => {
            if (!time) return 'N/A';
            
            const timeParts = time.split(':');
            if (timeParts.length < 2) return time;
            
            const hours = parseInt(timeParts[0]);
            const minutes = timeParts[1];
            
            if (isNaN(hours)) return time;
            
            const period = hours >= 12 ? 'PM' : 'AM';
            const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
            
            return `${displayHours}:${minutes} ${period}`;
        };

        const formattedStartTime = formatTime(startTime);
        const formattedEndTime = formatTime(endTime);

        return `${formattedStartTime} - ${formattedEndTime}`;
    }
}

export default TrainerDashboardRepository;
