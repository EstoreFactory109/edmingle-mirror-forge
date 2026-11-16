import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import {Request,Response} from "express";
import StudentService from "@/services/Users/student.service";
import StudentRepository from "@/repository/Users/student.repository";
import logger from "@/utils/logger";
import "@/Types/requests.d";
import { NextTokens } from "@/utils/tokens";
import SendOTPService from "@/services/Whatsapp/sendOTP.service";
import FunnelRegisterRepository from "@/repository/Users/funnelRegister.repository";
import FunnelRegisterService from "@/services/Funnel/funnelRegister.service";
import { isValidFunnelPhone } from "@/services/Funnel/funnelCountryCodes";
import { clientIpFrom } from "@/services/Tracking/metaCapi.service";

class StudentController{
    private repository = new StudentRepository();
    private service = new StudentService(this.repository);
    private funnelRepository = new FunnelRegisterRepository();
    private funnelService = new FunnelRegisterService(this.funnelRepository, this.repository);
   

    createUser = asyncHandler(async (req:Request,res:Response):Promise<Response>=>{
        const {first_name,last_name,email,role,password,pregnancy_stage,trimester,due_date,address,pincode,medical_conditions,work_profession,current_pregnancy_week,country_code}:{first_name:string,last_name:string,email:string,role:string,password:string,pregnancy_stage:string,trimester?:string,due_date?:string,address?:string,pincode?:string,medical_conditions?:string,work_profession?:string,current_pregnancy_week?:number,country_code?:string} = req.body;
        let phone: string = req.body.phone;
        const extraInfo = { address, pincode, medical_conditions, work_profession, current_pregnancy_week };
        if(!first_name || !last_name || !email || !phone || !role || !password){
            logger.error("All fields are required");
            return res.status(400).json(new asyncError(400,"All fields are required",[]));
        }
        // The signup form sends the dial code separately; store it in front of the
        // number so it is never mistaken for an Indian one. Callers that send no
        // country_code (admin tools) keep the old behaviour.
        let dial: { cc: string; national: string } | null = null;
        if(country_code !== undefined){
            const cc = String(country_code).replace(/\D/g, "");
            const national = String(phone).replace(/\D/g, "");
            if(!isValidFunnelPhone(cc, national)){
                return res.status(400).json(new asyncError(400,"Please enter a valid WhatsApp number for the selected country",[]));
            }
            dial = { cc, national };
            phone = `${cc}${national}`;
        }
        // Enforce the minimum password length on the plaintext. The schema's
        // minlength runs against the bcrypt HASH (always 60 chars), so it never
        // actually rejects a short password — this check is the real guard and
        // matches the 8-char minimum enforced by the signup form.
        if(password.length < 8){
            logger.error("Password must be at least 8 characters long");
            return res.status(400).json(new asyncError(400,"Password must be at least 8 characters long",[]));
        }
        // Validate trimester if pregnancy_stage is "Pregnant"
        if(pregnancy_stage === "Pregnant" && !trimester){
            logger.error("Trimester is required when pregnancy stage is Pregnant");
            return res.status(400).json(new asyncError(400,"Trimester is required when pregnancy stage is Pregnant",[]));
        }
        
        // Check if user is being created by an admin (req.User will be set if authenticated)
        const createdByAdmin = req.User?.role === 'admin';

        // Same person, different format. With a dial code the rules are in
        // findSignupMatch; without one (older clients) the full number is tried
        // first, then the last 10 digits.
        if(!createdByAdmin){
            const exists = () => res.status(409).json(new asyncError(409,"An account with this WhatsApp number already exists. Please log in to your account.",[]));
            if(dial){
                const match = await this.repository.findSignupMatch(dial.cc, dial.national);
                if(match.kind === "exists") return exists();
                if(match.kind === "claim"){
                    // No new account: the old one keeps her history, and the code
                    // goes to the number she just typed, not the +91 guess.
                    const claim = await this.service.startPhoneClaimService(match.profile, phone);
                    if(!claim.success){
                        return res.status(claim.status).json(new asyncError(claim.status,claim.message,[]));
                    }
                    return res.status(200).json(new asyncResponse(200,"This WhatsApp number is linked to an existing account. We sent a code to confirm it is yours.",{ claimRequired: true, phone }));
                }
            } else if((await this.repository.findByPhone(phone))?.success){
                return exists();
            }
        }

        const createUserResponse = await this.service.createUserService(first_name,last_name,email,phone,role,password,pregnancy_stage,trimester,createdByAdmin,due_date,extraInfo);
        if(!createUserResponse?.success){
            logger.error("Student could not be created");
            return res.status(createUserResponse.status).json(new asyncError(createUserResponse.status,createUserResponse.message,[]));
        }
        
        // Only send OTP if not created by admin (admin-created users are pre-verified)
        if (!createdByAdmin) {
            const sendOTPResponse = await new SendOTPService(email,phone,this.repository).sendOTP();
            if(!sendOTPResponse?.success){
                logger.error("OTP could not be sent");
                return res.status(sendOTPResponse.status).json(new asyncError(sendOTPResponse.status,sendOTPResponse.message,[]));
            }
            return res.status(createUserResponse.status).json(new asyncResponse(createUserResponse.status,"User created successfully. verify your phone number to login",createUserResponse.data));
        }
        
        // For admin-created users, return success without OTP requirement
        return res.status(createUserResponse.status).json(new asyncResponse(createUserResponse.status,"User created successfully",createUserResponse.data));
    })

    verifyPhoneNumber = asyncHandler(async (req:Request,res:Response):Promise<Response>=>{
        const {email,phone,otp}:{email:string,phone:string,otp:string} = req.body;
        if(!email || !phone || !otp){
            logger.error("All fields are required");
            return res.status(400).json(new asyncError(400,"All fields are required",[]));
        }

        const verifyPhoneNumberResponse = await this.service.verifyPhoneNumberService(email,otp);
        if(!verifyPhoneNumberResponse?.success){
            logger.error("Phone number could not be verified");
            return res.status(verifyPhoneNumberResponse.status).json(new asyncError(verifyPhoneNumberResponse.status,verifyPhoneNumberResponse.message,[]));
        }

        if(!verifyPhoneNumberResponse.data?.accessToken){
            logger.error("Token could not be generated");
            return res.status(401).json(new asyncError(401,"Token could not be generated",[]));
        }

        

        const options = {
            httpOnly:true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax' as const,
            // 30 days — match the JWT's 30d lifetime so this isn't a session
            // cookie that expires before the token does (which surfaced as
            // "Invalid or expired token" for returning users at payment).
            maxAge: 30 * 24 * 60 * 60 * 1000
        }

        const dataToSend = {
            accessToken:verifyPhoneNumberResponse.data.accessToken,
            first_name:verifyPhoneNumberResponse.data.first_name,
            last_name:verifyPhoneNumberResponse.data.last_name,
            email:verifyPhoneNumberResponse.data.email,
            role:verifyPhoneNumberResponse.data.role,
            userId:verifyPhoneNumberResponse.data.userId,
            phone:verifyPhoneNumberResponse.data.phone
        }
        return res.status(verifyPhoneNumberResponse.status)
        .cookie("accessToken",dataToSend.accessToken,options)
        .json(new asyncResponse(verifyPhoneNumberResponse.status,verifyPhoneNumberResponse.message,dataToSend));
    })

    resendOTP = asyncHandler(async (req:Request,res:Response):Promise<Response>=>{
        const {email,phone}:{email:string,phone:string} = req.body;
        if(!email || !phone){
            logger.error("Email and phone are required");
            return res.status(400).json(new asyncError(400,"Email and phone are required",[]));
        }

        const sendOTPResponse = await new SendOTPService(email,phone,this.repository).sendOTP();
        if(!sendOTPResponse?.success){
            logger.error("OTP could not be sent");
            return res.status(sendOTPResponse.status).json(new asyncError(sendOTPResponse.status,sendOTPResponse.message,[]));
        }
        // The OTP is deliberately NOT returned. The service still hands it back
        // internally (the send path needs it), but echoing it to the caller made
        // this endpoint a complete authentication bypass for anyone who knew an
        // email and phone number — no WhatsApp access required.
        return res.status(sendOTPResponse.status).json(new asyncResponse(sendOTPResponse.status,"OTP sent successfully",null));
    })

    // ----- Login with OTP -----
    sendLoginOtp = asyncHandler(async (req:Request,res:Response):Promise<Response>=>{
        const {phone}:{phone:string} = req.body;
        if(!phone){
            logger.error("Phone number is required");
            return res.status(400).json(new asyncError(400,"Phone number is required",[]));
        }
        const sendResponse = await this.service.sendLoginOtpService(phone);
        if(!sendResponse?.success){
            logger.error("Login OTP could not be sent");
            return res.status(sendResponse.status).json(new asyncError(sendResponse.status,sendResponse.message,[]));
        }
        return res.status(sendResponse.status).json(new asyncResponse(sendResponse.status,"OTP sent successfully",sendResponse.data));
    })

    verifyLoginOtp = asyncHandler(async (req:Request,res:Response):Promise<Response>=>{
        const {phone,otp}:{phone:string,otp:string} = req.body;
        if(!phone || !otp){
            logger.error("Phone and OTP are required");
            return res.status(400).json(new asyncError(400,"Phone and OTP are required",[]));
        }
        const verifyResponse = await this.service.verifyLoginOtpService(phone,otp);
        if(!verifyResponse?.success){
            logger.error("Login OTP could not be verified");
            return res.status(verifyResponse.status).json(new asyncError(verifyResponse.status,verifyResponse.message,[]));
        }
        const verifiedData: any = verifyResponse.data;
        if(!verifiedData?.accessToken){
            logger.error("Token could not be generated");
            return res.status(401).json(new asyncError(401,"Token could not be generated",[]));
        }
        const options = {
            httpOnly:true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax' as const,
            // 30 days — match the JWT's 30d lifetime so this isn't a session
            // cookie that expires before the token does (which surfaced as
            // "Invalid or expired token" for returning users at payment).
            maxAge: 30 * 24 * 60 * 60 * 1000
        }
        const dataToSend = {
            accessToken:verifiedData.accessToken,
            first_name:verifiedData.first_name,
            last_name:verifiedData.last_name,
            email:verifiedData.email,
            role:verifiedData.role,
            userId:verifiedData.userId,
            phone:verifiedData.phone
        }
        return res.status(verifyResponse.status)
            .cookie("accessToken",dataToSend.accessToken,options)
            .json(new asyncResponse(verifyResponse.status,"Logged in successfully",dataToSend));
    })

    updatePhoneNumber = asyncHandler(async (req:Request,res:Response):Promise<Response>=>{
        const {email,phone}:{email:string,phone:string} = req.body;
        if(!email || !phone){
            logger.error("Email and phone are required");
            return res.status(400).json(new asyncError(400,"Email and phone are required",[]));
        }

        const updatePhoneResponse = await this.repository.updatePhoneNumber(email,phone);
        if(!updatePhoneResponse?.success){
            logger.error("Phone number could not be updated");
            return res.status(updatePhoneResponse.status).json(new asyncError(updatePhoneResponse.status,updatePhoneResponse.message,[]));
        }
        return res.status(updatePhoneResponse.status).json(new asyncResponse(updatePhoneResponse.status,"Phone number updated successfully",updatePhoneResponse.data));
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
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax' as const,
            // 30 days — match the JWT's 30d lifetime so this isn't a session
            // cookie that expires before the token does (which surfaced as
            // "Invalid or expired token" for returning users at payment).
            maxAge: 30 * 24 * 60 * 60 * 1000
        }
        return res.status(loginUserResponse.status)
        .cookie("accessToken",loginUserResponse.data.accessToken,options)
        .json(new asyncResponse(loginUserResponse.status,loginUserResponse.message,loginUserResponse.data));
    })

    /**
     * POST /api/student/funnel-register  (public)
     *
     * Registers a visitor from a marketing funnel using only a name and a
     * WhatsApp number, and logs them straight in — but only when the number is
     * new. See funnelRegister.service for why a known number never gets a
     * session here.
     */
    funnelRegister = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const {name,phone,country_code,funnel_slug,funnel_id,answers,utm,referrer,attribution} = req.body;

        const registerResponse = await this.funnelService.registerFromFunnelService(
            {name,phone,country_code,funnel_slug,funnel_id,answers,utm,referrer,attribution},
            {ip: req.ip, userAgent: req.get("user-agent") ?? "", clientIp: clientIpFrom(req.headers, req.ip)},
            req.User?.userId ?? null
        );

        if(!registerResponse?.success){
            logger.error("Funnel registration failed");
            return res.status(registerResponse.status).json(new asyncError(registerResponse.status,registerResponse.message,[]));
        }

        const data = registerResponse.data as Record<string, unknown>;

        // The known-phone branch issues no session: she is told to log in to the app instead.
        if(data?.existingAccount){
            return res.status(registerResponse.status).json(new asyncResponse(registerResponse.status,registerResponse.message,data));
        }

        const options = {
            httpOnly:true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax' as const,
            // 30 days — match the JWT's 30d lifetime so this isn't a session
            // cookie that expires before the token does.
            maxAge: 30 * 24 * 60 * 60 * 1000
        }
        return res.status(registerResponse.status)
        .cookie("accessToken",data.accessToken as string,options)
        .json(new asyncResponse(registerResponse.status,registerResponse.message,data));
    })

    /**
     * POST /api/student/funnel-profile  (authenticated)
     *
     * The thank-you screen's courier address, plus an optional real email.
     * Separate from mandatory-info/update, which would wipe the pregnancy fields
     * the quiz derived — see updateFunnelProfile for the detail.
     */
    /**
     * POST /api/student/funnel-phone-otp  (authenticated)
     *
     * Sends a WhatsApp code to the number the customer wants to be reached
     * on, which may differ from the one they signed up with. Authenticated so
     * the target account comes from the token, never from the body.
     */
    funnelPhoneOtp = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const userId = req.User?.userId;
        if(!userId){
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }

        const {phone,country_code} = req.body;
        const result = await this.funnelService.startPhoneVerificationService(userId,phone,country_code);
        if(!result?.success){
            return res.status(result.status).json(new asyncError(result.status,result.message,[]));
        }
        return res.status(result.status).json(new asyncResponse(result.status,result.message,result.data));
    })

    /**
     * POST /api/student/funnel-phone-verify  (authenticated)
     *
     * Confirms the code, marks the phone verified and — if the customer
     * entered a different number — moves the account to it.
     */
    funnelPhoneVerify = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const userId = req.User?.userId;
        if(!userId){
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }

        const result = await this.funnelService.confirmPhoneVerificationService(userId,req.body?.otp);
        if(!result?.success){
            return res.status(result.status).json(new asyncError(result.status,result.message,[]));
        }
        return res.status(result.status).json(new asyncResponse(result.status,result.message,result.data));
    })

    funnelProfile = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const userId = req.User?.userId;
        if(!userId){
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }

        const {address,city,pincode,medical_conditions,email} = req.body;
        const updateResponse = await this.funnelService.updateFunnelProfileService(userId,{address,city,pincode,medical_conditions,email});

        if(!updateResponse?.success){
            return res.status(updateResponse.status).json(new asyncError(updateResponse.status,updateResponse.message,[]));
        }

        const data = updateResponse.data as Record<string, unknown>;

        // Replacing the synthetic email changes the JWT's subject, so the old
        // token would silently start 404ing. Re-issue the cookie in the same
        // response rather than leaving the client on a dead session.
        if(data?.accessToken){
            const options = {
                httpOnly:true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax' as const,
                maxAge: 30 * 24 * 60 * 60 * 1000
            }
            return res.status(updateResponse.status)
            .cookie("accessToken",data.accessToken as string,options)
            .json(new asyncResponse(updateResponse.status,updateResponse.message,data));
        }

        return res.status(updateResponse.status).json(new asyncResponse(updateResponse.status,updateResponse.message,data));
    })

    logoutUser = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const userDetails = req.User;
        
        if (!userDetails) {
            logger.error("Student not authenticated");
            return res.status(401).json(new asyncError(401, "Student not authenticated", []));
        }
        
        // Clear the access token cookie. Flags must match how it was set
        // (see login/verify) so the browser actually clears it.
        const options = {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax' as const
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

    // Search students by name, email, or phone
    searchStudents = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }

        const searchQuery = req.query.q as string;
        if(!searchQuery || searchQuery.trim().length === 0){
            logger.error("Search query is required");
            return res.status(400).json(new asyncError(400,"Search query is required",[]));
        }

        const searchStudentsResponse = await this.service.searchStudentsService(searchQuery);
        if(!searchStudentsResponse?.success){
            logger.error("Students search failed");
            return res.status(searchStudentsResponse.status).json(new asyncError(searchStudentsResponse.status,searchStudentsResponse.message,[]));
        }

        return res.status(searchStudentsResponse.status).json(new asyncResponse(
            searchStudentsResponse.status,
            searchStudentsResponse.message,
            searchStudentsResponse.data
        ));
    })

    // Get student by ID
    getStudentById = asyncHandler(async (req: Request, res: Response) => {
        const { id } = req.params;
        const userId = req.User?.userId;

        if (!id) {
            logger.error("Student ID not provided");
            return res.status(400).json(new asyncError(400, "Student ID is required", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        const getStudentResponse = await this.service.getStudentByIdService(id, userId);
        if (!getStudentResponse?.success) {
            logger.error("Student could not be fetched");
            return res.status(getStudentResponse?.status || 500).json(new asyncError(getStudentResponse?.status || 500, getStudentResponse?.message || "Internal server error", []));
        }

        return res.status(getStudentResponse.status).json(new asyncResponse(getStudentResponse.status, getStudentResponse.message, getStudentResponse.data));
    })

    // Get student profile
    getStudentProfile = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        console.log("userId in getStudentProfile:", userId);
        if (!userId) {
            logger.error("User not authenticated in getStudentProfile");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        logger.info(`Fetching profile for student: ${userId}`);
        const getStudentProfileResponse = await this.service.getStudentProfileService(userId);
        
        if (!getStudentProfileResponse?.success) {
            logger.error(`Failed to fetch student profile: ${getStudentProfileResponse.message}`);
            return res.status(getStudentProfileResponse.status).json(new asyncError(getStudentProfileResponse.status, getStudentProfileResponse.message, []));
        }

        logger.info(`Successfully fetched student profile for: ${userId}`);
        return res.status(getStudentProfileResponse.status).json(new asyncResponse(getStudentProfileResponse.status, getStudentProfileResponse.message, getStudentProfileResponse.data));
    });

    // Update student profile
    updateStudentProfile = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        const updateData = req.body;
        
        if (!userId) {
            logger.error("User not authenticated in updateStudentProfile");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        // Remove sensitive fields that shouldn't be updated through this endpoint
        const { password, otp, otp_expiry, role, googleId, ...allowedUpdateData } = updateData;

        logger.info(`Updating profile for student: ${userId}`);
        const updateStudentProfileResponse = await this.service.updateStudentProfileService(userId, allowedUpdateData);
        
        if (!updateStudentProfileResponse?.success) {
            logger.error(`Failed to update student profile: ${updateStudentProfileResponse.message}`);
            return res.status(updateStudentProfileResponse.status).json(new asyncError(updateStudentProfileResponse.status, updateStudentProfileResponse.message, []));
        }

        logger.info(`Successfully updated student profile for: ${userId}`);
        return res.status(updateStudentProfileResponse.status).json(new asyncResponse(updateStudentProfileResponse.status, updateStudentProfileResponse.message, updateStudentProfileResponse.data));
    });

    // Admin: update any student's details by id (e.g. completing/adding a
    // learner's profile on their behalf). Restricted to admins so a student
    // cannot edit another student through this route. Reuses the same update
    // service as the student's own profile edit.
    updateStudentById = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.params;
        const requesterRole = req.User?.role;

        if (!id) {
            logger.error("Student ID not provided in updateStudentById");
            return res.status(400).json(new asyncError(400, "Student ID is required", []));
        }
        if (requesterRole !== 'admin') {
            logger.error(`Non-admin role '${requesterRole}' attempted to update student ${id}`);
            return res.status(403).json(new asyncError(403, "Only admins can update another user's details", []));
        }

        // Never allow these to be changed through this endpoint.
        const { password, otp, otp_expiry, role, googleId, email, _id, ...allowedUpdateData } = req.body;

        logger.info(`Admin updating profile for student: ${id}`);
        const updateResponse = await this.service.updateStudentProfileService(id, allowedUpdateData);
        if (!updateResponse?.success) {
            logger.error(`Admin failed to update student ${id}: ${updateResponse?.message}`);
            return res.status(updateResponse.status).json(new asyncError(updateResponse.status, updateResponse.message, []));
        }
        return res.status(updateResponse.status).json(new asyncResponse(updateResponse.status, updateResponse.message, updateResponse.data));
    });

    // Admin: reset a student's password by id. Admin-only.
    adminResetStudentPassword = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { id } = req.params;
        const { newPassword } = req.body as { newPassword?: string };
        const requesterRole = req.User?.role;

        if (requesterRole !== 'admin') {
            logger.error(`Non-admin role '${requesterRole}' attempted to reset password for student ${id}`);
            return res.status(403).json(new asyncError(403, "Only admins can reset another user's password", []));
        }
        if (!id) {
            return res.status(400).json(new asyncError(400, "Student ID is required", []));
        }
        if (!newPassword) {
            return res.status(400).json(new asyncError(400, "New password is required", []));
        }

        logger.info(`Admin resetting password for student: ${id}`);
        const response = await this.service.adminResetStudentPasswordService(id, newPassword);
        if (!response?.success) {
            return res.status(response.status).json(new asyncError(response.status, response.message, []));
        }
        return res.status(response.status).json(new asyncResponse(response.status, response.message, response.data));
    });

    // Get enrolled courses with batches
    getEnrolledCoursesWithBatches = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        
        if (!userId) {
            logger.error("User not authenticated in getEnrolledCoursesWithBatches");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        logger.info(`Fetching enrolled courses with batches for student: ${userId}`);
        const getEnrolledCoursesResponse = await this.service.getEnrolledCoursesWithBatchesService(userId);
        
        if (!getEnrolledCoursesResponse?.success) {
            logger.error(`Failed to fetch enrolled courses: ${getEnrolledCoursesResponse.message}`);
            return res.status(getEnrolledCoursesResponse.status).json(new asyncError(getEnrolledCoursesResponse.status, getEnrolledCoursesResponse.message, []));
        }

        logger.info(`Successfully fetched enrolled courses for student: ${userId}`);
        return res.status(getEnrolledCoursesResponse.status).json(new asyncResponse(getEnrolledCoursesResponse.status, getEnrolledCoursesResponse.message, getEnrolledCoursesResponse.data));
    });

    // Get student payment history
    getStudentPaymentHistory = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userId = req.User?.userId;
        
        if (!userId) {
            logger.error("User not authenticated in getStudentPaymentHistory");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        logger.info(`Fetching payment history for student: ${userId}`);
        const getPaymentHistoryResponse = await this.service.getStudentPaymentHistoryService(userId);
        
        if (!getPaymentHistoryResponse?.success) {
            logger.error(`Failed to fetch payment history: ${getPaymentHistoryResponse.message}`);
            return res.status(getPaymentHistoryResponse.status).json(new asyncError(getPaymentHistoryResponse.status, getPaymentHistoryResponse.message, []));
        }

        logger.info(`Successfully fetched payment history for student: ${userId}`);
        return res.status(getPaymentHistoryResponse.status).json(new asyncResponse(getPaymentHistoryResponse.status, getPaymentHistoryResponse.message, getPaymentHistoryResponse.data));
    });

    // Verify current password controller
    verifyCurrentPassword = asyncHandler(async (req: Request, res: Response) => {
        const { currentPassword } = req.body;
        const userId = req.User?.userId;

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!currentPassword) {
            logger.error("Current password is required");
            return res.status(400).json(new asyncError(400, "Current password is required", []));
        }

        logger.info(`Verifying current password for user: ${userId}`);
        const verifyPasswordResponse = await this.service.verifyCurrentPasswordService(userId, currentPassword);
        
        if (!verifyPasswordResponse?.success) {
            logger.error(`Password verification failed: ${verifyPasswordResponse.message}`);
            return res.status(verifyPasswordResponse.status).json(new asyncError(verifyPasswordResponse.status, verifyPasswordResponse.message, []));
        }

        logger.info(`Successfully verified current password for user: ${userId}`);
        return res.status(verifyPasswordResponse.status).json(new asyncResponse(verifyPasswordResponse.status, verifyPasswordResponse.message, verifyPasswordResponse.data));
    });

    // Change password controller
    changePassword = asyncHandler(async (req: Request, res: Response) => {
        const { newPassword } = req.body;
        const userId = req.User?.userId;

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        if (!newPassword) {
            logger.error("New password is required");
            return res.status(400).json(new asyncError(400, "New password is required", []));
        }

        if (newPassword.length < 8) {
            logger.error("Password must be at least 8 characters long");
            return res.status(400).json(new asyncError(400, "Password must be at least 8 characters long", []));
        }

        logger.info(`Changing password for user: ${userId}`);
        const changePasswordResponse = await this.service.changePasswordService(userId, newPassword);
        
        if (!changePasswordResponse?.success) {
            logger.error(`Password change failed: ${changePasswordResponse.message}`);
            return res.status(changePasswordResponse.status).json(new asyncError(changePasswordResponse.status, changePasswordResponse.message, []));
        }

        logger.info(`Successfully changed password for user: ${userId}`);
        return res.status(changePasswordResponse.status).json(new asyncResponse(changePasswordResponse.status, changePasswordResponse.message, changePasswordResponse.data));
    });

    // Delete student by ID
    deleteStudent = asyncHandler(async (req: Request, res: Response) => {
        const { id } = req.params;
        const userId = req.User?.userId;

        if (!id) {
            logger.error("Student ID not provided");
            return res.status(400).json(new asyncError(400, "Student ID is required", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        const deleteResponse = await this.service.deleteStudentService(id, userId);
        if (!deleteResponse?.success) {
            logger.error("Student could not be deleted");
            return res.status(deleteResponse?.status || 500).json(new asyncError(deleteResponse?.status || 500, deleteResponse?.message || "Internal server error", []));
        }

        return res.status(deleteResponse.status).json(new asyncResponse(deleteResponse.status, deleteResponse.message, deleteResponse.data));
    });

    // Delete multiple students
    deleteMultipleStudents = asyncHandler(async (req: Request, res: Response) => {
        const { studentIds } = req.body;
        const userId = req.User?.userId;

        if (!studentIds || !Array.isArray(studentIds) || studentIds.length === 0) {
            logger.error("Student IDs not provided");
            return res.status(400).json(new asyncError(400, "Student IDs array is required", []));
        }

        if (!userId) {
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401, "User not authenticated", []));
        }

        const deleteResponse = await this.service.deleteMultipleStudentsService(studentIds, userId);
        if (!deleteResponse?.success) {
            logger.error("Students could not be deleted");
            return res.status(deleteResponse?.status || 500).json(new asyncError(deleteResponse?.status || 500, deleteResponse?.message || "Internal server error", []));
        }

        return res.status(deleteResponse.status).json(new asyncResponse(deleteResponse.status, deleteResponse.message, deleteResponse.data));
    });
}

export default new StudentController();
