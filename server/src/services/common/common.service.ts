import CommonRepository from "@/repository/common/common.repository";
import logger from "@/utils/logger";
import {AuthTokens} from "@/utils/tokens";
import serviceResponse from "@/utils/serviceResponse";

class CommonService{
    private repository:CommonRepository;

    constructor(repository:CommonRepository){
        this.repository = repository;
    }

    loginUserService = async(email:string,password:string)=>{
        const loginUserResponse = await this.repository.loginUser(email,password);
        if(!loginUserResponse?.success || !loginUserResponse.data){
            logger.error("User could not be logged in");
            return new serviceResponse<{accessToken:string}>(false,loginUserResponse.status,loginUserResponse.message,{accessToken:''});
        }
        const userData = loginUserResponse.data;
        const authtokens = new AuthTokens(userData as {userId:string,email:string})
        const accessToken = authtokens.generateAccessToken()

        if(!accessToken){
            logger.error("Token could not be generated");
            return new serviceResponse<{accessToken:string | boolean}>(false,401,"Token could not be generated",{accessToken:false});
        }
        return new serviceResponse<{accessToken:string|boolean,first_name:string,last_name:string,email:string,role:string,userId:string}>(true,200,"User logged in successfully",{
            accessToken:accessToken,
            first_name:userData.first_name,
            last_name:userData.last_name,
            email:userData.email,
            role:userData.role,
            userId:userData.userId
        })
    }

    getAllUsersService = async(afterId:string|undefined, userId:string)=>{
        const getAllUsersResponse = await this.repository.getAllUsers(afterId);
        if(!getAllUsersResponse?.success){
            logger.error("Users could not be fetched");
            return new serviceResponse(false,getAllUsersResponse.status,getAllUsersResponse.message,null);
        }
        return getAllUsersResponse;
    }
}

export default CommonService;