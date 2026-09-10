import crypto from "crypto";
import CommonRepository from "@/repository/common/common.repository";
import logger from "@/utils/logger";
import {AuthTokens} from "@/utils/tokens";
import serviceResponse from "@/utils/serviceResponse";
import SendForgotPasswordOTPService from "@/services/Whatsapp/sendForgotPasswordOTP.service";

class CommonService{
    private repository:CommonRepository;

    constructor(repository:CommonRepository){
        this.repository = repository;
    }

    loginUserService = async(email:string,password:string)=>{
        const loginUserResponse = await this.repository.loginUser(email,password);
        if(!loginUserResponse?.success || !loginUserResponse.data){
            logger.error("User could not be logged in");
            return new serviceResponse<{accessToken:string}>(false,loginUserResponse.status,loginUserResponse.message,{accessToken:''});
        }
        const userData = loginUserResponse.data;
        const authtokens = new AuthTokens(userData as {userId:string,email:string})
        const accessToken = authtokens.generateAccessToken()

        if(!accessToken){
            logger.error("Token could not be generated");
            return new serviceResponse<{accessToken:string | boolean}>(false,401,"Token could not be generated",{accessToken:false});
        }
        return new serviceResponse<{accessToken:string|boolean,first_name:string,last_name:string,email:string,role:string,userId:string,phone:string}>(true,200,"User logged in successfully",{
            accessToken:accessToken,
            first_name:userData.first_name,
            last_name:userData.last_name,
            email:userData.email,
            role:userData.role,
            userId:userData.userId,
            phone:userData.phone
        })
    }

    getAllUsersService = async(afterId:string|undefined, userId:string)=>{
        const getAllUsersResponse = await this.repository.getAllUsers(afterId);
        if(!getAllUsersResponse?.success){
            logger.error("Users could not be fetched");
            return new serviceResponse(false,getAllUsersResponse.status,getAllUsersResponse.message,null);
        }
        return getAllUsersResponse;
    }

    forgotPasswordService = async(email:string, phone:string)=>{
        // Verify email and phone match
        const verifyResponse = await this.repository.verifyEmailAndPhone(email, phone);
        if(!verifyResponse?.success || !verifyResponse.data){
            logger.error("Email and phone verification failed");
            return new serviceResponse(false, verifyResponse.status, verifyResponse.message, null);
        }

        const userData = verifyResponse.data;

        // Check if user logged in with Google
        if(userData.googleId){
            logger.error("User logged in with Google. Forgot password not available for Google accounts");
            return new serviceResponse(false, 400, "Forgot password is not available for accounts that signed in with Google. Please use Google sign-in to access your account.", null);
        }

        // Check if user has a password (password-based account)
        if(!userData.hasPassword){
            logger.error("User does not have a password set");
            return new serviceResponse(false, 400, "No password found for this account. Please contact support.", null);
        }

        // Send OTP via WhatsApp
        const sendOTPResponse = await new SendForgotPasswordOTPService(email, phone, this.repository).sendOTP();
        
        if(!sendOTPResponse?.success){
            logger.error("Failed to send forgot password OTP");
            return new serviceResponse(false, sendOTPResponse.status, sendOTPResponse.message, null);
        }

        return new serviceResponse(true, 200, "Forgot password OTP sent successfully", {
            email: email,
            message: "OTP sent to your WhatsApp number"
        });
    }

    verifyForgotPasswordOtpService = async (email: string, otp: string) => {
        // Get OTP from database
        const getOtpResponse = await this.repository.getForgotPasswordOtp(email);
        if (!getOtpResponse?.success) {
            logger.error("OTP could not be fetched");
            return new serviceResponse(false, getOtpResponse.status, getOtpResponse.message, null);
        }

        // Check if OTP exists
        if (!getOtpResponse.data.otp) {
            logger.error("No OTP found for this user");
            return new serviceResponse(false, 400, "No OTP found. Please request a new OTP", null);
        }

        // Check if OTP matches
        if (getOtpResponse.data.otp !== otp) {
            logger.error("Invalid OTP");
            return new serviceResponse(false, 400, "Invalid OTP", null);
        }

        // Check if OTP has expired
        if (!getOtpResponse.data.otp_expiry || new Date(getOtpResponse.data.otp_expiry) < new Date()) {
            logger.error("OTP expired");
            return new serviceResponse(false, 400, "OTP has expired. Please request a new OTP", null);
        }

        // Clear OTP and expiry from database
        const clearOtpResponse = await this.repository.clearForgotPasswordOtp(email);
        if (!clearOtpResponse?.success) {
            logger.error("Failed to clear OTP");
            return new serviceResponse(false, clearOtpResponse.status, clearOtpResponse.message, null);
        }

        // Mint a short-lived, single-use proof. The client hands this back to
        // reset-password, which is what stops that endpoint being a takeover
        // primitive for anyone who knows an email address.
        const resetToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto.createHash("sha256").update(resetToken).digest("hex");
        const expiry = new Date(Date.now() + 15 * 60 * 1000);

        const storeResponse = await this.repository.storeResetToken(email, tokenHash, expiry);
        if (!storeResponse?.success) {
            logger.error("Reset token could not be stored");
            return new serviceResponse(false, 500, "Could not start the password reset. Please try again.", null);
        }

        return new serviceResponse(true, 200, "OTP verified successfully", {
            email: email,
            resetToken,
            message: "OTP verified successfully. You can now reset your password."
        });
    }

    /**
     * Resets a password.
     *
     * `resetToken` is REQUIRED: it is the single-use proof, minted by
     * verifyForgotPasswordOtpService, that the caller actually received the OTP.
     * Without it this endpoint accepted {email, password} from anyone.
     */
    resetPasswordService = async (email: string, newPassword: string, resetToken?: string) => {
        // Validate password length
        if (!newPassword || newPassword.length < 8) {
            logger.error("Password must be at least 8 characters long");
            return new serviceResponse(false, 400, "Password must be at least 8 characters long", null);
        }

        if (!resetToken) {
            logger.error("Password reset attempted without a reset token");
            return new serviceResponse(false, 400, "Verify the code sent to you before resetting your password", null);
        }

        const tokenHash = crypto.createHash("sha256").update(resetToken).digest("hex");
        const consumed = await this.repository.consumeResetToken(email, tokenHash);
        if (!consumed?.success) {
            return new serviceResponse(false, consumed.status, consumed.message, null);
        }

        // Reset password in database
        const resetPasswordResponse = await this.repository.resetPassword(email, newPassword);
        if (!resetPasswordResponse?.success) {
            logger.error("Failed to reset password");
            return new serviceResponse(false, resetPasswordResponse.status, resetPasswordResponse.message, null);
        }

        return new serviceResponse(true, 200, "Password reset successfully", {
            email: email,
            message: "Your password has been reset successfully. You can now sign in with your new password."
        });
    }
}

export default CommonService;