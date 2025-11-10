import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import logger from '@/utils/logger';

/**
 * Check if an enrollment has expired based on expire_date
 * @param enrollment - The enrollment object to check
 * @returns true if expired, false otherwise
 */
export const isEnrollmentExpired = (enrollment: any): boolean => {
    if (!enrollment || !enrollment.expire_date) {
        return false; // No expiration date means it doesn't expire
    }

    const expireDate = new Date(enrollment.expire_date);
    const now = new Date();
    
    // Set time to midnight for date-only comparison
    const expireDateOnly = new Date(expireDate.getFullYear(), expireDate.getMonth(), expireDate.getDate());
    const todayOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    return expireDateOnly < todayOnly;
};

/**
 * Update enrollment status to inactive and payment_status to unpaid if expired
 * @param enrollmentId - The enrollment ID to update
 * @returns Updated enrollment or null if not found
 */
export const updateExpiredEnrollment = async (enrollmentId: string) => {
    try {
        const enrollment = await Enrollment.findById(enrollmentId);
        
        if (!enrollment) {
            logger.warn(`Enrollment not found: ${enrollmentId}`);
            return null;
        }

        // Check if expired
        if (isEnrollmentExpired(enrollment)) {
            // Only update if not already inactive/unpaid
            if (enrollment.status !== 'inactive' || enrollment.payment_status !== 'unpaid') {
                enrollment.status = 'inactive';
                enrollment.payment_status = 'unpaid';
                await enrollment.save();
                logger.info(`Updated enrollment ${enrollmentId} to inactive/unpaid due to expiration`);
            }
        }
        
        return enrollment;
    } catch (error: any) {
        logger.error(`Error updating expired enrollment ${enrollmentId}: ${error.message}`);
        return null;
    }
};

/**
 * Check and update multiple enrollments if expired
 * @param enrollments - Array of enrollment objects or IDs
 * @returns Array of updated enrollments
 */
export const checkAndUpdateExpiredEnrollments = async (enrollments: any[]) => {
    const updatedEnrollments = [];
    
    for (const enrollment of enrollments) {
        const enrollmentId = typeof enrollment === 'string' ? enrollment : enrollment._id || enrollment.id;
        if (enrollmentId) {
            const updated = await updateExpiredEnrollment(enrollmentId);
            if (updated) {
                updatedEnrollments.push(updated);
            }
        }
    }
    
    return updatedEnrollments;
};

