import TrainerRepository from "@/repository/Users/trainer.repository";
import logger from "@/utils/logger";
import {AuthTokens} from "@/utils/tokens";
import serviceResponse from "@/utils/serviceResponse";

class TrainerService{
    private repository:TrainerRepository;

    constructor(repository:TrainerRepository){
        this.repository = repository;
    }

    createUserService = async(first_name:string,last_name:string,email:string,phone:string,role:string,password:string)=>{
        return await this.repository.createUser(first_name,last_name,email,phone,role,password);
    }

    loginUserService = async(email:string,password:string)=>{
        const loginUserResponse = await this.repository.loginUser(email,password);
        if(!loginUserResponse?.success){
            logger.error("Trainer could not be logged in");
            return new serviceResponse<{accessToken:string}>(false,loginUserResponse.status,loginUserResponse.message,{accessToken:''});
        }
        const authtokens = new AuthTokens(loginUserResponse.data as {userId:string,email:string})
        const accessToken = authtokens.generateAccessToken()
        
        return new serviceResponse<{accessToken:string}>(true,200,"Trainer logged in successfully",{
            accessToken:accessToken,
        })
    }
}

export default TrainerService;
