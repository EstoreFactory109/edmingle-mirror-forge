import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import {Request,Response} from "express";
import CommonService from "@/services/common/common.service";
import CommonRepository from "@/repository/common/common.repository";
import logger from "@/utils/logger";
import "@/Types/requests.d";
import { NextTokens } from "@/utils/tokens";

class CommonController{
    private repository = new CommonRepository();
    private service = new CommonService(this.repository);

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
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax' as const,
            // 30 days — match the JWT's 30d lifetime so this isn't a session
            // cookie that expires before the token does.
            maxAge: 30 * 24 * 60 * 60 * 1000
        }
        return res.status(loginUserResponse.status)
        .cookie("accessToken",loginUserResponse.data.accessToken,options)
        .json(new asyncResponse(loginUserResponse.status,loginUserResponse.message,loginUserResponse.data));
    })

    getAllUsers = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const reset = req.query.reset === 'true';
        let afterId = req.nextTokenForUsers?.index?.toString();
        
        // If reset is requested, start from beginning
        if(reset) {
            afterId = undefined;
        }
        
        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        const getAllUsersResponse = await this.service.getAllUsersService(afterId,userId);
        if(!getAllUsersResponse?.success){
            logger.error("Users could not be fetched");
            return res.status(getAllUsersResponse.status).json(new asyncError(getAllUsersResponse.status,getAllUsersResponse.message,[]));
        }
        
        // Generate next token if there are users
        let nextTokenStr = null;
        if(getAllUsersResponse.data?.users && getAllUsersResponse.data.users.length > 0){
            const lastUser = getAllUsersResponse.data.users[getAllUsersResponse.data.users.length - 1];
            const nextToken = new NextTokens(lastUser._id.toString());
            nextTokenStr = nextToken.generateNextToken();
        }
        
        return res.status(getAllUsersResponse.status).json(new asyncResponse(
            getAllUsersResponse.status,
            getAllUsersResponse.message,
            {
                ...getAllUsersResponse.data,
                nextToken: nextTokenStr
            }
        ));
    })

    forgotPassword = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const {email, phone}:{email:string, phone:string} = req.body;
        if(!email || !phone){
            logger.error("Email and phone number are required");
            return res.status(400).json(new asyncError(400,"Email and phone number are required",[]));
        }
        
        const forgotPasswordResponse = await this.service.forgotPasswordService(email, phone);
        if(!forgotPasswordResponse?.success){
            logger.error("Failed to send forgot password OTP");
            return res.status(forgotPasswordResponse.status).json(new asyncError(forgotPasswordResponse.status,forgotPasswordResponse.message,[]));
        }
        
        return res.status(forgotPasswordResponse.status).json(new asyncResponse(forgotPasswordResponse.status,forgotPasswordResponse.message,forgotPasswordResponse.data));
    })

    verifyForgotPasswordOtp = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const {email, otp}:{email:string, otp:string} = req.body;
        if(!email || !otp){
            logger.error("Email and OTP are required");
            return res.status(400).json(new asyncError(400,"Email and OTP are required",[]));
        }
        
        const verifyOtpResponse = await this.service.verifyForgotPasswordOtpService(email, otp);
        if(!verifyOtpResponse?.success){
            logger.error("Failed to verify forgot password OTP");
            return res.status(verifyOtpResponse.status).json(new asyncError(verifyOtpResponse.status,verifyOtpResponse.message,[]));
        }
        
        return res.status(verifyOtpResponse.status).json(new asyncResponse(verifyOtpResponse.status,verifyOtpResponse.message,verifyOtpResponse.data));
    })

    resetPassword = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const {email, password, resetToken}:{email:string, password:string, resetToken?:string} = req.body;
        if(!email || !password){
            logger.error("Email and password are required");
            return res.status(400).json(new asyncError(400,"Email and password are required",[]));
        }

        // resetToken is the single-use proof minted by verify-forgot-password-otp.
        // Required — see resetPasswordService.
        const resetPasswordResponse = await this.service.resetPasswordService(email, password, resetToken);
        if(!resetPasswordResponse?.success){
            logger.error("Failed to reset password");
            return res.status(resetPasswordResponse.status).json(new asyncError(resetPasswordResponse.status,resetPasswordResponse.message,[]));
        }
        
        return res.status(resetPasswordResponse.status).json(new asyncResponse(resetPasswordResponse.status,resetPasswordResponse.message,resetPasswordResponse.data));
    })
}

export default new CommonController();