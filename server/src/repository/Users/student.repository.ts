import { IStudentRepository } from "@/Types/repository.Types";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import Profile from "@/models/Profile/profile.model";
import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
import bcrypt from "bcryptjs";



class StudentRepository implements IStudentRepository {

    createUser = async (first_name: string, last_name: string, email: string, phone: string, role: string, password: string, pregnancy_stage: string, trimester?: string) => {
        const hashedPassword = await bcrypt.hash(password, 10);

        const profileData: any = {
            first_name,
            last_name,
            email,
            phone,
            role,
            pregnancy_stage,
            password: hashedPassword,
            status: role === 'student' ? 'Not-Enrolled' : undefined,
            verified: role === 'student' ? false : undefined // Phone number not verified yet for students
        };

        // Only add trimester if pregnancy_stage is "Pregnant"
        if (pregnancy_stage === 'Pregnant' && trimester) {
            profileData.trimester = trimester;
        }

        const profile = await Profile.create(profileData)

        if (!profile) {
            logger.error("Profile could not be created");
            return new serviceResponse<null>(false, 400, "Profile could not be created", null);
        }

        return new serviceResponse<null>(true, 200, "Student created successfully", null);
    }

    loginUser = async (email: string, password: string) => {

        const profile = await Profile.findOne({ email: email }).select("_id password");
        if (!profile) {
            logger.error("Student not found");
            return new serviceResponse<null>(false, 404, "Student not found", null);
        }

        if (!profile.password) {
            logger.error("No password set for this user");
            return new serviceResponse<null>(false, 400, "No password set for this user", null);
        }

        const isPasswordCorrect = await bcrypt.compare(password, profile.password);

        if (!isPasswordCorrect) {
            logger.error("Invalid password");
            return new serviceResponse<null>(false, 401, "Invalid password", null);
        }

        return new serviceResponse<{ userId: string, email: string }>(true, 200, "Student logged in successfully", {
            userId: profile._id.toString(),
            email: email as string
        });

    }

    getAllStudents = async(afterId:string|undefined)=>{
        let getStudents;
        
        if(!afterId){
            getStudents = await Profile.find({role:"student"}).sort({_id:-1}).limit(10);
        }else{
            getStudents = await Profile.find({_id:{$lt:afterId},role:"student"}).sort({_id:-1}).limit(10);
        }
        
        if(!getStudents){
            logger.error("Students could not be fetched");
            return new serviceResponse<null>(false,404,"Students could not be fetched",null);
        }
        
        // Check enrollment status for each student
        const studentsWithEnrollmentStatus = await Promise.all(
            getStudents.map(async (student) => {
                // Check if student has any enrollments
                const enrollment = await Enrollment.findOne({ student_id: student._id });
                
                // Update status based on enrollment
                const updatedStudent = student.toObject();
                updatedStudent.status = enrollment ? 'Enrolled' : 'Not-Enrolled';
                
                return updatedStudent;
            })
        );
        
        // Check if there are more students after the current batch
        let hasMore = false;
        if(getStudents.length === 10){
            const lastStudentId = getStudents[getStudents.length - 1]._id;
            const moreStudents = await Profile.countDocuments({_id:{$lt:lastStudentId},role:"student"});
            hasMore = moreStudents > 0;
        }
        
        return new serviceResponse<{students:any[],hasMore:boolean}>(true,200,"Students fetched successfully",{
            students:studentsWithEnrollmentStatus,
            hasMore:hasMore
        });
    }

    updateOtp = async(email:string,phone:string,otp:string,otp_expiry:Date)=>{
        const profile = await Profile.findOneAndUpdate({email:email,phone:phone},{$set:{otp:otp,otp_expiry:otp_expiry}},{new:true});
        if(!profile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false,404,"Profile not found",null);
        }
        return new serviceResponse<any>(true,200,"OTP updated successfully",profile);
    }

    updateVerificationStatus = async(email:string)=>{
        const profile = await Profile.findOneAndUpdate({email:email},{otp:null,otp_expiry:null,verified:true},{new:true});
        if(!profile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false,404,"Profile not found",null);
        }
        return new serviceResponse<any>(true,200,"Verification status updated successfully",profile);
    }

    getOtp = async(email:string)=>{
        const profile = await Profile.findOne({email:email}).select("otp otp_expiry");
        if(!profile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false,404,"Profile not found",null);
        }
        return new serviceResponse<any>(true,200,"OTP fetched successfully",profile);
    }

    updatePhoneNumber = async(email:string,phone:string)=>{
        const profile = await Profile.findOneAndUpdate({email:email},{phone:phone},{new:true});
        if(!profile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false,404,"Profile not found",null);
        }
        return new serviceResponse<any>(true,200,"Phone number updated successfully",profile);
    }

}

export default StudentRepository;
