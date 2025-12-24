import { IAdminRepository } from "@/Types/repository.Types";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import Profile from "@/models/Profile/profile.model";
import bcrypt from "bcryptjs";


class AdminRepository implements IAdminRepository {

    createUser = async (first_name: string, last_name: string, email: string, phone: string, role: string, password: string) => {
        const hashedPassword = await bcrypt.hash(password, 10);

        const profile = await Profile.create({
            first_name,
            last_name,
            email,
            phone,
            role,
            password: hashedPassword
        })

        if (!profile) {
            logger.error("Profile could not be created");
            return new serviceResponse<null>(false, 400, "Profile could not be created", null);
        }

        return new serviceResponse<null>(true, 200, "User created successfully", null);
    }

    loginUser = async (email: string, password: string) => {

        const profile = await Profile.findOne({ email: email }).select("_id password");
        if (!profile) {
            logger.error("User not found");
            return new serviceResponse<null>(false, 404, "User not found", null);
        }

        if (!profile.password) {
            logger.error("User password not found");
            return new serviceResponse<null>(false, 401, "Invalid credentials", null);
        }

        const isPasswordCorrect = await bcrypt.compare(password, profile.password);

        if (!isPasswordCorrect) {
            logger.error("Invalid password");
            return new serviceResponse<null>(false, 401, "Invalid password", null);
        }

        return new serviceResponse<{ userId: string, email: string }>(true, 200, "User logged in successfully", {
            userId: profile._id.toString(),
            email: email as string
        });

    }

    // Get admin profile
    getAdminProfile = async (adminId: string) => {
        try {
            const admin = await Profile.findById(adminId)
                .select("-password -otp -otp_expiry");
            
            if (!admin) {
                logger.error("Admin not found");
                return new serviceResponse<null>(false, 404, "Admin not found", null);
            }

            if (admin.role !== "admin") {
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "User is not an admin", null);
            }

            return new serviceResponse<any>(true, 200, "Admin profile fetched successfully", admin);
        } catch (error) {
            logger.error(`Error fetching admin profile: ${error}`);
            return new serviceResponse<null>(false, 500, "Could not fetch admin profile", null);
        }
    }

    // Update admin profile
    updateAdminProfile = async (adminId: string, updateData: any) => {
        try {
            const admin = await Profile.findById(adminId);
            
            if (!admin) {
                logger.error("Admin not found");
                return new serviceResponse<null>(false, 404, "Admin not found", null);
            }

            if (admin.role !== "admin") {
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "User is not an admin", null);
            }

            // Only allow updating specific fields
            const allowedFields = ['first_name', 'last_name', 'phone'];
            const filteredUpdateData: any = {};
            
            for (const field of allowedFields) {
                if (updateData[field] !== undefined) {
                    filteredUpdateData[field] = updateData[field];
                }
            }

            const updatedAdmin = await Profile.findByIdAndUpdate(
                adminId, 
                filteredUpdateData, 
                { new: true, runValidators: true }
            ).select("-password -otp -otp_expiry");

            if (!updatedAdmin) {
                logger.error("Could not update admin profile");
                return new serviceResponse<null>(false, 400, "Could not update admin profile", null);
            }

            return new serviceResponse<any>(true, 200, "Admin profile updated successfully", updatedAdmin);
        } catch (error) {
            logger.error(`Error updating admin profile: ${error}`);
            return new serviceResponse<null>(false, 500, "Could not update admin profile", null);
        }
    }

    // Verify current password
    verifyCurrentPassword = async (adminId: string, currentPassword: string) => {
        try {
            const admin = await Profile.findById(adminId).select("password googleId");
            
            if (!admin) {
                logger.error("Admin not found");
                return new serviceResponse<null>(false, 404, "Admin not found", null);
            }

            // Check if admin has Google ID (logged in with Google)
            if (admin.googleId) {
                logger.error("Admin logged in with Google, cannot verify password");
                return new serviceResponse<null>(false, 400, "You logged in with Google, so you don't have a password to verify", null);
            }

            // Check if admin has a password
            if (!admin.password) {
                logger.error("Admin has no password set");
                return new serviceResponse<null>(false, 400, "No password set for this account", null);
            }

            // Verify the current password
            const isPasswordCorrect = await bcrypt.compare(currentPassword, admin.password);
            
            if (!isPasswordCorrect) {
                logger.error("Current password is incorrect");
                return new serviceResponse<null>(false, 401, "Current password is incorrect", null);
            }

            return new serviceResponse<{ verified: boolean }>(true, 200, "Current password verified successfully", { verified: true });
        } catch (error) {
            logger.error(`Error verifying current password: ${error}`);
            return new serviceResponse<null>(false, 500, "Could not verify current password", null);
        }
    }

    // Change password
    changePassword = async (adminId: string, newPassword: string) => {
        try {
            const admin = await Profile.findById(adminId).select("googleId");
            
            if (!admin) {
                logger.error("Admin not found");
                return new serviceResponse<null>(false, 404, "Admin not found", null);
            }

            // Check if admin has Google ID (logged in with Google)
            if (admin.googleId) {
                logger.error("Admin logged in with Google, cannot change password");
                return new serviceResponse<null>(false, 400, "You logged in with Google, so you cannot change your password", null);
            }

            // Hash the new password
            const hashedPassword = await bcrypt.hash(newPassword, 10);

            // Update the password
            const updatedAdmin = await Profile.findByIdAndUpdate(
                adminId,
                { password: hashedPassword },
                { new: true, runValidators: true }
            ).select("-password -otp -otp_expiry");

            if (!updatedAdmin) {
                logger.error("Could not update admin password");
                return new serviceResponse<null>(false, 400, "Could not update password", null);
            }

            return new serviceResponse<any>(true, 200, "Password changed successfully", updatedAdmin);
        } catch (error) {
            logger.error(`Error changing password: ${error}`);
            return new serviceResponse<null>(false, 500, "Could not change password", null);
        }
    }

}

export default AdminRepository;