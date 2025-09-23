import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import {Request,Response} from "express";
import AdminService from "@/services/Users/admin.service";
import AdminRepository from "@/repository/Users/admin.repository";
import logger from "@/utils/logger";
import "@/Types/requests.d";

class UserController{
    private repository = new AdminRepository();
    private service = new AdminService(this.repository);

    createUser = asyncHandler(async (req:Request,res:Response):Promise<Response>=>{
        const {first_name,last_name,email,phone,role,password}:{first_name:string,last_name:string,email:string,phone:string,role:string,password:string} = req.body;
        if(!first_name || !last_name || !email || !phone || !role || !password){
            logger.error("All fields are required");
            return res.status(400).json(new asyncError(400,"All fields are required",[]));
        }
        const createUserResponse = await this.service.createUserService(first_name,last_name,email,phone,role,password);
        if(!createUserResponse?.success){
            logger.error("User could not be created");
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
            logger.error("User could not be logged in");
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
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }
        
        // Clear the access token cookie
        const options = {
            httpOnly: true,
            secure: true,
        };
        
        logger.info(`User ${userDetails.email} logged out successfully`);
        return res.status(200)
            .clearCookie("accessToken", options)
            .json(new asyncResponse(200, "User logged out successfully", { userId: userDetails.userId }));
    })
}

export default new UserController();