import EnrollmentRepository from '@/repository/Enrollment/enrollment.repository';
import serviceResponse from '@/utils/serviceResponse';
import logger from '@/utils/logger';

class EnrollmentService {
    private repository: EnrollmentRepository;

    constructor(repository: EnrollmentRepository) {
        this.repository = repository;
    }

    // Get all enrollments for admin dashboard
    getAllEnrollments = async (page: number = 1, limit: number = 50, startDate?: string, endDate?: string, studentId?: string, courseId?: string, searchTerm?: string) => {
        return await this.repository.getAllEnrollments(page, limit, startDate, endDate, studentId, courseId, searchTerm);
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
        const validStatuses = ['pending', 'active', 'completed', 'cancelled', 'suspended', 'inactive'];
        if (!validStatuses.includes(status)) {
            return new serviceResponse(false, 400, "Invalid status. Must be one of: " + validStatuses.join(', '), null);
        }

        return await this.repository.updateEnrollmentStatus(enrollmentId, status);
    }

    // Update payment status
    updatePaymentStatus = async (enrollmentId: string, paymentStatus: string) => {
        // Validate payment status
        const validPaymentStatuses = ['pending', 'paid', 'failed', 'refunded', 'unpaid'];
        if (!validPaymentStatuses.includes(paymentStatus)) {
            return new serviceResponse(false, 400, "Invalid payment status. Must be one of: " + validPaymentStatuses.join(', '), null);
        }

        return await this.repository.updatePaymentStatus(enrollmentId, paymentStatus);
    }

    // Update expire date
    updateExpireDate = async (enrollmentId: string, expireDate: string) => {
        // Validate date format
        const date = new Date(expireDate);
        if (isNaN(date.getTime())) {
            return new serviceResponse(false, 400, "Invalid date format", null);
        }

        return await this.repository.updateExpireDate(enrollmentId, expireDate);
    }

    // Manually expire enrollment
    expireEnrollment = async (enrollmentId: string) => {
        // Validate enrollment ID
        if (!enrollmentId) {
            return new serviceResponse(false, 400, "Enrollment ID is required", null);
        }

        return await this.repository.expireEnrollment(enrollmentId);
    }

    // Get enrollment by student ID and course ID
    getEnrollmentByStudentAndCourse = async (studentId: string, courseId: string) => {
        return await this.repository.getEnrollmentByStudentAndCourse(studentId, courseId);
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

    startTrial = async (studentId: string, courseId: string) => {
        if (!studentId || !courseId) {
            return new serviceResponse(false, 400, "Student ID and Course ID are required", null);
        }
        return await this.repository.startTrial(studentId, courseId);
    }

    // Delete enrollment by ID
    deleteEnrollment = async (enrollmentId: string) => {
        // Validate enrollment ID
        if (!enrollmentId) {
            return new serviceResponse(false, 400, "Enrollment ID is required", null);
        }

        return await this.repository.deleteEnrollment(enrollmentId);
    }

    // Delete multiple enrollments by IDs
    deleteMultipleEnrollments = async (enrollmentIds: string[]) => {
        // Validate enrollment IDs
        if (!enrollmentIds || !Array.isArray(enrollmentIds) || enrollmentIds.length === 0) {
            return new serviceResponse(false, 400, "Enrollment IDs array is required and must not be empty", null);
        }

        // Validate each ID
        for (const id of enrollmentIds) {
            if (!id || typeof id !== 'string') {
                return new serviceResponse(false, 400, "All enrollment IDs must be valid strings", null);
            }
        }

        return await this.repository.deleteMultipleEnrollments(enrollmentIds);
    }

    // Get enrollment deletion summary
    getEnrollmentDeletionSummary = async (enrollmentId: string) => {
        // Validate enrollment ID
        if (!enrollmentId) {
            return new serviceResponse(false, 400, "Enrollment ID is required", null);
        }

        return await this.repository.getEnrollmentDeletionSummary(enrollmentId);
    }
}

export default EnrollmentService;
