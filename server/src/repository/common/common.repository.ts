import { ICommonRepository } from "@/Types/repository.Types";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import Profile from "@/models/Profile/profile.model";
import bcrypt from "bcryptjs";

class CommonRepository implements ICommonRepository {

    loginUser = async (email: string, password: string) => {
        const profile = await Profile.findOne({ email: email }).select("_id password first_name last_name role phone");
        if (!profile) {
            logger.error("User not found");
            return new serviceResponse<null>(false, 404, "User not found", null);
        }

        // Check if password exists in profile
        if (!profile.password) {
            logger.error("Password not set for user");
            return new serviceResponse<null>(false, 401, "Invalid credentials", null);
        }

        const isPasswordCorrect = await bcrypt.compare(password, profile.password);

        if (!isPasswordCorrect) {
            logger.error("Invalid password");
            return new serviceResponse<null>(false, 401, "Invalid password", null);
        }

        return new serviceResponse<{ userId: string, email: string,first_name:string,last_name:string,role:string,phone:string }>(true, 200, "User logged in successfully", {
            userId: profile._id.toString(),
            email: email as string,
            first_name: profile.first_name,
            last_name: profile.last_name,
            role: profile.role,
            phone: profile.phone
        });
    }

    getAllUsers = async(afterId:string|undefined)=>{
        let getUsers;
        
        if(!afterId){
            getUsers = await Profile.find({role: {$ne: "admin"}}).sort({_id:-1}).limit(10);
        }else{
            getUsers = await Profile.find({_id:{$lt:afterId},role: {$ne: "admin"}}).sort({_id:-1}).limit(10);
        }
        
        if(!getUsers){
            logger.error("Users could not be fetched");
            return new serviceResponse<null>(false,404,"Users could not be fetched",null);
        }
        
        // Check if there are more users after the current batch
        let hasMore = false;
        if(getUsers.length === 10){
            const lastUserId = getUsers[getUsers.length - 1]._id;
            const moreUsers = await Profile.countDocuments({_id:{$lt:lastUserId},role: {$ne: "admin"}});
            hasMore = moreUsers > 0;
        }
        
        return new serviceResponse<{users:any[],hasMore:boolean}>(true,200,"Users fetched successfully",{
            users:getUsers,
            hasMore:hasMore
        });
    }
}

export default CommonRepository;