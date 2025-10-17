import TrainerDashboardRepository from '@/repository/TrainerDashboard/trainerDashboard.repository';
import serviceResponse from '@/utils/serviceResponse';
import logger from '@/utils/logger';

class TrainerDashboardService {
    private repository: TrainerDashboardRepository;

    constructor(repository: TrainerDashboardRepository) {
        this.repository = repository;
    }

    // Get trainer dashboard statistics
    getTrainerDashboardStats = async (trainerId: string) => {
        // Validate parameters
        if (!trainerId) {
            return new serviceResponse(false, 400, "Trainer ID is required", null);
        }

        return await this.repository.getTrainerDashboardStats(trainerId);
    }

    // Get trainer's upcoming classes
    getTrainerUpcomingClasses = async (trainerId: string, limit: number = 5) => {
        // Validate parameters
        if (!trainerId) {
            return new serviceResponse(false, 400, "Trainer ID is required", null);
        }
        if (limit < 1 || limit > 20) {
            return new serviceResponse(false, 400, "Limit must be between 1 and 20", null);
        }

        return await this.repository.getTrainerUpcomingClasses(trainerId, limit);
    }

    // Get trainer's recent recordings
    getTrainerRecentRecordings = async (trainerId: string, limit: number = 5) => {
        // Validate parameters
        if (!trainerId) {
            return new serviceResponse(false, 400, "Trainer ID is required", null);
        }
        if (limit < 1 || limit > 20) {
            return new serviceResponse(false, 400, "Limit must be between 1 and 20", null);
        }

        return await this.repository.getTrainerRecentRecordings(trainerId, limit);
    }

    // Get trainer's student progress
    getTrainerStudentProgress = async (trainerId: string) => {
        // Validate parameters
        if (!trainerId) {
            return new serviceResponse(false, 400, "Trainer ID is required", null);
        }

        return await this.repository.getTrainerStudentProgress(trainerId);
    }

    // Get trainer's complete schedule
    getTrainerSchedule = async (trainerId: string) => {
        // Validate parameters
        if (!trainerId) {
            return new serviceResponse(false, 400, "Trainer ID is required", null);
        }

        return await this.repository.getTrainerSchedule(trainerId);
    }
}

export default TrainerDashboardService;
