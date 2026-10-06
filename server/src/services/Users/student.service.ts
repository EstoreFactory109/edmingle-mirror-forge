import StudentRepository from "@/repository/Users/student.repository";
import logger from "@/utils/logger";
import {AuthTokens} from "@/utils/tokens";
import serviceResponse from "@/utils/serviceResponse";
import { IStudentExtraInfo } from "@/Types/Models.Types";
import SendOTPService from "@/services/Whatsapp/sendOTP.service";
import sendMsg91Otp from "@/services/Msg91/sendMsg91Otp.service";
import { env } from "@/config/configurations";
import { splitDialCode } from "@/services/Funnel/funnelCountryCodes";

class StudentService{
    private repository:StudentRepository;

    constructor(repository:StudentRepository){
        this.repository = repository;
    }

    createUserService = async(first_name:string,last_name:string,email:string,phone:string,role:string,password:string,pregnancy_stage:string,trimester?:string,createdByAdmin:boolean = false,due_date?:string,extraInfo?:IStudentExtraInfo)=>{
        return await this.repository.createUser(first_name,last_name,email,phone,role,password,pregnancy_stage,trimester,createdByAdmin,due_date,extraInfo);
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

    // Search students service
    searchStudentsService = async(searchQuery: string) => {
        const searchResponse = await this.repository.searchStudents(searchQuery);
        if(!searchResponse?.success){
            logger.error("Students search failed");
            return new serviceResponse(false, searchResponse?.status || 400, searchResponse?.message || "Search failed", null);
        }
        return searchResponse;
    }

    // Get student by ID service
    getStudentByIdService = async (studentId: string, userId: string) => {
        return await this.repository.getStudentById(studentId, userId);
    }


    /**
     * Verifies an OTP and issues a session.
     *
     * `purpose` guards against cross-flow replay: login, signup-verification and
     * forgot-password all write the SAME `otp` field on the profile, so without
     * it a password-reset code could be used to log in. Callers that predate the
     * purpose field pass nothing and are accepted, so a code issued before this
     * shipped still works.
     */
    verifyPhoneNumberService = async(email:string,otp:string,purpose?:string)=>{
        const getOTpResponse = await this.repository.getOtp(email);
        if(!getOTpResponse?.success){
            logger.error("OTP could not be fetched");
            return new serviceResponse(false,getOTpResponse.status,getOTpResponse.message,{accessToken:'',first_name:'',last_name:'',email:'',role:'',userId:''});
        }

        // A locked account refuses verification outright, so the per-account
        // guess budget cannot be bypassed by simply continuing to guess.
        const lockedUntil = getOTpResponse.data.otp_locked_until;
        if(lockedUntil && new Date(lockedUntil) > new Date()){
            logger.error(`OTP verification refused: ${email} is locked out`);
            return new serviceResponse(false,429,"Too many incorrect codes. Please request a new one in a few minutes.",{accessToken:'',first_name:'',last_name:'',email:'',role:'',userId:''});
        }

        if(!getOTpResponse.data.otp){
            return new serviceResponse(false,400,"No active code. Please request a new one.",{accessToken:'',first_name:'',last_name:'',email:'',role:'',userId:''});
        }

        const storedPurpose = getOTpResponse.data.otp_purpose;
        if(purpose && storedPurpose && storedPurpose !== purpose){
            logger.error(`OTP purpose mismatch for ${email}: issued for ${storedPurpose}, used for ${purpose}`);
            return new serviceResponse(false,400,"That code was issued for a different action. Please request a new one.",{accessToken:'',first_name:'',last_name:'',email:'',role:'',userId:''});
        }

        if(getOTpResponse.data.otp !== otp){
            logger.error("Invalid OTP");
            const attempt = await this.repository.registerFailedOtpAttempt(
                email, env.otpMaxAttempts, env.otpLockoutMinutes
            );
            if(attempt?.data?.locked){
                return new serviceResponse(false,429,"Too many incorrect codes. Please request a new one in a few minutes.",{accessToken:'',first_name:'',last_name:'',email:'',role:'',userId:''});
            }
            return new serviceResponse(false,400,"Invalid OTP",{accessToken:'',first_name:'',last_name:'',email:'',role:'',userId:''});
        }
        if(getOTpResponse.data.otp_expiry < new Date()){
            logger.error("OTP expired");
            return new serviceResponse(false,400,"OTP expired",{accessToken:'',first_name:'',last_name:'',email:'',role:'',userId:''});
        }

        const updateVerificationStatusResponse = await this.repository.updateVerificationStatus(email);
        if(!updateVerificationStatusResponse?.success){
            logger.error("Verification status could not be updated");
            return new serviceResponse(false,updateVerificationStatusResponse.status,updateVerificationStatusResponse.message,{accessToken:'',first_name:'',last_name:'',email:'',role:'',userId:''});
        }

        const authtokens = new AuthTokens({email:email,userId:updateVerificationStatusResponse.data._id});
        const accessToken = authtokens.generateAccessToken();
        if(!accessToken){
            logger.error("Token could not be generated");
            return new serviceResponse(false,401,"Token could not be generated",{accessToken:'',first_name:'',last_name:'',email:'',role:'',userId:''});
        }

        const dataToSend = {
            accessToken:accessToken,
            first_name:updateVerificationStatusResponse.data.first_name,
            last_name:updateVerificationStatusResponse.data.last_name,
            email:updateVerificationStatusResponse.data.email,
            role:updateVerificationStatusResponse.data.role,
            userId:updateVerificationStatusResponse.data._id,
            phone:updateVerificationStatusResponse.data.phone
        }
        return new serviceResponse(true,200,"Phone number verified successfully",dataToSend);
    }

    /**
     * An old account holds this number WITHOUT its dial code. Prove the new,
     * fully-qualified number is hers by sending the code TO it — never to the
     * +91 guess the old record implies.
     */
    startPhoneClaimService = async(profile:any,newPhone:string)=>{
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        await this.repository.startPhoneClaim(String(profile._id), newPhone, otp, new Date(Date.now() + 10 * 60 * 1000));
        const sent = await sendMsg91Otp(newPhone, otp, env.msg91WaOtpTemplate);
        if(!sent?.success){
            return new serviceResponse(false, 500, "Failed to send OTP", null);
        }
        logger.info(`Phone claim started for ${profile._id} -> ${newPhone}`);
        return new serviceResponse(true, 200, "OTP sent successfully", { phone: newPhone, claim: true });
    }

    /** null when there is no pending claim for this number. */
    private verifyPhoneClaim = async(newPhone:string,otp:string)=>{
        const empty = {accessToken:'',first_name:'',last_name:'',email:'',role:'',userId:''};
        const pending: any = await this.repository.findPendingClaim(newPhone);
        if(!pending) return null;

        if(pending.otp_locked_until && new Date(pending.otp_locked_until) > new Date()){
            return new serviceResponse(false,429,"Too many incorrect codes. Please request a new one in a few minutes.",empty);
        }
        if(!pending.otp || pending.otp !== otp){
            const attempt = await this.repository.registerFailedOtpAttempt(pending.email, env.otpMaxAttempts, env.otpLockoutMinutes);
            return attempt?.data?.locked
                ? new serviceResponse(false,429,"Too many incorrect codes. Please request a new one in a few minutes.",empty)
                : new serviceResponse(false,400,"Invalid OTP",empty);
        }
        if(pending.otp_expiry < new Date()){
            return new serviceResponse(false,400,"OTP expired",empty);
        }

        let profile: any;
        try {
            profile = await this.repository.completePhoneClaim(String(pending._id), newPhone);
        } catch (error: any) {
            if(error?.code === 11000){
                return new serviceResponse(false,409,"That number is already used by another account.",empty);
            }
            throw error;
        }
        if(!profile){
            return new serviceResponse(false,400,"No active code. Please request a new one.",empty);
        }
        logger.info(`Phone claim completed for ${profile._id}: number is now ${newPhone}`);

        const accessToken = new AuthTokens({email:profile.email,userId:profile._id}).generateAccessToken();
        if(!accessToken){
            return new serviceResponse(false,401,"Token could not be generated",empty);
        }
        return new serviceResponse(true,200,"Phone number verified successfully",{
            accessToken,
            first_name:profile.first_name,
            last_name:profile.last_name,
            email:profile.email,
            role:profile.role,
            userId:profile._id,
            phone:profile.phone
        });
    }

    /**
     * A number typed with its dial code is matched by the same rules as signup —
     * never by "last 10 digits", which could send the code to another country's
     * number. Only a bare number (older clients) keeps the last-10 fallback.
     */
    private findForOtpLogin = async(phone:string)=>{
        const split = splitDialCode(phone);
        if(!split) return { found: await this.repository.findByPhone(phone), split: null };
        const match = await this.repository.findSignupMatch(split.cc, split.national);
        const found = match.kind === "exists"
            ? new serviceResponse<any>(true, 200, "Account found", match.profile)
            : new serviceResponse<any>(false, 404, "No account found with this phone number", null);
        return { found, split, match };
    }

    // ----- Login with OTP -----
    // Send a login OTP to a user's WhatsApp, looked up by phone (any saved format).
    sendLoginOtpService = async(phone:string)=>{
        const { found, split, match } = await this.findForOtpLogin(phone);
        if(split && match?.kind === "claim"){
            return this.startPhoneClaimService(match.profile, `${split.cc}${split.national}`);
        }
        if(!found?.success){
            return new serviceResponse(false, found?.status || 404, found?.message || "No account found with this phone number", null);
        }
        const profile = found.data;
        // Reuse the signup OTP sender: generates + stores the OTP and sends it via the
        // auth WhatsApp template. profile.phone is the exact stored value (so updateOtp
        // matches) and is normalized for sending inside SendOTPService -> sendMsg91Otp.
        const sendResult = await new SendOTPService(profile.email, profile.phone, this.repository).sendOTP();
        if(!sendResult?.success){
            return new serviceResponse(false, sendResult?.status || 500, sendResult?.message || "Failed to send OTP", null);
        }
        // Return the matched phone so the verify step targets the same account. Never return the OTP.
        return new serviceResponse(true, 200, "OTP sent successfully", { phone: profile.phone });
    }

    // Verify a login OTP and issue an access token (reuses the OTP verification + token logic).
    verifyLoginOtpService = async(phone:string, otp:string)=>{
        const { found, split } = await this.findForOtpLogin(phone);
        if(split){
            const claimed = await this.verifyPhoneClaim(`${split.cc}${split.national}`, otp);
            if(claimed) return claimed;
        }
        if(!found?.success){
            return new serviceResponse(false, found?.status || 404, found?.message || "No account found with this phone number", null);
        }
        return await this.verifyPhoneNumberService(found.data.email, otp, "login");
    }

    // Get student profile service
    getStudentProfileService = async (studentId: string) => {
        return await this.repository.getStudentProfile(studentId);
    }

    // Update student profile service
    updateStudentProfileService = async (studentId: string, updateData: any) => {
        return await this.repository.updateStudentProfile(studentId, updateData);
    }

    // Get enrolled courses with batches service
    getEnrolledCoursesWithBatchesService = async (studentId: string) => {
        return await this.repository.getEnrolledCoursesWithBatches(studentId);
    }

    // Get student payment history service
    getStudentPaymentHistoryService = async (studentId: string) => {
        return await this.repository.getStudentPaymentHistory(studentId);
    }

    // Verify current password service
    verifyCurrentPasswordService = async (userId: string, currentPassword: string) => {
        const verifyPasswordResponse = await this.repository.verifyCurrentPassword(userId, currentPassword);
        if (!verifyPasswordResponse?.success) {
            logger.error("Password verification failed");
            return new serviceResponse<null>(false, verifyPasswordResponse?.status || 400, verifyPasswordResponse?.message || "Password verification failed", null);
        }
        return verifyPasswordResponse;
    }

    // Change password service
    changePasswordService = async (userId: string, newPassword: string) => {
        const changePasswordResponse = await this.repository.changePassword(userId, newPassword);
        if (!changePasswordResponse?.success) {
            logger.error("Password change failed");
            return new serviceResponse<null>(false, changePasswordResponse?.status || 400, changePasswordResponse?.message || "Password change failed", null);
        }
        return changePasswordResponse;
    }

    // Admin: reset a student's password by id.
    adminResetStudentPasswordService = async (studentId: string, newPassword: string) => {
        const response = await this.repository.adminSetPassword(studentId, newPassword);
        if (!response?.success) {
            logger.error("Admin password reset failed");
            return new serviceResponse<null>(false, response?.status || 400, response?.message || "Password reset failed", null);
        }
        return response;
    }

    // Delete student service
    deleteStudentService = async (studentId: string, userId: string) => {
        return await this.repository.deleteStudent(studentId, userId);
    }

    // Delete multiple students service
    deleteMultipleStudentsService = async (studentIds: string[], userId: string) => {
        return await this.repository.deleteMultipleStudents(studentIds, userId);
    }

}

export default StudentService;
