import Batch from '@/models/Courses/batches.model';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import serviceResponse from '@/utils/serviceResponse';
import logger from '@/utils/logger';

class RecordingRepository {
    // Get all recordings for admin (all recordings with recording URLs)
    getAllRecordings = async (page: number = 1, limit: number = 50) => {
        try {
            console.log('getAllRecordings repository called with:', { page, limit });
            const skip = (page - 1) * limit;

            const recordings = await Batch.find({
                zoom_meeting_recording_url: { $exists: true, $ne: null, $ne: '' }
            })
                .populate('course_id', 'title')
                .populate('trainer_id', 'first_name last_name')
                .populate('schedule', 'day_of_week start_time end_time')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit);

            const totalCount = await Batch.countDocuments({
                zoom_meeting_recording_url: { $exists: true, $ne: null, $ne: '' }
            });

            // Format the data for frontend
            const formattedRecordings = recordings.map(batch => ({
                _id: batch._id,
                courseName: batch.course_id?.title || 'N/A',
                batchName: batch.title,
                batchTiming: this.formatBatchTiming(batch.schedule),
                recordingLink: batch.zoom_meeting_recording_url,
                meetingPassword: batch.zoom_meeting_recording_password,
                trainerName: batch.trainer_id ? 
                    `${batch.trainer_id.first_name} ${batch.trainer_id.last_name}` : 'N/A',
                startDate: batch.start_date,
                endDate: batch.end_date,
                createdAt: batch.createdAt
            }));

            console.log('Found recordings:', formattedRecordings.length);
            console.log('Total count:', totalCount);

            return new serviceResponse(true, 200, "Recordings fetched successfully", {
                recordings: formattedRecordings,
                totalCount,
                currentPage: page,
                totalPages: Math.ceil(totalCount / limit)
            });
        } catch (error) {
            logger.error("Error fetching all recordings: " + error);
            return new serviceResponse(false, 500, "Failed to fetch recordings", null);
        }
    }

    // Get recordings for student (only recordings of batches they are enrolled in)
    getStudentRecordings = async (studentId: string, page: number = 1, limit: number = 50) => {
        try {
            console.log('getStudentRecordings repository called with:', { studentId, page, limit });
            const skip = (page - 1) * limit;

            // First, get all enrollments for this student
            const enrollments = await Enrollment.find({ 
                student_id: studentId,
                status: { $in: ['active', 'completed'] }
            }).populate('course_id', '_id');

            if (enrollments.length === 0) {
                return new serviceResponse(true, 200, "No enrollments found", {
                    recordings: [],
                    totalCount: 0,
                    currentPage: page,
                    totalPages: 0
                });
            }

            const courseIds = enrollments.map(enrollment => enrollment.course_id._id);

            // Get recordings for batches of enrolled courses
            const recordings = await Batch.find({
                course_id: { $in: courseIds },
                zoom_meeting_recording_url: { $exists: true, $ne: null, $ne: '' }
            })
                .populate('course_id', 'title')
                .populate('trainer_id', 'first_name last_name')
                .populate('schedule', 'day_of_week start_time end_time')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit);

            const totalCount = await Batch.countDocuments({
                course_id: { $in: courseIds },
                zoom_meeting_recording_url: { $exists: true, $ne: null, $ne: '' }
            });

            // Format the data for frontend
            const formattedRecordings = recordings.map(batch => ({
                _id: batch._id,
                courseName: batch.course_id?.title || 'N/A',
                batchName: batch.title,
                batchTiming: this.formatBatchTiming(batch.schedule),
                recordingLink: batch.zoom_meeting_recording_url,
                meetingPassword: batch.zoom_meeting_recording_password,
                trainerName: batch.trainer_id ? 
                    `${batch.trainer_id.first_name} ${batch.trainer_id.last_name}` : 'N/A',
                startDate: batch.start_date,
                endDate: batch.end_date,
                createdAt: batch.createdAt
            }));

            console.log('Found student recordings:', formattedRecordings.length);
            console.log('Total count:', totalCount);

            return new serviceResponse(true, 200, "Student recordings fetched successfully", {
                recordings: formattedRecordings,
                totalCount,
                currentPage: page,
                totalPages: Math.ceil(totalCount / limit)
            });
        } catch (error) {
            logger.error("Error fetching student recordings: " + error);
            return new serviceResponse(false, 500, "Failed to fetch student recordings", null);
        }
    }

    // Get recordings for trainer (only recordings of batches they are teaching)
    getTrainerRecordings = async (trainerId: string, page: number = 1, limit: number = 50) => {
        try {
            console.log('getTrainerRecordings repository called with:', { trainerId, page, limit });
            const skip = (page - 1) * limit;

            const recordings = await Batch.find({
                trainer_id: trainerId,
                zoom_meeting_recording_url: { $exists: true, $ne: null, $ne: '' }
            })
                .populate('course_id', 'title')
                .populate('trainer_id', 'first_name last_name')
                .populate('schedule', 'day_of_week start_time end_time')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit);

            const totalCount = await Batch.countDocuments({
                trainer_id: trainerId,
                zoom_meeting_recording_url: { $exists: true, $ne: null, $ne: '' }
            });

            // Format the data for frontend
            const formattedRecordings = recordings.map(batch => ({
                _id: batch._id,
                courseName: batch.course_id?.title || 'N/A',
                batchName: batch.title,
                batchTiming: this.formatBatchTiming(batch.schedule),
                recordingLink: batch.zoom_meeting_recording_url,
                meetingPassword: batch.zoom_meeting_recording_password,
                trainerName: batch.trainer_id ? 
                    `${batch.trainer_id.first_name} ${batch.trainer_id.last_name}` : 'N/A',
                startDate: batch.start_date,
                endDate: batch.end_date,
                createdAt: batch.createdAt
            }));

            console.log('Found trainer recordings:', formattedRecordings.length);
            console.log('Total count:', totalCount);

            return new serviceResponse(true, 200, "Trainer recordings fetched successfully", {
                recordings: formattedRecordings,
                totalCount,
                currentPage: page,
                totalPages: Math.ceil(totalCount / limit)
            });
        } catch (error) {
            logger.error("Error fetching trainer recordings: " + error);
            return new serviceResponse(false, 500, "Failed to fetch trainer recordings", null);
        }
    }

    // Helper method to format batch timing
    private formatBatchTiming = (schedule: any) => {
        if (!schedule || schedule.length === 0) {
            return 'Not scheduled';
        }

        // If schedule is an array, take the first one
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
            
            // Handle both "HH:MM" and "HH:MM:SS" formats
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
}

export default RecordingRepository;
