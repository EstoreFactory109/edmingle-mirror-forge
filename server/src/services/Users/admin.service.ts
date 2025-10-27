import AdminRepository from "@/repository/Users/admin.repository";
import logger from "@/utils/logger";
import {AuthTokens} from "@/utils/tokens";
import serviceResponse from "@/utils/serviceResponse";

class AdminService{
    private repository:AdminRepository;

    constructor(repository:AdminRepository){
        this.repository = repository;
    }

    createUserService = async(first_name:string,last_name:string,email:string,phone:string,role:string,password:string)=>{
        return await this.repository.createUser(first_name,last_name,email,phone,role,password);
    }

    loginUserService = async(email:string,password:string)=>{
        const loginUserResponse = await this.repository.loginUser(email,password);
        if(!loginUserResponse?.success){
            logger.error("User could not be logged in");
            return new serviceResponse<{accessToken:string}>(false,loginUserResponse.status,loginUserResponse.message,{accessToken:''});
        }
        const authtokens = new AuthTokens(loginUserResponse.data as {userId:string,email:string})
        const accessToken = authtokens.generateAccessToken()

        if(!accessToken){
            logger.error("Token could not be generated");
            return new serviceResponse<{accessToken:string | boolean}>(false,401,"Token could not be generated",{accessToken:false});
        }
        
        return new serviceResponse<{accessToken:string | boolean}>(true,200,"User logged in successfully",{
            accessToken:accessToken,
        })
    }

    getAdminProfileService = async(adminId: string) => {
        return await this.repository.getAdminProfile(adminId);
    }

    updateAdminProfileService = async(adminId: string, updateData: any) => {
        return await this.repository.updateAdminProfile(adminId, updateData);
    }

    verifyCurrentPasswordService = async(adminId: string, currentPassword: string) => {
        return await this.repository.verifyCurrentPassword(adminId, currentPassword);
    }

    changePasswordService = async(adminId: string, newPassword: string) => {
        return await this.repository.changePassword(adminId, newPassword);
    }
}

export default AdminService;