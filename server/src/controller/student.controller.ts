import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import {Request,Response} from "express";
import StudentService from "@/services/Users/student.service";
import StudentRepository from "@/repository/Users/student.repository";
import logger from "@/utils/logger";
import "@/Types/requests.d";
import { NextTokens } from "@/utils/tokens";

class StudentController{
    private repository = new StudentRepository();
    private service = new StudentService(this.repository);

    createUser = asyncHandler(async (req:Request,res:Response):Promise<Response>=>{
        const {first_name,last_name,email,phone,role,password,pregnancy_stage,trimester}:{first_name:string,last_name:string,email:string,phone:string,role:string,password:string,pregnancy_stage:string,trimester?:string} = req.body;
        if(!first_name || !last_name || !email || !phone || !role || !password || !pregnancy_stage){
            logger.error("All fields are required");
            return res.status(400).json(new asyncError(400,"All fields are required",[]));
        }
        // Validate trimester if pregnancy_stage is "Pregnant"
        if(pregnancy_stage === "Pregnant" && !trimester){
            logger.error("Trimester is required when pregnancy stage is Pregnant");
            return res.status(400).json(new asyncError(400,"Trimester is required when pregnancy stage is Pregnant",[]));
        }
        const createUserResponse = await this.service.createUserService(first_name,last_name,email,phone,role,password,pregnancy_stage,trimester);
        if(!createUserResponse?.success){
            logger.error("Student could not be created");
            return res.status(createUserResponse.status).json(new asyncError(createUserResponse.status,createUserResponse.message,[]));
        }
        return res.status(createUserResponse.status).json(new asyncResponse(createUserResponse.status,createUserResponse.message,createUserResponse.data));
    })
    loginUser = asyncHandler(async (req:Request,res:Response):Promise<Response>=>{
        const {email,password}:{email:string,password:string} = req.body;
        if(!email || !password){
            logger.error("All fields are required");
            return res.status(400).json(new asyncError(400,"All fields are required",[]));
        }
        const loginUserResponse = await this.service.loginUserService(email,password);
        if(!loginUserResponse?.success){
            logger.error("Student could not be logged in");
            return res.status(loginUserResponse.status).json(new asyncError(loginUserResponse.status,loginUserResponse.message,[]));
        }
        const options = {
            httpOnly:true,
            secure:true,
        }
        return res.status(loginUserResponse.status)
        .cookie("accessToken",loginUserResponse.data.accessToken,options)
        .json(new asyncResponse(loginUserResponse.status,loginUserResponse.message,loginUserResponse.data));
    })

    logoutUser = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const userDetails = req.User;
        
        if (!userDetails) {
            logger.error("Student not authenticated");
            return res.status(401).json(new asyncError(401, "Student not authenticated", []));
        }
        
        // Clear the access token cookie
        const options = {
            httpOnly: true,
            secure: true,
        };
        
        logger.info(`Student ${userDetails.email} logged out successfully`);
        return res.status(200)
            .clearCookie("accessToken", options)
            .json(new asyncResponse(200, "Student logged out successfully", { userId: userDetails.userId }));
    })

    getAllStudents = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const reset = req.query.reset === 'true';
        let afterId = req.nextTokenForStudent?.index?.toString();
        
        // If reset is requested, start from beginning
        if(reset) {
            afterId = undefined;
        }
        
        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        const getAllStudentsResponse = await this.service.getAllStudentsService(afterId,userId);
        if(!getAllStudentsResponse?.success){
            logger.error("Students could not be fetched");
            return res.status(getAllStudentsResponse.status).json(new asyncError(getAllStudentsResponse.status,getAllStudentsResponse.message,[]));
        }
        
        // Generate next token if there are students
        let nextTokenStr = null;
        if(getAllStudentsResponse.data?.students && getAllStudentsResponse.data.students.length > 0){
            const lastStudent = getAllStudentsResponse.data.students[getAllStudentsResponse.data.students.length - 1];
            const nextToken = new NextTokens(lastStudent._id.toString());
            nextTokenStr = nextToken.generateNextToken();
        }
        
        return res.status(getAllStudentsResponse.status).json(new asyncResponse(
            getAllStudentsResponse.status,
            getAllStudentsResponse.message,
            {
                ...getAllStudentsResponse.data,
                nextToken: nextTokenStr
            }
        ));
    })
}

export default new StudentController();
