import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import {Request,Response} from "express";
import TrainerService from "@/services/Users/trainer.service";
import TrainerRepository from "@/repository/Users/trainer.repository";
import logger from "@/utils/logger";
import "@/Types/requests.d";
import { NextTokens } from "@/utils/tokens";

class TrainerController{
    private repository = new TrainerRepository();
    private service = new TrainerService(this.repository);

    createUser = asyncHandler(async (req:Request,res:Response):Promise<Response>=>{

        const userid = req.User?.userId;
        if(!userid){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }

        const {first_name,last_name,email,phone,role,password}:{first_name:string,last_name:string,email:string,phone:string,role:string,password:string} = req.body;
        if(!first_name || !last_name || !email || !phone || !role || !password){
            logger.error("All fields are required");
            return res.status(400).json(new asyncError(400,"All fields are required",[]));
        }
        const createUserResponse = await this.service.createUserService(userid,first_name,last_name,email,phone,role,password);
        if(!createUserResponse?.success){
            logger.error("Trainer could not be created");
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
            logger.error("Trainer could not be logged in");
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
            logger.error("Trainer not authenticated");
            return res.status(401).json(new asyncError(401, "Trainer not authenticated", []));
        }
        
        // Clear the access token cookie
        const options = {
            httpOnly: true,
            secure: true,
        };
        
        logger.info(`Trainer ${userDetails.email} logged out successfully`);
        return res.status(200)
            .clearCookie("accessToken", options)
            .json(new asyncResponse(200, "Trainer logged out successfully", { userId: userDetails.userId }));
    })

    getAllTrainers = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const reset = req.query.reset === 'true';
        let afterId = req.nextTokenForTrainer?.index?.toString();
        
        // If reset is requested, start from beginning
        if(reset) {
            afterId = undefined;
        }
        
        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        const getAllTrainersResponse = await this.service.getAllTrainersService(afterId,userId);
        if(!getAllTrainersResponse?.success){
            logger.error("Trainers could not be fetched");
            return res.status(getAllTrainersResponse.status).json(new asyncError(getAllTrainersResponse.status,getAllTrainersResponse.message,[]));
        }
        
        // Generate next token if there are trainers
        let nextTokenStr = null;
        if(getAllTrainersResponse.data?.trainers && getAllTrainersResponse.data.trainers.length > 0){
            const lastTrainer = getAllTrainersResponse.data.trainers[getAllTrainersResponse.data.trainers.length - 1];
            const nextToken = new NextTokens(lastTrainer._id.toString());
            nextTokenStr = nextToken.generateNextToken();
        }
        
        return res.status(getAllTrainersResponse.status).json(new asyncResponse(
            getAllTrainersResponse.status,
            getAllTrainersResponse.message,
            {
                ...getAllTrainersResponse.data,
                nextToken: nextTokenStr
            }
        ));
    })
}

export default new TrainerController();
