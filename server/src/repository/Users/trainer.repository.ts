import { ITrainerRepository } from "@/Types/repository.Types";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import Profile from "@/models/Profile/profile.model";
import Course from "@/models/Courses/course.model";
import Batch from "@/models/Courses/batches.model";
import bcrypt from "bcryptjs";
import { IUser, ICourse, IBatch } from "@/Types/Models.Types";


class TrainerRepository implements ITrainerRepository {

    createUser = async (userId: string,first_name: string, last_name: string, email: string, phone: string, role: string, password: string) => {

        const checkProfile = await Profile.findById(userId).select("role");
        if(!checkProfile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false, 404, "Profile not found", null);
        }

        if(checkProfile.role !== "admin"){
            logger.error("User is not an admin");
            return new serviceResponse<null>(false, 403, "User is not an admin", null);
        }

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

        return new serviceResponse<null>(true, 200, "Trainer created successfully", null);
    }

    loginUser = async (email: string, password: string) => {

        const profile = await Profile.findOne({ email: email }).select("_id password");
        if (!profile) {
            logger.error("Trainer not found");
            return new serviceResponse<null>(false, 404, "Trainer not found", null);
        }

        const isPasswordCorrect = await bcrypt.compare(password, profile.password || '');

        if (!isPasswordCorrect) {
            logger.error("Invalid password");
            return new serviceResponse<null>(false, 401, "Invalid password", null);
        }

        return new serviceResponse<{ userId: string, email: string }>(true, 200, "Trainer logged in successfully", {
            userId: profile._id.toString(),
            email: email as string
        });

    }

    getAllTrainers = async (afterId:string | undefined,userId:string)=>{
        try {
            const getUser = await Profile.findById(userId).select("role");
            if(!getUser){
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            
            if(getUser.role !== "admin"){
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "User is not an admin", null);
            }
            
            let getTrainers = [];
            if(!afterId){
                getTrainers = await Profile.find({role:"trainer"}).sort({_id:-1}).limit(10);
            }else{
                getTrainers = await Profile.find({_id:{$lt:afterId},role:"trainer"}).sort({_id:-1}).limit(10);
            }

            if(!getTrainers || getTrainers.length === 0){
                logger.error("Trainers could not be fetched");
                return new serviceResponse<null>(false, 404, "Trainers not found", null);
            }

            return new serviceResponse<{trainers:IUser[]}>(true, 200, "Trainers fetched successfully", {trainers:getTrainers});

        } catch (error) {
            logger.error("Trainers could not be fetched");
            return new serviceResponse<null>(false, 500, "Trainers could not be fetched", null);
        }

    }

    // Get trainer by ID
    getTrainerById = async (trainerId: string, userId: string) => {
        try {
            logger.info(`Fetching trainer details for ID: ${trainerId}`);

            // Check if user has permission to view trainer details (admin only)
            const userProfile = await Profile.findById(userId).select("role");
            if (!userProfile || userProfile.role !== "admin") {
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "Only admins can view trainer details", null);
            }

            // Find the trainer
            const trainer = await Profile.findById(trainerId).select("-password");
            if (!trainer) {
                logger.error("Trainer not found");
                return new serviceResponse<null>(false, 404, "Trainer not found", null);
            }

            logger.info(`Successfully fetched trainer details for: ${trainerId}`);
            return new serviceResponse<any>(true, 200, "Trainer details retrieved successfully", trainer);

        } catch (error: any) {
            logger.error(`Error fetching trainer ${trainerId}: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Failed to fetch trainer details", null);
        }
    }

    // Delete trainer by ID
    deleteTrainer = async (trainerId: string, userId: string) => {
        try {
            logger.info(`Starting deletion of trainer: ${trainerId}`);

            // Check if trainer exists
            const trainer = await Profile.findById(trainerId);
            if (!trainer) {
                logger.error("Trainer not found");
                return new serviceResponse<null>(false, 404, "Trainer not found", null);
            }

            // Check if user has permission to delete (admin only)
            const userProfile = await Profile.findById(userId).select("role");
            if (!userProfile || userProfile.role !== "admin") {
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "Only admins can delete trainers", null);
            }

            // Finally, delete the trainer profile
            const deletedTrainer = await Profile.findByIdAndDelete(trainerId);
            if (!deletedTrainer) {
                logger.error("Failed to delete trainer profile");
                return new serviceResponse<null>(false, 500, "Failed to delete trainer", null);
            }

            logger.info(`Successfully deleted trainer: ${trainerId}`);
            return new serviceResponse<null>(true, 200, "Trainer deleted successfully", null);

        } catch (error: any) {
            logger.error(`Error deleting trainer ${trainerId}: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Failed to delete trainer", null);
        }
    }

    // Get trainer profile by ID with populated courses
    getTrainerProfile = async (trainerId: string) => {
        try {
            console.log('=== BACKEND: Fetching trainer profile ===');
            console.log('Trainer ID:', trainerId);
            
            const trainer = await Profile.findById(trainerId)
                .select("-password -otp -otp_expiry")
                .populate({
                    path: 'courses',
                    select: 'title description image_url duration_hours category is_published types price createdAt',
                    populate: {
                        path: 'category',
                        select: 'name'
                    }
                });
            
            console.log('=== BACKEND: Trainer data ===');
            console.log('Trainer found:', !!trainer);
            console.log('Trainer courses field:', trainer?.courses);
            console.log('Number of courses:', trainer?.courses ? trainer.courses.length : 0);
            if (trainer?.courses && trainer.courses.length > 0) {
                console.log('First course:', trainer.courses[0]);
            }
            
            // Check if trainer is assigned to any courses
            const coursesWithTrainer = await Course.find({ trainers: trainerId });
            console.log('=== BACKEND: Courses with this trainer ===');
            console.log('Courses where trainer is assigned:', coursesWithTrainer.length);
            if (coursesWithTrainer.length > 0) {
                console.log('First course with trainer:', coursesWithTrainer[0]);
            }
            
            if (!trainer) {
                logger.error("Trainer not found");
                return new serviceResponse<null>(false, 404, "Trainer not found", null);
            }

            if (trainer.role !== "trainer") {
                logger.error("User is not a trainer");
                return new serviceResponse<null>(false, 403, "User is not a trainer", null);
            }

            // If trainer has no courses in their profile but is assigned to courses, add them
            if ((!trainer.courses || trainer.courses.length === 0) && coursesWithTrainer.length > 0) {
                console.log('=== BACKEND: Adding courses to trainer profile ===');
                trainer.courses = coursesWithTrainer;
                console.log('Updated trainer courses:', trainer.courses.length);
            }
            
            console.log('=== BACKEND: Returning trainer data ===');
            console.log('Full trainer object:', JSON.stringify(trainer, null, 2));
            
            return new serviceResponse<IUser>(true, 200, "Trainer profile fetched successfully", trainer);
        } catch (error) {
            logger.error(`Error fetching trainer profile: ${error}`);
            return new serviceResponse<null>(false, 500, "Could not fetch trainer profile", null);
        }
    }

    // Update trainer profile
    updateTrainerProfile = async (trainerId: string, updateData: Partial<IUser>) => {
        try {
            const trainer = await Profile.findById(trainerId);
            
            if (!trainer) {
                logger.error("Trainer not found");
                return new serviceResponse<null>(false, 404, "Trainer not found", null);
            }

            if (trainer.role !== "trainer") {
                logger.error("User is not a trainer");
                return new serviceResponse<null>(false, 403, "User is not a trainer", null);
            }

            // Only allow updating specific fields
            const allowedFields = ['first_name', 'last_name', 'phone'];
            const filteredUpdateData: Partial<IUser> = {};
            
            for (const field of allowedFields) {
                if (updateData[field as keyof IUser] !== undefined) {
                    filteredUpdateData[field as keyof IUser] = updateData[field as keyof IUser];
                }
            }

            const updatedTrainer = await Profile.findByIdAndUpdate(
                trainerId, 
                filteredUpdateData, 
                { new: true, runValidators: true }
            ).select("-password -otp -otp_expiry");

            if (!updatedTrainer) {
                logger.error("Could not update trainer profile");
                return new serviceResponse<null>(false, 400, "Could not update trainer profile", null);
            }

            return new serviceResponse<IUser>(true, 200, "Trainer profile updated successfully", updatedTrainer);
        } catch (error) {
            logger.error(`Error updating trainer profile: ${error}`);
            return new serviceResponse<null>(false, 500, "Could not update trainer profile", null);
        }
    }

    // Get courses assigned to trainer
    getTrainerCourses = async (trainerId: string) => {
        try {
            const trainer = await Profile.findById(trainerId);
            
            if (!trainer) {
                logger.error("Trainer not found");
                return new serviceResponse<null>(false, 404, "Trainer not found", null);
            }

            if (trainer.role !== "trainer") {
                logger.error("User is not a trainer");
                return new serviceResponse<null>(false, 403, "User is not a trainer", null);
            }

            const courses = await Course.find({
                trainers: trainerId
            }).populate({
                path: 'category',
                select: 'name'
            }).sort({ createdAt: -1 });

            return new serviceResponse<ICourse[]>(true, 200, "Trainer courses fetched successfully", courses);
        } catch (error) {
            logger.error("Error fetching trainer courses: " + error);
            return new serviceResponse<null>(false, 500, "Could not fetch trainer courses", null);
        }
    }

    // Get batches assigned to trainer
    getTrainerBatches = async (trainerId: string) => {
        try {
            const trainer = await Profile.findById(trainerId);
            
            if (!trainer) {
                logger.error("Trainer not found");
                return new serviceResponse<null>(false, 404, "Trainer not found", null);
            }

            if (trainer.role !== "trainer") {
                logger.error("User is not a trainer");
                return new serviceResponse<null>(false, 403, "User is not a trainer", null);
            }

            const batches = await Batch.find({
                trainer_id: trainerId
            }).populate({
                path: 'course_id',
                select: 'title description price'
            }).populate({
                path: 'students',
                select: 'first_name last_name email'
            }).sort({ createdAt: -1 });

            return new serviceResponse<IBatch[]>(true, 200, "Trainer batches fetched successfully", batches);
        } catch (error) {
            logger.error("Error fetching trainer batches: " + error);
            return new serviceResponse<null>(false, 500, "Could not fetch trainer batches", null);
        }
    }

    // Verify current password
    verifyCurrentPassword = async (trainerId: string, currentPassword: string) => {
        try {
            const trainer = await Profile.findById(trainerId).select("password googleId");
            
            if (!trainer) {
                logger.error("Trainer not found");
                return new serviceResponse<null>(false, 404, "Trainer not found", null);
            }

            // Check if trainer has Google ID (logged in with Google)
            if (trainer.googleId) {
                logger.error("Trainer logged in with Google, cannot verify password");
                return new serviceResponse<null>(false, 400, "You logged in with Google, so you don't have a password to verify", null);
            }

            // Check if trainer has a password
            if (!trainer.password) {
                logger.error("Trainer has no password set");
                return new serviceResponse<null>(false, 400, "No password set for this account", null);
            }

            // Verify the current password
            const isPasswordCorrect = await bcrypt.compare(currentPassword, trainer.password);
            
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
    changePassword = async (trainerId: string, newPassword: string) => {
        try {
            const trainer = await Profile.findById(trainerId).select("googleId");
            
            if (!trainer) {
                logger.error("Trainer not found");
                return new serviceResponse<null>(false, 404, "Trainer not found", null);
            }

            // Check if trainer has Google ID (logged in with Google)
            if (trainer.googleId) {
                logger.error("Trainer logged in with Google, cannot change password");
                return new serviceResponse<null>(false, 400, "You logged in with Google, so you cannot change your password", null);
            }

            // Hash the new password
            const hashedPassword = await bcrypt.hash(newPassword, 10);

            // Update the password
            const updatedTrainer = await Profile.findByIdAndUpdate(
                trainerId,
                { password: hashedPassword },
                { new: true, runValidators: true }
            ).select("-password -otp -otp_expiry");

            if (!updatedTrainer) {
                logger.error("Could not update trainer password");
                return new serviceResponse<null>(false, 400, "Could not update password", null);
            }

            return new serviceResponse<IUser>(true, 200, "Password changed successfully", updatedTrainer);
        } catch (error) {
            logger.error(`Error changing password: ${error}`);
            return new serviceResponse<null>(false, 500, "Could not change password", null);
        }
    }

}

export default TrainerRepository;
