import { ICommonRepository } from "@/Types/repository.Types";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import Profile from "@/models/Profile/profile.model";
import bcrypt from "bcryptjs";

class CommonRepository implements ICommonRepository {

    loginUser = async (email: string, password: string) => {
        const profile = await Profile.findOne({ email: email }).select("_id password first_name last_name role phone");
        if (!profile) {
            logger.error("User not found");
            return new serviceResponse<null>(false, 404, "User not found", null);
        }

        // Check if password exists in profile
        if (!profile.password) {
            logger.error("Password not set for user");
            return new serviceResponse<null>(false, 401, "Invalid credentials", null);
        }

        const isPasswordCorrect = await bcrypt.compare(password, profile.password);

        if (!isPasswordCorrect) {
            logger.error("Invalid password");
            return new serviceResponse<null>(false, 401, "Invalid password", null);
        }

        return new serviceResponse<{ userId: string, email: string,first_name:string,last_name:string,role:string,phone:string }>(true, 200, "User logged in successfully", {
            userId: profile._id.toString(),
            email: email as string,
            first_name: profile.first_name,
            last_name: profile.last_name,
            role: profile.role,
            phone: profile.phone
        });
    }

    getAllUsers = async(afterId:string|undefined)=>{
        let getUsers;
        
        if(!afterId){
            getUsers = await Profile.find({role: {$ne: "admin"}}).sort({_id:-1}).limit(10);
        }else{
            getUsers = await Profile.find({_id:{$lt:afterId},role: {$ne: "admin"}}).sort({_id:-1}).limit(10);
        }
        
        if(!getUsers){
            logger.error("Users could not be fetched");
            return new serviceResponse<null>(false,404,"Users could not be fetched",null);
        }
        
        // Check if there are more users after the current batch
        let hasMore = false;
        if(getUsers.length === 10){
            const lastUserId = getUsers[getUsers.length - 1]._id;
            const moreUsers = await Profile.countDocuments({_id:{$lt:lastUserId},role: {$ne: "admin"}});
            hasMore = moreUsers > 0;
        }
        
        return new serviceResponse<{users:any[],hasMore:boolean}>(true,200,"Users fetched successfully",{
            users:getUsers,
            hasMore:hasMore
        });
    }

    getUserByEmail = async (email: string) => {
        const profile = await Profile.findOne({ email: email }).select("_id email phone first_name last_name googleId password");
        if (!profile) {
            logger.error("User not found");
            return new serviceResponse<null>(false, 404, "User not found", null);
        }
        return new serviceResponse<{userId: string, email: string, phone: string, first_name: string, last_name: string, googleId: string | null, hasPassword: boolean}>(true, 200, "User found", {
            userId: profile._id.toString(),
            email: profile.email,
            phone: profile.phone,
            first_name: profile.first_name,
            last_name: profile.last_name,
            googleId: profile.googleId || null,
            hasPassword: !!profile.password
        });
    }

    verifyEmailAndPhone = async (email: string, phone: string) => {
        try {
            const profile = await Profile.findOne({ email: email, phone: phone }).select("_id email phone googleId password");
            if (!profile) {
                logger.error("Email and phone number do not match");
                return new serviceResponse<null>(false, 400, "Email and phone number do not match", null);
            }
            return new serviceResponse<{userId: string, email: string, phone: string, googleId: string | null, hasPassword: boolean}>(true, 200, "Email and phone verified", {
                userId: profile._id.toString(),
                email: profile.email,
                phone: profile.phone,
                googleId: profile.googleId || null,
                hasPassword: !!profile.password
            });
        } catch (error) {
            logger.error("Failed to verify email and phone");
            return new serviceResponse<null>(false, 500, "Failed to verify email and phone", null);
        }
    }

    updateForgotPasswordOtp = async (email: string, otp: string, otpExpiry: Date) => {
        try {
            const profile = await Profile.findOneAndUpdate(
                { email: email },
                { $set: { otp: otp, otp_expiry: otpExpiry } },
                { new: true }
            );
            if (!profile) {
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            return new serviceResponse<any>(true, 200, "Forgot password OTP updated successfully", profile);
        } catch (error) {
            logger.error("Failed to update forgot password OTP");
            return new serviceResponse<null>(false, 500, "Failed to update forgot password OTP", null);
        }
    }

    getForgotPasswordOtp = async (email: string) => {
        try {
            const profile = await Profile.findOne({ email: email }).select("otp otp_expiry");
            if (!profile) {
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            return new serviceResponse<any>(true, 200, "OTP fetched successfully", {
                otp: profile.otp,
                otp_expiry: profile.otp_expiry
            });
        } catch (error) {
            logger.error("Failed to get forgot password OTP");
            return new serviceResponse<null>(false, 500, "Failed to get forgot password OTP", null);
        }
    }

    clearForgotPasswordOtp = async (email: string) => {
        try {
            const profile = await Profile.findOneAndUpdate(
                { email: email },
                { $set: { otp: null, otp_expiry: null } },
                { new: true }
            );
            if (!profile) {
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            return new serviceResponse<any>(true, 200, "Forgot password OTP cleared successfully", profile);
        } catch (error) {
            logger.error("Failed to clear forgot password OTP");
            return new serviceResponse<null>(false, 500, "Failed to clear forgot password OTP", null);
        }
    }

    /**
     * Stores the hash of a freshly minted reset token. Called only after a
     * forgot-password OTP has actually been verified.
     */
    storeResetToken = async (email: string, tokenHash: string, expiry: Date) => {
        const profile = await Profile.findOneAndUpdate(
            { email: email },
            { $set: { reset_token_hash: tokenHash, reset_token_expiry: expiry } },
            { new: true }
        );
        if (!profile) {
            logger.error("Profile not found");
            return new serviceResponse<null>(false, 404, "Profile not found", null);
        }
        return new serviceResponse<any>(true, 200, "Reset token stored", profile);
    }

    /**
     * Consumes a reset token: verifies the hash and expiry, then clears it in the
     * SAME atomic update so it cannot be replayed.
     */
    consumeResetToken = async (email: string, tokenHash: string) => {
        const profile = await Profile.findOneAndUpdate(
            {
                email: email,
                reset_token_hash: tokenHash,
                reset_token_expiry: { $gt: new Date() }
            },
            { $set: { reset_token_hash: null, reset_token_expiry: null } },
            { new: true }
        );
        if (!profile) {
            logger.error(`Reset token rejected for ${email}`);
            return new serviceResponse<null>(false, 400, "This reset link has expired. Please request a new code.", null);
        }
        return new serviceResponse<any>(true, 200, "Reset token consumed", profile);
    }

    resetPassword = async (email: string, newPassword: string) => {
        try {
            // Find user by email
            const profile = await Profile.findOne({ email: email }).select("_id googleId password");
            if (!profile) {
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }

            // Check if user logged in with Google
            if (profile.googleId) {
                logger.error("User logged in with Google, password reset not allowed");
                return new serviceResponse<null>(false, 400, "Password reset is not available for accounts that signed in with Google. Please use Google sign-in to access your account.", null);
            }

            // Hash the new password
            const hashedPassword = await bcrypt.hash(newPassword, 10);

            // Update the password and clear OTP data
            const updatedProfile = await Profile.findOneAndUpdate(
                { email: email },
                { 
                    $set: { 
                        password: hashedPassword,
                        otp: null,
                        otp_expiry: null
                    } 
                },
                { new: true, runValidators: true }
            ).select("-password -otp -otp_expiry");

            if (!updatedProfile) {
                logger.error("Failed to reset password");
                return new serviceResponse<null>(false, 500, "Failed to reset password", null);
            }

            return new serviceResponse<any>(true, 200, "Password reset successfully", {
                email: email,
                message: "Your password has been reset successfully"
            });
        } catch (error) {
            logger.error("Failed to reset password: " + error);
            return new serviceResponse<null>(false, 500, "Failed to reset password", null);
        }
    }
}

export default CommonRepository;