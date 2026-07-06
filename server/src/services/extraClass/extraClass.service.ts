import ExtraClassRepository from "@/repository/extraClass/extraClass.repository";
import { IExtraClass } from "@/Types/Models.Types";

class ExtraClassService {
    private repository: typeof ExtraClassRepository;

    constructor(repository: typeof ExtraClassRepository) {
        this.repository = repository;
    }

    // ExtraClass CRUD operations
    createExtraClass = async (userId: string, extraClass: IExtraClass) => {
        return await this.repository.createExtraClass(userId, extraClass);
    }

    // Permanent (recurring) template operations
    createPermanentTemplate = async (userId: string, data: Partial<IExtraClass>) => {
        return await this.repository.createPermanentTemplate(userId, data);
    }

    updatePermanentTemplate = async (id: string, data: Partial<IExtraClass>) => {
        return await this.repository.updatePermanentTemplate(id, data);
    }

    getExtraClassById = async (id: string) => {
        return await this.repository.getExtraClassById(id);
    }

    getAllExtraClasses = async () => {
        return await this.repository.getAllExtraClasses();
    }

    getExtraClassesByTrainerId = async (trainerId: string) => {
        return await this.repository.getExtraClassesByTrainerId(trainerId);
    }

    getExtraClassesByStudentId = async (studentId: string) => {
        return await this.repository.getExtraClassesByStudentId(studentId);
    }

    getTodayExtraClasses = async () => {
        return await this.repository.getTodayExtraClasses();
    }

    updateExtraClass = async (id: string, extraClass: Partial<IExtraClass>) => {
        return await this.repository.updateExtraClass(id, extraClass);
    }

    deleteExtraClass = async (id: string) => {
        return await this.repository.deleteExtraClass(id);
    }

    // Zoom-related operations
    clearZoomMeetingLinksFromAllExtraClasses = async () => {
        return await this.repository.clearZoomMeetingLinksFromAllExtraClasses();
    }

    addMeetingRecordingUrl = async (extraClassId: string, recordingUrl: string, recordingPassword?: string) => {
        return await this.repository.addMeetingRecordingUrl(extraClassId, recordingUrl, recordingPassword);
    }

    updateZoomMeetingDetails = async (
        extraClassId: string,
        zoomData: {
            zoom_meeting_id: string;
            zoom_meeting_password: string;
            zoom_join_url: string;
            zoom_start_url: string;
        }
    ) => {
        return await this.repository.updateZoomMeetingDetails(extraClassId, zoomData);
    }
}

export default ExtraClassService;

