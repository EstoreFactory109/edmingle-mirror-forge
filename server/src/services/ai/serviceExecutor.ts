import batchRepository from "@/repository/batch/batch.repository";
import extraClassRepository from "@/repository/extraClass/extraClass.repository";
import RecordingRepository from "@/repository/Recording/recording.repository";
import StudentRepository from "@/repository/Users/student.repository";
import logger from "@/utils/logger";

type ExecutionResult = {
    success: boolean;
    data: unknown;
    note?: string;
};

const ACTION_ONLY_SERVICES = [
    "Student Access Guard",
    "Mandatory Student Info Onboarding",
    "Password Verification and Change",
    "Student Payment Completion Flow"
];

class ServiceExecutor {
    private recordingRepo = new RecordingRepository();
    private studentRepo = new StudentRepository();

    async execute(serviceName: string, studentId: string): Promise<ExecutionResult> {
        try {
            if (ACTION_ONLY_SERVICES.includes(serviceName)) {
                return {
                    success: true,
                    data: null,
                    note: "This service requires a manual action and cannot return data directly."
                };
            }

            switch (serviceName) {
                case "Dashboard Live Classes":
                case "Student Class Schedules":
                    return await this.getStudentSchedules(studentId);

                case "Upcoming Meetings Feed":
                    return await this.getUpcomingMeetings(studentId);

                case "Student Recordings Library":
                    return await this.getRecordings(studentId);

                case "Extra Classes and Supplementary Sessions":
                    return await this.getExtraClasses(studentId);

                case "Enrollment and Course Status":
                case "Course Content Experience":
                    return await this.getEnrolledCourses(studentId);

                case "Subscriptions and Payment History":
                    return await this.getPaymentHistory(studentId);

                case "Profile Management":
                    return await this.getProfile(studentId);

                case "Curriculum and Material Access":
                case "Material Selection Automation":
                    return await this.getEnrolledCourses(studentId);

                default:
                    logger.error(`No executor mapped for service: ${serviceName}`);
                    return {
                        success: false,
                        data: null,
                        note: `Service "${serviceName}" does not have a data executor mapped.`
                    };
            }
        } catch (error) {
            logger.error(`ServiceExecutor.execute failed for ${serviceName}: ${error}`);
            return { success: false, data: null, note: "Execution failed due to an internal error." };
        }
    }

    private async getStudentSchedules(studentId: string): Promise<ExecutionResult> {
        const result = await batchRepository.getStudentSchedules(studentId);
        return { success: result.success, data: result.data };
    }

    private async getUpcomingMeetings(studentId: string): Promise<ExecutionResult> {
        const result = await batchRepository.getUpcomingMeetingsForStudent(studentId);
        return { success: result.success, data: result.data };
    }

    private async getRecordings(studentId: string): Promise<ExecutionResult> {
        const result = await this.recordingRepo.getStudentRecordings(studentId);
        return { success: result.success, data: result.data };
    }

    private async getExtraClasses(studentId: string): Promise<ExecutionResult> {
        const result = await extraClassRepository.getExtraClassesByStudentId(studentId);
        return { success: result.success, data: result.data };
    }

    private async getEnrolledCourses(studentId: string): Promise<ExecutionResult> {
        const result = await this.studentRepo.getEnrolledCoursesWithBatches(studentId);
        return { success: result.success, data: result.data };
    }

    private async getPaymentHistory(studentId: string): Promise<ExecutionResult> {
        const result = await this.studentRepo.getStudentPaymentHistory(studentId);
        return { success: result.success, data: result.data };
    }

    private async getProfile(studentId: string): Promise<ExecutionResult> {
        const result = await this.studentRepo.getStudentProfile(studentId);
        return { success: result.success, data: result.data };
    }
}

export default new ServiceExecutor();
