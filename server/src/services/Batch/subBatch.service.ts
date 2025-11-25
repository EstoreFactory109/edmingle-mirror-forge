import SubBatchRepository from "@/repository/batch/subBatch.repository";
import { ISubBatch } from "@/Types/Models.Types";

class SubBatchService {
    private repository: typeof SubBatchRepository;

    constructor(repository: typeof SubBatchRepository) {
        this.repository = repository;
    }

    // SubBatch CRUD operations
    createSubBatch = async (userId: string, subBatch: ISubBatch) => {
        return await this.repository.createSubBatch(userId, subBatch);
    }

    getSubBatchById = async (id: string) => {
        return await this.repository.getSubBatchById(id);
    }

    getAllSubBatches = async () => {
        return await this.repository.getAllSubBatches();
    }

    getSubBatchesByBatchId = async (batchId: string) => {
        return await this.repository.getSubBatchesByBatchId(batchId);
    }

    updateSubBatch = async (id: string, subBatch: Partial<ISubBatch>) => {
        return await this.repository.updateSubBatch(id, subBatch);
    }

    deleteSubBatch = async (id: string) => {
        return await this.repository.deleteSubBatch(id);
    }
}

export default SubBatchService;

