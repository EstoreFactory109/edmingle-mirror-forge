import TrainerRepository from "@/repository/Users/trainer.repository";
import logger from "@/utils/logger";
import {AuthTokens} from "@/utils/tokens";
import serviceResponse from "@/utils/serviceResponse";

class TrainerService{
    private repository:TrainerRepository;

    constructor(repository:TrainerRepository){
        this.repository = repository;
    }

    createUserService = async(userId:string,first_name:string,last_name:string,email:string,phone:string,role:string,password:string)=>{
        return await this.repository.createUser(userId,first_name,last_name,email,phone,role,password);
    }

    loginUserService = async(email:string,password:string)=>{
        const loginUserResponse = await this.repository.loginUser(email,password);
        if(!loginUserResponse?.success){
            logger.error("Trainer could not be logged in");
            return new serviceResponse<{accessToken:string}>(false,loginUserResponse.status,loginUserResponse.message,{accessToken:''});
        }
        const authtokens = new AuthTokens(loginUserResponse.data as {userId:string,email:string})
        const accessToken = authtokens.generateAccessToken()

        if(!accessToken){
            logger.error("Token could not be generated");
            return new serviceResponse<{accessToken:string | boolean}>(false,401,"Token could not be generated",{accessToken:false});
        }
        
        return new serviceResponse<{accessToken:string | boolean}>(true,200,"Trainer logged in successfully",{
            accessToken:accessToken,
        })
    }
    getAllTrainersService = async(afterId:string | undefined,userId:string)=>{
        return await this.repository.getAllTrainers(afterId,userId);
    }

    // Get trainer by ID service
    getTrainerByIdService = async (trainerId: string, userId: string) => {
        return await this.repository.getTrainerById(trainerId, userId);
    }

    // Delete trainer service
    deleteTrainerService = async (trainerId: string, userId: string) => {
        return await this.repository.deleteTrainer(trainerId, userId);
    }

    getTrainerProfileService = async(trainerId: string) => {
        return await this.repository.getTrainerProfile(trainerId);
    }

    updateTrainerProfileService = async(trainerId: string, updateData: any) => {
        return await this.repository.updateTrainerProfile(trainerId, updateData);
    }

    getTrainerCoursesService = async(trainerId: string) => {
        return await this.repository.getTrainerCourses(trainerId);
    }

    getTrainerBatchesService = async(trainerId: string) => {
        return await this.repository.getTrainerBatches(trainerId);
    }

    verifyCurrentPasswordService = async(trainerId: string, currentPassword: string) => {
        return await this.repository.verifyCurrentPassword(trainerId, currentPassword);
    }

    changePasswordService = async(trainerId: string, newPassword: string) => {
        return await this.repository.changePassword(trainerId, newPassword);
    }
}

export default TrainerService;
