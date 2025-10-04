import StudentRepository from "@/repository/Users/student.repository";
import logger from "@/utils/logger";
import {AuthTokens} from "@/utils/tokens";
import serviceResponse from "@/utils/serviceResponse";

class StudentService{
    private repository:StudentRepository;

    constructor(repository:StudentRepository){
        this.repository = repository;
    }

    createUserService = async(first_name:string,last_name:string,email:string,phone:string,role:string,password:string,pregnancy_stage:string,trimester?:string)=>{
        return await this.repository.createUser(first_name,last_name,email,phone,role,password,pregnancy_stage,trimester);
    }

    loginUserService = async(email:string,password:string)=>{
        const loginUserResponse = await this.repository.loginUser(email,password);
        if(!loginUserResponse?.success){
            logger.error("Student could not be logged in");
            return new serviceResponse<{accessToken:string}>(false,loginUserResponse.status,loginUserResponse.message,{accessToken:''});
        }
        const authtokens = new AuthTokens(loginUserResponse.data as {userId:string,email:string})
        const accessToken = authtokens.generateAccessToken()

        if(!accessToken){
            logger.error("Token could not be generated");
            return new serviceResponse<{accessToken:string | boolean}>(false,401,"Token could not be generated",{accessToken:false});
        }
        return new serviceResponse<{accessToken:string|boolean}>(true,200,"Student logged in successfully",{
            accessToken:accessToken,
        })
    }

    getAllStudentsService = async(afterId:string|undefined, userId:string)=>{
        const getAllStudentsResponse = await this.repository.getAllStudents(afterId);
        if(!getAllStudentsResponse?.success){
            logger.error("Students could not be fetched");
            return new serviceResponse(false,getAllStudentsResponse.status,getAllStudentsResponse.message,null);
        }
        return getAllStudentsResponse;
    }
}

export default StudentService;
