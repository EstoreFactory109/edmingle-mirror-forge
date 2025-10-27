import DashboardRepository from '@/repository/Dashboard/dashboard.repository';
import serviceResponse from '@/utils/serviceResponse';
import logger from '@/utils/logger';

class DashboardService {
    private repository: DashboardRepository;

    constructor(repository: DashboardRepository) {
        this.repository = repository;
    }

    // Get dashboard statistics
    getDashboardStats = async () => {
        return await this.repository.getDashboardStats();
    }

    // Get recent activity
    getRecentActivity = async (limit: number = 10) => {
        return await this.repository.getRecentActivity(limit);
    }
}

export default DashboardService;
