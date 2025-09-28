import { ITrainerRepository } from "@/Types/repository.Types";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import Profile from "@/models/Profile/profile.model";
import bcrypt from "bcryptjs";
import { IUser } from "@/Types/Models.Types";


class TrainerRepository implements ITrainerRepository {

    createUser = async (userId: string,first_name: string, last_name: string, email: string, phone: string, role: string, password: string) => {

        const checkProfile = await Profile.findById(userId).select("role");
        if(!checkProfile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false, 404, "Profile not found", null);
        }

        if(checkProfile.role !== "admin"){
            logger.error("User is not an admin");
            return new serviceResponse<null>(false, 403, "User is not an admin", null);
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const profile = await Profile.create({
            first_name,
            last_name,
            email,
            phone,
            role,
            password: hashedPassword
        })

        if (!profile) {
            logger.error("Profile could not be created");
            return new serviceResponse<null>(false, 400, "Profile could not be created", null);
        }

        return new serviceResponse<null>(true, 200, "Trainer created successfully", null);
    }

    loginUser = async (email: string, password: string) => {

        const profile = await Profile.findOne({ email: email }).select("_id password");
        if (!profile) {
            logger.error("Trainer not found");
            return new serviceResponse<null>(false, 404, "Trainer not found", null);
        }

        const isPasswordCorrect = await bcrypt.compare(password, profile.password);

        if (!isPasswordCorrect) {
            logger.error("Invalid password");
            return new serviceResponse<null>(false, 401, "Invalid password", null);
        }

        return new serviceResponse<{ userId: string, email: string }>(true, 200, "Trainer logged in successfully", {
            userId: profile._id.toString(),
            email: email as string
        });

    }

    getAllTrainers = async (afterId:string | undefined,userId:string)=>{
        try {
            const getUser = await Profile.findById(userId).select("role");
            if(!getUser){
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            
            if(getUser.role !== "admin"){
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "User is not an admin", null);
            }
            
            let getTrainers = [];
            if(!afterId){
                getTrainers = await Profile.find({role:"trainer"}).sort({_id:-1}).limit(10);
            }else{
                getTrainers = await Profile.find({_id:{$lt:afterId},role:"trainer"}).sort({_id:-1}).limit(10);
            }

            if(!getTrainers || getTrainers.length === 0){
                logger.error("Trainers could not be fetched");
                return new serviceResponse<null>(false, 404, "Trainers not found", null);
            }

            return new serviceResponse<{trainers:IUser[]}>(true, 200, "Trainers fetched successfully", {trainers:getTrainers});

        } catch (error) {
            logger.error("Trainers could not be fetched");
            return new serviceResponse<null>(false, 500, "Trainers could not be fetched", null);
        }

    }

}

export default TrainerRepository;
