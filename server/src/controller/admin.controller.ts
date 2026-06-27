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

    logoutUser = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const userDetails = req.User;
        
        if (!userDetails) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }
        
        // Clear the access token cookie (flags must match how it was set)
        const options = {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax' as const
        };

        logger.info(`User ${userDetails.email} logged out successfully`);
        return res.status(200)
            .clearCookie("accessToken", options)
            .json(new asyncResponse(200, "User logged out successfully", { userId: userDetails.userId }));
    })

    // Get admin profile
    getAdminProfile = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        
        if (!userId) {
            logger.error("User not authenticated in getAdminProfile");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        logger.info(`Fetching profile for admin: ${userId}`);
        const getAdminProfileResponse = await this.service.getAdminProfileService(userId);
        
        if (!getAdminProfileResponse?.success) {
            logger.error(`Failed to fetch admin profile: ${getAdminProfileResponse.message}`);
            return res.status(getAdminProfileResponse.status).json(new asyncError(getAdminProfileResponse.status, getAdminProfileResponse.message, []));
        }

        logger.info(`Successfully fetched admin profile for: ${userId}`);
        return res.status(getAdminProfileResponse.status).json(new asyncResponse(getAdminProfileResponse.status, getAdminProfileResponse.message, getAdminProfileResponse.data));
    })

    // Update admin profile
    updateAdminProfile = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        const { first_name, last_name, phone } = req.body;

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!first_name || !last_name || !phone) {
            logger.error("Missing required fields");
            return res.status(400).json(new asyncError(400, "First name, last name, and phone are required", []));
        }

        const updateData = { first_name, last_name, phone };
        const updateAdminProfileResponse = await this.service.updateAdminProfileService(userId, updateData);

        if (!updateAdminProfileResponse?.success) {
            logger.error("Admin profile could not be updated");
            return res.status(updateAdminProfileResponse.status).json(new asyncError(updateAdminProfileResponse.status, updateAdminProfileResponse.message, []));
        }

        return res.status(updateAdminProfileResponse.status).json(new asyncResponse(updateAdminProfileResponse.status, updateAdminProfileResponse.message, updateAdminProfileResponse.data));
    })

    // Verify current password
    verifyCurrentPassword = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        const { currentPassword } = req.body;

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!currentPassword) {
            logger.error("Current password is required");
            return res.status(400).json(new asyncError(400, "Current password is required", []));
        }

        const verifyPasswordResponse = await this.service.verifyCurrentPasswordService(userId, currentPassword);

        if (!verifyPasswordResponse?.success) {
            logger.error("Password verification failed");
            return res.status(verifyPasswordResponse.status).json(new asyncError(verifyPasswordResponse.status, verifyPasswordResponse.message, []));
        }

        return res.status(verifyPasswordResponse.status).json(new asyncResponse(verifyPasswordResponse.status, verifyPasswordResponse.message, verifyPasswordResponse.data));
    })

    // Change password
    changePassword = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        const { newPassword } = req.body;

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!newPassword || newPassword.length < 8) {
            logger.error("New password must be at least 8 characters long");
            return res.status(400).json(new asyncError(400, "New password must be at least 8 characters long", []));
        }

        const changePasswordResponse = await this.service.changePasswordService(userId, newPassword);

        if (!changePasswordResponse?.success) {
            logger.error("Password change failed");
            return res.status(changePasswordResponse.status).json(new asyncError(changePasswordResponse.status, changePasswordResponse.message, []));
        }

        return res.status(changePasswordResponse.status).json(new asyncResponse(changePasswordResponse.status, changePasswordResponse.message, changePasswordResponse.data));
    })
}

export default new UserController();