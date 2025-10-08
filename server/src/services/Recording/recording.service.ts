import RecordingRepository from '@/repository/Recording/recording.repository';
import serviceResponse from '@/utils/serviceResponse';
import logger from '@/utils/logger';

class RecordingService {
    private repository: RecordingRepository;

    constructor(repository: RecordingRepository) {
        this.repository = repository;
    }

    // Get all recordings for admin
    getAllRecordings = async (page: number = 1, limit: number = 50) => {
        // Validate pagination parameters
        if (page < 1) {
            return new serviceResponse(false, 400, "Page number must be greater than 0", null);
        }
        if (limit < 1 || limit > 100) {
            return new serviceResponse(false, 400, "Limit must be between 1 and 100", null);
        }

        return await this.repository.getAllRecordings(page, limit);
    }

    // Get recordings for student
    getStudentRecordings = async (studentId: string, page: number = 1, limit: number = 50) => {
        // Validate parameters
        if (!studentId) {
            return new serviceResponse(false, 400, "Student ID is required", null);
        }
        if (page < 1) {
            return new serviceResponse(false, 400, "Page number must be greater than 0", null);
        }
        if (limit < 1 || limit > 100) {
            return new serviceResponse(false, 400, "Limit must be between 1 and 100", null);
        }

        return await this.repository.getStudentRecordings(studentId, page, limit);
    }

    // Get recordings for trainer
    getTrainerRecordings = async (trainerId: string, page: number = 1, limit: number = 50) => {
        // Validate parameters
        if (!trainerId) {
            return new serviceResponse(false, 400, "Trainer ID is required", null);
        }
        if (page < 1) {
            return new serviceResponse(false, 400, "Page number must be greater than 0", null);
        }
        if (limit < 1 || limit > 100) {
            return new serviceResponse(false, 400, "Limit must be between 1 and 100", null);
        }

        return await this.repository.getTrainerRecordings(trainerId, page, limit);
    }
}

export default RecordingService;
