import EnrollmentRepository from '@/repository/Enrollment/enrollment.repository';
import serviceResponse from '@/utils/serviceResponse';
import logger from '@/utils/logger';

class EnrollmentService {
    private repository: EnrollmentRepository;

    constructor(repository: EnrollmentRepository) {
        this.repository = repository;
    }

    // Get all enrollments for admin dashboard
    getAllEnrollments = async (page: number = 1, limit: number = 50, startDate?: string, endDate?: string) => {
        return await this.repository.getAllEnrollments(page, limit, startDate, endDate);
    }

    // Get enrollment statistics for admin dashboard
    getEnrollmentStats = async (startDate?: string, endDate?: string) => {
        return await this.repository.getEnrollmentStats(startDate, endDate);
    }

    // Get enrollment by ID
    getEnrollmentById = async (enrollmentId: string) => {
        return await this.repository.getEnrollmentById(enrollmentId);
    }

    // Update enrollment status
    updateEnrollmentStatus = async (enrollmentId: string, status: string) => {
        // Validate status
        const validStatuses = ['pending', 'active', 'completed', 'cancelled', 'suspended'];
        if (!validStatuses.includes(status)) {
            return new serviceResponse(false, 400, "Invalid status. Must be one of: " + validStatuses.join(', '), null);
        }

        return await this.repository.updateEnrollmentStatus(enrollmentId, status);
    }

    // Update payment status
    updatePaymentStatus = async (enrollmentId: string, paymentStatus: string) => {
        // Validate payment status
        const validPaymentStatuses = ['pending', 'paid', 'failed', 'refunded'];
        if (!validPaymentStatuses.includes(paymentStatus)) {
            return new serviceResponse(false, 400, "Invalid payment status. Must be one of: " + validPaymentStatuses.join(', '), null);
        }

        return await this.repository.updatePaymentStatus(enrollmentId, paymentStatus);
    }

    // Get enrollments by student ID
    getEnrollmentsByStudentId = async (studentId: string) => {
        return await this.repository.getEnrollmentsByStudentId(studentId);
    }

    // Create new enrollment (for free courses)
    createEnrollment = async (studentId: string, courseId: string, pricingPlanId?: string) => {
        // Validate required fields
        if (!studentId || !courseId) {
            return new serviceResponse(false, 400, "Student ID and Course ID are required", null);
        }

        return await this.repository.createEnrollment(studentId, courseId, pricingPlanId);
    }
}

export default EnrollmentService;
