import BatchRepository from "@/repository/batch/batch.repository";
import { IBatch, IBatchSchedule } from "@/Types/Models.Types";

class BatchService {
    private repository: typeof BatchRepository;

    constructor(repository: typeof BatchRepository) {
        this.repository = repository;
    }

    // Batch CRUD operations
    createBatch = async (userId: string, batch: IBatch) => {
        return await this.repository.createBatch(userId, batch);
    }

    getBatchById = async (id: string) => {
        return await this.repository.getBatchById(id);
    }

    updateBatch = async (id: string, batch: IBatch) => {
        return await this.repository.updateBatch(id, batch);
    }

    deleteBatch = async (id: string) => {
        return await this.repository.deleteBatch(id);
    }

    getAllBatches = async () => {
        return await this.repository.getAllBatches();
    }

    getBatchByCourseId = async (courseId: string) => {
        return await this.repository.getBatchByCourseId(courseId);
    }

    getAllBatchesByCourseId = async (courseId: string) => {
        return await this.repository.getAllBatchesByCourseId(courseId);
    }

    joinBatch = async (studentId: string, batchId: string) => {
        return await this.repository.joinBatch(studentId, batchId);
    }

    // Batch Schedule CRUD operations
    createBatchSchedule = async (userId: string, batchSchedule: IBatchSchedule) => {
        return await this.repository.createBatchSchedule(userId, batchSchedule);
    }

    getBatchScheduleById = async (id: string) => {
        return await this.repository.getBatchScheduleById(id);
    }

    updateBatchSchedule = async (id: string, batchSchedule: IBatchSchedule) => {
        return await this.repository.updateBatchSchedule(id, batchSchedule);
    }

    deleteBatchSchedule = async (id: string) => {
        return await this.repository.deleteBatchSchedule(id);
    }

    getAllBatchSchedules = async () => {
        return await this.repository.getAllBatchSchedules();
    }

    getBatchScheduleByBatchId = async (batchId: string) => {
        return await this.repository.getBatchScheduleByBatchId(batchId);
    }

    getAllBatchSchedulesByBatchId = async (batchId: string) => {
        return await this.repository.getAllBatchSchedulesByBatchId(batchId);
    }

    getAvailableStudentsForCourse = async (courseId: string) => {
        return await this.repository.getAvailableStudentsForCourse(courseId);
    }

    // Get all students from all batches of a course
    getAllStudentsByCourse = async (courseId: string) => {
        return await this.repository.getAllStudentsByCourse(courseId);
    }

    // Get student schedules for next class calculation
    getStudentSchedules = async (studentId: string) => {
        return await this.repository.getStudentSchedules(studentId);
    }

    // Get upcoming meetings for enrolled student
    getUpcomingMeetingsForStudent = async (studentId: string) => {
        return await this.repository.getUpcomingMeetingsForStudent(studentId);
    }

    // Get today's schedules with start and join links
    getTodaySchedules = async () => {
        return await this.repository.getTodaySchedules();
    }

    // Get finished meetings without recordings
    getFinishedMeetingsWithoutRecordings = async () => {
        return await this.repository.getFinishedMeetingsWithoutRecordings();
    }
}

export default BatchService;
