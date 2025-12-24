import Batch from '@/models/Courses/batches.model';
import serviceResponse from '@/utils/serviceResponse';
import logger from '@/utils/logger';

class RecordingRepository {
    // Get all recordings for admin (all recordings - admins see all including expired)
    getAllRecordings = async (page: number = 1, limit: number = 50) => {
        try {
            console.log('getAllRecordings repository called with:', { page, limit });

            // Find batches that have recordings in the new array OR legacy field
            const batches = await Batch.find({
                $or: [
                    { 'recordings.0': { $exists: true } }, // Has at least one recording in array
                    { zoom_meeting_recording_url: { $exists: true, $nin: [null, ''] } } // Legacy support
                ]
            })
                .populate('course_id', 'title')
                .populate('trainer_id', 'first_name last_name')
                .populate('schedule', 'day_of_week start_time end_time')
                .sort({ updatedAt: -1 });

            // Flatten all recordings from all batches (admin sees all)
            const allRecordings: any[] = [];
            
            for (const batch of batches) {
                const course = batch.course_id as any;
                const trainer = batch.trainer_id as any;
                // Process recordings from the new array
                if (batch.recordings && batch.recordings.length > 0) {
                    for (const recording of batch.recordings) {
                        allRecordings.push({
                            _id: `${batch._id}_${recording._id}`,
                            batchId: batch._id,
                            recordingId: recording._id,
                            courseName: course?.title || 'N/A',
                            batchName: batch.title,
                            batchTiming: this.formatBatchTiming(batch.schedule),
                            recordingLink: recording.recording_url,
                            meetingPassword: recording.recording_password,
                            trainerName: trainer ? 
                                `${trainer.first_name} ${trainer.last_name}` : 'N/A',
                            startDate: batch.start_date,
                            endDate: batch.end_date,
                            recordedAt: recording.recorded_at,
                            expiresAt: recording.expires_at,
                            isExpired: new Date() > new Date(recording.expires_at),
                            createdAt: recording.recorded_at
                        });
                    }
                } 
                // Fallback to legacy field if no recordings in array
                else if (batch.zoom_meeting_recording_url) {
                    allRecordings.push({
                        _id: batch._id,
                        batchId: batch._id,
                        courseName: course?.title || 'N/A',
                        batchName: batch.title,
                        batchTiming: this.formatBatchTiming(batch.schedule),
                        recordingLink: batch.zoom_meeting_recording_url,
                        meetingPassword: batch.zoom_meeting_recording_password,
                        trainerName: trainer ? 
                            `${trainer.first_name} ${trainer.last_name}` : 'N/A',
                        startDate: batch.start_date,
                        endDate: batch.end_date,
                        recordedAt: batch.updatedAt,
                        expiresAt: null, // Legacy recordings don't have expiry
                        isExpired: false,
                        createdAt: batch.updatedAt
                    });
                }
            }

            // Sort by recordedAt descending
            allRecordings.sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());

            // Apply pagination
            const totalCount = allRecordings.length;
            const skip = (page - 1) * limit;
            const paginatedRecordings = allRecordings.slice(skip, skip + limit);

            console.log('Found recordings:', paginatedRecordings.length);
            console.log('Total count:', totalCount);

            return new serviceResponse(true, 200, "Recordings fetched successfully", {
                recordings: paginatedRecordings,
                totalCount,
                currentPage: page,
                totalPages: Math.ceil(totalCount / limit)
            });
        } catch (error) {
            logger.error("Error fetching all recordings: " + error);
            return new serviceResponse(false, 500, "Failed to fetch recordings", null);
        }
    }

    // Get recordings for student (only non-expired recordings of batches they are enrolled in)
    getStudentRecordings = async (studentId: string, page: number = 1, limit: number = 50) => {
        try {
            console.log('getStudentRecordings repository called with:', { studentId, page, limit });
            const now = new Date();

            // Find batches where student is enrolled AND has recordings
            const batches = await Batch.find({
                students: studentId,
                $or: [
                    { 'recordings.0': { $exists: true } },
                    { zoom_meeting_recording_url: { $exists: true, $nin: [null, ''] } }
                ]
            })
                .populate('course_id', 'title')
                .populate('trainer_id', 'first_name last_name')
                .populate('schedule', 'day_of_week start_time end_time')
                .sort({ updatedAt: -1 });

            // Flatten and filter only non-expired recordings
            const allRecordings: any[] = [];
            
            for (const batch of batches) {
                const course = batch.course_id as any;
                const trainer = batch.trainer_id as any;
                // Process recordings from the new array - filter expired ones
                if (batch.recordings && batch.recordings.length > 0) {
                    for (const recording of batch.recordings) {
                        const expiresAt = new Date(recording.expires_at);
                        
                        // Only include non-expired recordings for students
                        if (now <= expiresAt) {
                            allRecordings.push({
                                _id: `${batch._id}_${recording._id}`,
                                batchId: batch._id,
                                recordingId: recording._id,
                                courseName: course?.title || 'N/A',
                                batchName: batch.title,
                                batchTiming: this.formatBatchTiming(batch.schedule),
                                recordingLink: recording.recording_url,
                                meetingPassword: recording.recording_password,
                                trainerName: trainer ? 
                                    `${trainer.first_name} ${trainer.last_name}` : 'N/A',
                                startDate: batch.start_date,
                                endDate: batch.end_date,
                                recordedAt: recording.recorded_at,
                                expiresAt: recording.expires_at,
                                createdAt: recording.recorded_at
                            });
                        }
                    }
                } 
                // Legacy support - include if exists (no expiry for legacy)
                else if (batch.zoom_meeting_recording_url) {
                    allRecordings.push({
                        _id: batch._id,
                        batchId: batch._id,
                        courseName: course?.title || 'N/A',
                        batchName: batch.title,
                        batchTiming: this.formatBatchTiming(batch.schedule),
                        recordingLink: batch.zoom_meeting_recording_url,
                        meetingPassword: batch.zoom_meeting_recording_password,
                        trainerName: trainer ? 
                            `${trainer.first_name} ${trainer.last_name}` : 'N/A',
                        startDate: batch.start_date,
                        endDate: batch.end_date,
                        recordedAt: batch.updatedAt,
                        expiresAt: null,
                        createdAt: batch.updatedAt
                    });
                }
            }

            // Sort by recordedAt descending
            allRecordings.sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());

            // Apply pagination
            const totalCount = allRecordings.length;
            const skip = (page - 1) * limit;
            const paginatedRecordings = allRecordings.slice(skip, skip + limit);

            console.log('Found student recordings:', paginatedRecordings.length);
            console.log('Total count:', totalCount);

            return new serviceResponse(true, 200, "Student recordings fetched successfully", {
                recordings: paginatedRecordings,
                totalCount,
                currentPage: page,
                totalPages: Math.ceil(totalCount / limit)
            });
        } catch (error) {
            logger.error("Error fetching student recordings: " + error);
            return new serviceResponse(false, 500, "Failed to fetch student recordings", null);
        }
    }

    // Get recordings for trainer (only recordings of batches they are teaching - trainers see all)
    getTrainerRecordings = async (trainerId: string, page: number = 1, limit: number = 50) => {
        try {
            console.log('getTrainerRecordings repository called with:', { trainerId, page, limit });

            const batches = await Batch.find({
                trainer_id: trainerId,
                $or: [
                    { 'recordings.0': { $exists: true } },
                    { zoom_meeting_recording_url: { $exists: true, $nin: [null, ''] } }
                ]
            })
                .populate('course_id', 'title')
                .populate('trainer_id', 'first_name last_name')
                .populate('schedule', 'day_of_week start_time end_time')
                .sort({ updatedAt: -1 });

            // Flatten all recordings (trainers see all including expired)
            const allRecordings: any[] = [];
            
            for (const batch of batches) {
                const course = batch.course_id as any;
                const trainer = batch.trainer_id as any;
                if (batch.recordings && batch.recordings.length > 0) {
                    for (const recording of batch.recordings) {
                        allRecordings.push({
                            _id: `${batch._id}_${recording._id}`,
                            batchId: batch._id,
                            recordingId: recording._id,
                            courseName: course?.title || 'N/A',
                            batchName: batch.title,
                            batchTiming: this.formatBatchTiming(batch.schedule),
                            recordingLink: recording.recording_url,
                            meetingPassword: recording.recording_password,
                            trainerName: trainer ? 
                                `${trainer.first_name} ${trainer.last_name}` : 'N/A',
                            startDate: batch.start_date,
                            endDate: batch.end_date,
                            recordedAt: recording.recorded_at,
                            expiresAt: recording.expires_at,
                            isExpired: new Date() > new Date(recording.expires_at),
                            createdAt: recording.recorded_at
                        });
                    }
                } else if (batch.zoom_meeting_recording_url) {
                    allRecordings.push({
                        _id: batch._id,
                        batchId: batch._id,
                        courseName: course?.title || 'N/A',
                        batchName: batch.title,
                        batchTiming: this.formatBatchTiming(batch.schedule),
                        recordingLink: batch.zoom_meeting_recording_url,
                        meetingPassword: batch.zoom_meeting_recording_password,
                        trainerName: trainer ? 
                            `${trainer.first_name} ${trainer.last_name}` : 'N/A',
                        startDate: batch.start_date,
                        endDate: batch.end_date,
                        recordedAt: batch.updatedAt,
                        expiresAt: null,
                        isExpired: false,
                        createdAt: batch.updatedAt
                    });
                }
            }

            // Sort by recordedAt descending
            allRecordings.sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());

            // Apply pagination
            const totalCount = allRecordings.length;
            const skip = (page - 1) * limit;
            const paginatedRecordings = allRecordings.slice(skip, skip + limit);

            console.log('Found trainer recordings:', paginatedRecordings.length);
            console.log('Total count:', totalCount);

            return new serviceResponse(true, 200, "Trainer recordings fetched successfully", {
                recordings: paginatedRecordings,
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
