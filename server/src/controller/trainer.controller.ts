import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import {Request,Response} from "express";
import TrainerService from "@/services/Users/trainer.service";
import TrainerRepository from "@/repository/Users/trainer.repository";
import TrainerDashboardRepository from "@/repository/TrainerDashboard/trainerDashboard.repository";
import TrainerDashboardService from "@/services/TrainerDashboard/trainerDashboard.service";
import logger from "@/utils/logger";
import "@/Types/requests.d";
import { NextTokens } from "@/utils/tokens";

class TrainerController{
    private repository = new TrainerRepository();
    private service = new TrainerService(this.repository);
    private dashboardRepository = new TrainerDashboardRepository();
    private dashboardService = new TrainerDashboardService(this.dashboardRepository);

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
            logger.error("Trainer not authenticated");
            return res.status(401).json(new asyncError(401, "Trainer not authenticated", []));
        }
        
        // Clear the access token cookie (flags must match how it was set)
        const options = {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax' as const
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

    // Get trainer by ID
    getTrainerById = asyncHandler(async (req: Request, res: Response) => {
        const { id } = req.params;
        const userId = req.User?.userId;

        if (!id) {
            logger.error("Trainer ID not provided");
            return res.status(400).json(new asyncError(400, "Trainer ID is required", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        const getTrainerResponse = await this.service.getTrainerByIdService(id, userId);
        if (!getTrainerResponse?.success) {
            logger.error("Trainer could not be fetched");
            return res.status(getTrainerResponse?.status || 500).json(new asyncError(getTrainerResponse?.status || 500, getTrainerResponse?.message || "Internal server error", []));
        }

        return res.status(getTrainerResponse.status).json(new asyncResponse(getTrainerResponse.status, getTrainerResponse.message, getTrainerResponse.data));
    })

    // Delete trainer by ID
    deleteTrainer = asyncHandler(async (req: Request, res: Response) => {
        const { id } = req.params;
        const userId = req.User?.userId;

        if (!id) {
            logger.error("Trainer ID not provided");
            return res.status(400).json(new asyncError(400, "Trainer ID is required", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        const deleteResponse = await this.service.deleteTrainerService(id, userId);
        if (!deleteResponse?.success) {
            logger.error("Trainer could not be deleted");
            return res.status(deleteResponse?.status || 500).json(new asyncError(deleteResponse?.status || 500, deleteResponse?.message || "Internal server error", []));
        }

        return res.status(deleteResponse.status).json(new asyncResponse(deleteResponse.status, deleteResponse.message, deleteResponse.data));
    })

    // Get trainer profile
    getTrainerProfile = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        
        if (!userId) {
            logger.error("User not authenticated in getTrainerProfile");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        logger.info(`Fetching profile for trainer: ${userId}`);
        const getTrainerProfileResponse = await this.service.getTrainerProfileService(userId);
        
        if (!getTrainerProfileResponse?.success) {
            logger.error(`Failed to fetch trainer profile: ${getTrainerProfileResponse.message}`);
            return res.status(getTrainerProfileResponse.status).json(new asyncError(getTrainerProfileResponse.status, getTrainerProfileResponse.message, []));
        }

        logger.info(`Successfully fetched trainer profile for: ${userId}`);
        return res.status(getTrainerProfileResponse.status).json(new asyncResponse(getTrainerProfileResponse.status, getTrainerProfileResponse.message, getTrainerProfileResponse.data));
    })

    // Update trainer profile
    updateTrainerProfile = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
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
        const updateTrainerProfileResponse = await this.service.updateTrainerProfileService(userId, updateData);

        if (!updateTrainerProfileResponse?.success) {
            logger.error("Trainer profile could not be updated");
            return res.status(updateTrainerProfileResponse.status).json(new asyncError(updateTrainerProfileResponse.status, updateTrainerProfileResponse.message, []));
        }

        return res.status(updateTrainerProfileResponse.status).json(new asyncResponse(updateTrainerProfileResponse.status, updateTrainerProfileResponse.message, updateTrainerProfileResponse.data));
    })

    // Get trainer courses
    getTrainerCourses = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        console.log('=== GET TRAINER COURSES CONTROLLER ===');
        console.log('Request received for trainer courses');
        console.log('User ID from request:', req.User?.userId);
        console.log('req.User:', req.User);
        console.log('req.User?.userId:', req.User?.userId);
        
        const userId = req.User?.userId;

        console.log("userId in getTrainerCourses:", userId);

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        

        const getTrainerCoursesResponse = await this.service.getTrainerCoursesService(userId);

        if (!getTrainerCoursesResponse?.success) {
            logger.error("Trainer courses could not be fetched");
            return res.status(getTrainerCoursesResponse.status).json(new asyncError(getTrainerCoursesResponse.status, getTrainerCoursesResponse.message, []));
        }

        return res.status(getTrainerCoursesResponse.status).json(new asyncResponse(getTrainerCoursesResponse.status, getTrainerCoursesResponse.message, getTrainerCoursesResponse.data));
    })

    // Get trainer batches
    getTrainerBatches = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        const getTrainerBatchesResponse = await this.service.getTrainerBatchesService(userId);

        if (!getTrainerBatchesResponse?.success) {
            logger.error("Trainer batches could not be fetched");
            return res.status(getTrainerBatchesResponse.status).json(new asyncError(getTrainerBatchesResponse.status, getTrainerBatchesResponse.message, []));
        }

        return res.status(getTrainerBatchesResponse.status).json(new asyncResponse(getTrainerBatchesResponse.status, getTrainerBatchesResponse.message, getTrainerBatchesResponse.data));
    })

    // Get trainer dashboard statistics
    getTrainerDashboardStats = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        const dashboardStatsResponse = await this.dashboardService.getTrainerDashboardStats(userId);

        if (!dashboardStatsResponse?.success) {
            logger.error("Trainer dashboard stats could not be fetched");
            return res.status(dashboardStatsResponse.status).json(new asyncError(dashboardStatsResponse.status, dashboardStatsResponse.message, []));
        }

        return res.status(dashboardStatsResponse.status).json(new asyncResponse(dashboardStatsResponse.status, dashboardStatsResponse.message, dashboardStatsResponse.data));
    })

    // Get trainer's upcoming classes
    getTrainerUpcomingClasses = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        const { limit = 5 } = req.query;

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        const upcomingClassesResponse = await this.dashboardService.getTrainerUpcomingClasses(userId, Number(limit));

        if (!upcomingClassesResponse?.success) {
            logger.error("Trainer upcoming classes could not be fetched");
            return res.status(upcomingClassesResponse.status).json(new asyncError(upcomingClassesResponse.status, upcomingClassesResponse.message, []));
        }

        return res.status(upcomingClassesResponse.status).json(new asyncResponse(upcomingClassesResponse.status, upcomingClassesResponse.message, upcomingClassesResponse.data));
    })

    // Get trainer's recent recordings
    getTrainerRecentRecordings = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        const { limit = 5 } = req.query;

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        const recentRecordingsResponse = await this.dashboardService.getTrainerRecentRecordings(userId, Number(limit));

        if (!recentRecordingsResponse?.success) {
            logger.error("Trainer recent recordings could not be fetched");
            return res.status(recentRecordingsResponse.status).json(new asyncError(recentRecordingsResponse.status, recentRecordingsResponse.message, []));
        }

        return res.status(recentRecordingsResponse.status).json(new asyncResponse(recentRecordingsResponse.status, recentRecordingsResponse.message, recentRecordingsResponse.data));
    })

    // Get trainer's student progress
    getTrainerStudentProgress = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        const studentProgressResponse = await this.dashboardService.getTrainerStudentProgress(userId);

        if (!studentProgressResponse?.success) {
            logger.error("Trainer student progress could not be fetched");
            return res.status(studentProgressResponse.status).json(new asyncError(studentProgressResponse.status, studentProgressResponse.message, []));
        }

        return res.status(studentProgressResponse.status).json(new asyncResponse(studentProgressResponse.status, studentProgressResponse.message, studentProgressResponse.data));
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

    // Get trainer schedule
    getTrainerSchedule = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        const scheduleResponse = await this.dashboardService.getTrainerSchedule(userId);

        if (!scheduleResponse?.success) {
            logger.error("Failed to fetch trainer schedule");
            return res.status(scheduleResponse.status).json(new asyncError(scheduleResponse.status, scheduleResponse.message, []));
        }

        return res.status(scheduleResponse.status).json(new asyncResponse(scheduleResponse.status, scheduleResponse.message, scheduleResponse.data));
    })
}

export default new TrainerController();
