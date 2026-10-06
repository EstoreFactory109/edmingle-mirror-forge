import { IStudentRepository } from "@/Types/repository.Types";
import { IStudentExtraInfo } from "@/Types/Models.Types";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import Profile from "@/models/Profile/profile.model";
import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
import Batch from "@/models/Courses/batches.model";
import Payment from "@/models/Payments/payments.model";
import bcrypt from "bcryptjs";



class StudentRepository implements IStudentRepository {

    createUser = async (first_name: string, last_name: string, email: string, phone: string, role: string, password: string, pregnancy_stage: string, trimester?: string, createdByAdmin: boolean = false, due_date?: string, extraInfo?: IStudentExtraInfo) => {
        try {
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
                // If created by admin, set verified to true since admin has verified the user
                // Otherwise, set to false and require OTP verification
                verified: role === 'student' ? createdByAdmin : undefined
            };

            // Only add trimester if pregnancy_stage is "Pregnant"
            if (pregnancy_stage === 'Pregnant' && trimester) {
                profileData.trimester = trimester;
            }

            // Only add due_date if pregnancy_stage is "Pregnant"
            if (pregnancy_stage === 'Pregnant' && due_date) {
                profileData.due_date = due_date;
            }

            // Additional signup details (set only when provided).
            if (extraInfo) {
                if (extraInfo.address) profileData.address = extraInfo.address;
                if (extraInfo.pincode) profileData.pincode = extraInfo.pincode;
                if (extraInfo.medical_conditions) profileData.medical_conditions = extraInfo.medical_conditions;
                if (extraInfo.work_profession) profileData.work_profession = extraInfo.work_profession;
                // current_pregnancy_week is pregnancy-specific.
                if (pregnancy_stage === 'Pregnant' && extraInfo.current_pregnancy_week != null) {
                    profileData.current_pregnancy_week = extraInfo.current_pregnancy_week;
                }
            }

            const profile = await Profile.create(profileData)

            if (!profile) {
                logger.error("Profile could not be created");
                return new serviceResponse<null>(false, 400, "Profile could not be created", null);
            }

            return new serviceResponse<null>(true, 200, "Student created successfully", null);
        } catch (error: any) {
            // Duplicate key error (email or phone already registered)
            if (error?.code === 11000) {
                const duplicateField = Object.keys(error.keyPattern || error.keyValue || {})[0];
                const fieldLabel = duplicateField === 'phone' ? 'phone number' : (duplicateField || 'account');
                logger.error(`Duplicate ${fieldLabel} during signup: ${error.message}`);
                return new serviceResponse<null>(false, 409, `An account with this ${fieldLabel} already exists`, null);
            }

            // Mongoose validation error (e.g. name too short, missing required field)
            if (error?.name === 'ValidationError') {
                const firstError = Object.values(error.errors || {})[0] as any;
                const message = firstError?.message || "Invalid signup details";
                logger.error(`Validation error during signup: ${error.message}`);
                return new serviceResponse<null>(false, 400, message, null);
            }

            logger.error(`Error creating user: ${error?.message || error}`);
            return new serviceResponse<null>(false, 500, "Failed to create account", null);
        }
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

    verifyCurrentPassword = async (userId: string, currentPassword: string) => {
        const profile = await Profile.findOne({ _id: userId }).select("_id password googleId");
        if (!profile) {
            logger.error("User not found");
            return new serviceResponse<null>(false, 404, "User not found", null);
        }

        // Check if user has Google ID (logged in with Google)
        if (profile.googleId) {
            logger.error("User logged in with Google, password verification not allowed");
            return new serviceResponse<null>(false, 400, "You logged in with Google. Password verification is not available for Google accounts.", null);
        }

        // Check if user has a password set
        if (!profile.password) {
            logger.error("No password set for this user");
            return new serviceResponse<null>(false, 400, "No password set for this user", null);
        }

        // Verify the current password
        const isPasswordCorrect = await bcrypt.compare(currentPassword, profile.password);

        if (!isPasswordCorrect) {
            logger.error("Current password is incorrect");
            return new serviceResponse<null>(false, 401, "Current password is incorrect", null);
        }

        return new serviceResponse<{ verified: boolean }>(true, 200, "Current password verified successfully", {
            verified: true
        });
    }

    changePassword = async (userId: string, newPassword: string) => {
        const profile = await Profile.findOne({ _id: userId }).select("_id password googleId");
        if (!profile) {
            logger.error("User not found");
            return new serviceResponse<null>(false, 404, "User not found", null);
        }

        // Check if user has Google ID (logged in with Google)
        if (profile.googleId) {
            logger.error("User logged in with Google, password change not allowed");
            return new serviceResponse<null>(false, 400, "You logged in with Google. Password change is not available for Google accounts.", null);
        }

        // Hash the new password
        const hashedPassword = await bcrypt.hash(newPassword, 10);

        // Update the password
        const updatedProfile = await Profile.findByIdAndUpdate(
            userId,
            { password: hashedPassword },
            { new: true }
        );

        if (!updatedProfile) {
            logger.error("Failed to update password");
            return new serviceResponse<null>(false, 500, "Failed to update password", null);
        }

        return new serviceResponse<{ success: boolean }>(true, 200, "Password changed successfully", {
            success: true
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

    // Search students by name, email, or phone
    searchStudents = async(searchQuery: string) => {
        try {
            if (!searchQuery || searchQuery.trim().length === 0) {
                return new serviceResponse<null>(false, 400, "Search query is required", null);
            }

            const query = searchQuery.trim();
            
            // Create a regex pattern for case-insensitive search
            const searchRegex = new RegExp(query, 'i');
            
            // Search by first_name, last_name, email, or phone
            const students = await Profile.find({
                role: "student",
                $or: [
                    { first_name: searchRegex },
                    { last_name: searchRegex },
                    { email: searchRegex },
                    { phone: searchRegex }
                ]
            })
            .sort({ _id: -1 })
            .limit(50) // Limit results to prevent overwhelming response
            .select("-password -otp -otp_expiry");

            if (!students) {
                logger.error("Students could not be fetched");
                return new serviceResponse<null>(false, 404, "Students could not be fetched", null);
            }

            // Check enrollment status for each student
            const studentsWithEnrollmentStatus = await Promise.all(
                students.map(async (student) => {
                    const enrollment = await Enrollment.findOne({ student_id: student._id });
                    const updatedStudent = student.toObject();
                    updatedStudent.status = enrollment ? 'Enrolled' : 'Not-Enrolled';
                    return updatedStudent;
                })
            );

            return new serviceResponse<{ students: any[], totalCount: number }>(
                true, 
                200, 
                "Students searched successfully", 
                {
                    students: studentsWithEnrollmentStatus,
                    totalCount: studentsWithEnrollmentStatus.length
                }
            );
        } catch (error: any) {
            logger.error(`Error searching students: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Failed to search students", null);
        }
    }

    // Get student by ID
    getStudentById = async (studentId: string, userId: string) => {
        try {
            logger.info(`Fetching student details for ID: ${studentId}`);

            // Check if user has permission to view student details (admin only)
            const userProfile = await Profile.findById(userId).select("role");
            if (!userProfile || userProfile.role !== "admin") {
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "Only admins can view student details", null);
            }

            // Find the student
            const student = await Profile.findById(studentId).select("-password");
            if (!student) {
                logger.error("Student not found");
                return new serviceResponse<null>(false, 404, "Student not found", null);
            }

            logger.info(`Successfully fetched student details for: ${studentId}`);
            return new serviceResponse<any>(true, 200, "Student details retrieved successfully", student);

        } catch (error: any) {
            logger.error(`Error fetching student ${studentId}: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Failed to fetch student details", null);
        }
    }

    updateOtp = async(email:string,phone:string,otp:string,otp_expiry:Date,otp_purpose:string="login")=>{
        // A fresh code resets the guess budget and any lockout, and records which
        // flow issued it so a forgot-password code cannot be replayed at
        // verify-login-otp (all three flows share this single `otp` field).
        const profile = await Profile.findOneAndUpdate(
            {email:email,phone:phone},
            {$set:{otp:otp,otp_expiry:otp_expiry,otp_purpose:otp_purpose,otp_attempts:0,otp_locked_until:null}},
            {new:true}
        );
        if(!profile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false,404,"Profile not found",null);
        }
        return new serviceResponse<any>(true,200,"OTP updated successfully",profile);
    }

    updateVerificationStatus = async(email:string)=>{
        const profile = await Profile.findOneAndUpdate(
            {email:email},
            {otp:null,otp_expiry:null,otp_purpose:null,otp_attempts:0,otp_locked_until:null,verified:true},
            {new:true}
        );
        if(!profile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false,404,"Profile not found",null);
        }
        return new serviceResponse<any>(true,200,"Verification status updated successfully",profile);
    }

    // Find a student by phone number, tolerant of how the number was saved
    // (+917047718419, 917047718419, "91 7047718419", or a bare local number).
    // Matches on the digits-only form: candidates are found by the last 10 digits
    // (present in every format), then confirmed by a normalized comparison so the
    // country code is respected.
    findByPhone = async(phone:string)=>{
        const digits = (phone || "").replace(/\D/g, "");
        if (digits.length < 8) {
            return new serviceResponse<any>(false, 400, "Invalid phone number", null);
        }
        const last10 = digits.slice(-10);
        // Digits only, so a safe regex literal. \D* between them also finds numbers
        // saved with spaces, dashes or brackets ("+1 (250) 204-0599").
        const candidates = await Profile.find({ phone: { $regex: last10.split("").join("\\D*") } })
            .select("_id email phone role first_name last_name verified");

        // Prefer an exact full-number match (same country code); fall back to last-10.
        const exact = candidates.find((p: any) => (p.phone || "").replace(/\D/g, "") === digits);
        const byLast10 = candidates.find((p: any) => (p.phone || "").replace(/\D/g, "").endsWith(last10));
        const match = exact || byLast10;

        if (!match) {
            return new serviceResponse<any>(false, 404, "No account found with this phone number", null);
        }
        return new serviceResponse<any>(true, 200, "Account found", match);
    }

    getOtp = async(email:string)=>{
        const profile = await Profile.findOne({email:email}).select("otp otp_expiry otp_purpose otp_attempts otp_locked_until");
        if(!profile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false,404,"Profile not found",null);
        }
        return new serviceResponse<any>(true,200,"OTP fetched successfully",profile);
    }

    /**
     * Records a wrong guess and locks the account once the budget is spent.
     *
     * The code is CLEARED on lockout, so an attacker cannot keep guessing the
     * same live code after the window reopens — she simply requests a new one.
     */
    /**
     * How a number given WITH its dial code relates to existing accounts.
     *
     *   exists -> the same full number, or an old code-less number and cc is 91
     *             (a code-less number has always meant India).
     *   claim  -> an old code-less, never-verified number, and cc is NOT 91: most
     *             likely the same person who left the code out. Ownership is
     *             proven by an OTP to the NEW number (see startPhoneClaim).
     *   none   -> no match, or the code-less number was verified on +91 (a
     *             different person's Indian number).
     */
    findSignupMatch = async(cc:string,national:string)=>{
        const full = `${cc}${national}`;
        const candidates = await Profile.find({ phone: { $regex: national.split("").join("\\D*") } })
            .select("_id email phone role first_name last_name verified");
        const digitsOf = (p: any) => String(p.phone || "").replace(/\D/g, "");

        const exact = candidates.find((p: any) => digitsOf(p) === full);
        if (exact) return { kind: "exists" as const, profile: exact };

        const codeless = candidates.find((p: any) =>
            !String(p.phone).includes("+") && [national, `0${national}`].includes(digitsOf(p)));
        if (!codeless) return { kind: "none" as const, profile: null };
        if (cc === "91") return { kind: "exists" as const, profile: codeless };
        return codeless.verified
            ? { kind: "none" as const, profile: null }
            : { kind: "claim" as const, profile: codeless };
    }

    /** Parks the new number on the old account with a code that was sent TO that new number. */
    startPhoneClaim = async(profileId:string,newPhone:string,otp:string,otpExpiry:Date)=>{
        await Profile.updateOne(
            { _id: profileId },
            { $set: { pending_phone: newPhone, otp, otp_expiry: otpExpiry, otp_purpose: "claim_phone", otp_attempts: 0, otp_locked_until: null } }
        );
    }

    findPendingClaim = async(newPhone:string)=>{
        return Profile.findOne({ pending_phone: newPhone, otp_purpose: "claim_phone" })
            .select("_id email otp otp_expiry otp_locked_until");
    }

    /** The code came back from the new number: it becomes the account's number, now verified. */
    completePhoneClaim = async(profileId:string,newPhone:string)=>{
        // findOneAndUpdate so the model's verified-student hooks fire.
        return Profile.findOneAndUpdate(
            { _id: profileId, pending_phone: newPhone },
            { $set: { phone: newPhone, pending_phone: null, verified: true, otp: null, otp_expiry: null, otp_purpose: null, otp_attempts: 0, otp_locked_until: null } },
            { new: true }
        );
    }

    registerFailedOtpAttempt = async(email:string,maxAttempts:number,lockoutMinutes:number)=>{
        const profile = await Profile.findOne({email:email}).select("otp_attempts");
        if(!profile){
            return new serviceResponse<null>(false,404,"Profile not found",null);
        }

        const attempts = (profile.otp_attempts ?? 0) + 1;
        const locked = attempts >= maxAttempts;
        const update: Record<string, unknown> = { otp_attempts: attempts };
        if(locked){
            update.otp_locked_until = new Date(Date.now() + lockoutMinutes * 60 * 1000);
            update.otp = null;
            update.otp_expiry = null;
            logger.error(`OTP lockout for ${email} after ${attempts} failed attempts`);
        }

        await Profile.updateOne({email:email},{$set:update});
        return new serviceResponse<{attempts:number;locked:boolean}>(true,200,"Attempt recorded",{attempts,locked});
    }

    updatePhoneNumber = async(email:string,phone:string)=>{
        const profile = await Profile.findOneAndUpdate({email:email},{phone:phone},{new:true});
        if(!profile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false,404,"Profile not found",null);
        }
        return new serviceResponse<any>(true,200,"Phone number updated successfully",profile);
    }

    // Get student profile by ID
    getStudentProfile = async (studentId: string) => {
        try {
            console.log('=== BACKEND: Fetching student profile ===');
            console.log('Student ID:', studentId);
            
            const student = await Profile.findById(studentId)
                .select("-password -otp -otp_expiry");
            
            console.log('=== BACKEND: Student data ===');
            console.log('Student found:', !!student);
            
            if (!student) {
                logger.error("Student not found");
                return new serviceResponse<null>(false, 404, "Student not found", null);
            }

            if (student.role !== "student") {
                logger.error("User is not a student");
                return new serviceResponse<null>(false, 403, "User is not a student", null);
            }

            console.log('Student profile data:', {
                id: student._id,
                first_name: student.first_name,
                last_name: student.last_name,
                email: student.email,
                phone: student.phone,
                role: student.role,
                pregnancy_stage: student.pregnancy_stage,
                trimester: student.trimester,
                verified: student.verified,
                status: student.status,
                createdAt: student.createdAt
            });

            return new serviceResponse<any>(true, 200, "Student profile fetched successfully", student);
        } catch (error) {
            logger.error("Error fetching student profile: " + error);
            return new serviceResponse<null>(false, 500, "Failed to fetch student profile", null);
        }
    }

    // Update student profile
    updateStudentProfile = async (studentId: string, updateData: any) => {
        try {
            console.log('=== BACKEND: Updating student profile ===');
            console.log('Student ID:', studentId);
            console.log('Update data:', updateData);
            
            const student = await Profile.findByIdAndUpdate(
                studentId,
                { $set: updateData },
                { new: true, runValidators: true }
            ).select("-password -otp -otp_expiry");
            
            if (!student) {
                logger.error("Student not found");
                return new serviceResponse<null>(false, 404, "Student not found", null);
            }

            if (student.role !== "student") {
                logger.error("User is not a student");
                return new serviceResponse<null>(false, 403, "User is not a student", null);
            }

            console.log('Updated student profile:', {
                id: student._id,
                first_name: student.first_name,
                last_name: student.last_name,
                email: student.email,
                phone: student.phone,
                role: student.role,
                pregnancy_stage: student.pregnancy_stage,
                trimester: student.trimester,
                verified: student.verified,
                status: student.status
            });

            return new serviceResponse<any>(true, 200, "Student profile updated successfully", student);
        } catch (error) {
            logger.error("Error updating student profile: " + error);
            return new serviceResponse<null>(false, 500, "Failed to update student profile", null);
        }
    }

    // Admin: set (reset) a student's password by id. Unlike the self-service
    // changePassword, this is allowed even for accounts that also have a Google
    // login — it simply gives the user an email/password login as well.
    adminSetPassword = async (studentId: string, newPassword: string) => {
        try {
            const student = await Profile.findById(studentId).select("_id role");
            if (!student) {
                logger.error("Student not found for admin password reset");
                return new serviceResponse<null>(false, 404, "Student not found", null);
            }
            if (student.role !== "student") {
                logger.error("Admin password reset target is not a student");
                return new serviceResponse<null>(false, 403, "Can only reset a student's password", null);
            }

            const hashedPassword = await bcrypt.hash(newPassword, 10);
            const updated = await Profile.findByIdAndUpdate(
                studentId,
                { password: hashedPassword },
                { new: true }
            ).select("_id");

            if (!updated) {
                logger.error("Failed to reset student password");
                return new serviceResponse<null>(false, 500, "Failed to update password", null);
            }
            return new serviceResponse<{ success: boolean }>(true, 200, "Password updated successfully", { success: true });
        } catch (error) {
            logger.error("Error in adminSetPassword: " + error);
            return new serviceResponse<null>(false, 500, "Failed to update password", null);
        }
    }

    // Get enrolled courses with batch information for a student
    getEnrolledCoursesWithBatches = async (studentId: string) => {
        try {
            console.log('=== BACKEND: Fetching enrolled courses with batches ===');
            console.log('Student ID:', studentId);
            
            // First verify the student exists
            const student = await Profile.findById(studentId).select("role");
            
            if (!student) {
                logger.error("Student not found");
                return new serviceResponse<null>(false, 404, "Student not found", null);
            }

            if (student.role !== "student") {
                logger.error("User is not a student");
                return new serviceResponse<null>(false, 403, "User is not a student", null);
            }

            // Get enrollments with populated course information
            const enrollments = await Enrollment.find({ 
                student_id: studentId 
            })
            .populate({
                path: 'course_id',
                select: 'title description image_url duration_hours category is_published types price createdAt',
                populate: {
                    path: 'category',
                    select: 'name'
                }
            })
            .populate({
                path: 'pricing_plan_id',
                select: 'name price'
            })
            .sort({ createdAt: -1 });

            console.log('Found enrollments for student:', enrollments.length);

            // Check and update expired enrollments
            const { checkAndUpdateExpiredEnrollments } = await import('@/utils/enrollmentExpiration');
            await checkAndUpdateExpiredEnrollments(enrollments);

            // For each enrollment, find the batch where the student is assigned
            const enrollmentsWithBatches = await Promise.all(
                enrollments.map(async (enrollment) => {
                    // Skip enrollments with null course_id
                    if (!enrollment.course_id) {
                        console.log('Skipping enrollment with null course_id:', enrollment._id);
                        return {
                            ...enrollment.toObject(),
                            batch_id: null,
                            has_batches: false
                        };
                    }

                    // Find batch where student is assigned and course matches
                    const batch = await Batch.findOne({
                        course_id: enrollment.course_id,
                        students: studentId
                    }).select('title start_date end_date zoom_join_url zoom_meeting_id zoom_meeting_password');

                    // Whether the course runs ANY batch at all. batch_id === null
                    // only says the student has no slot yet; the course list needs
                    // to know if there is a slot to offer before it shows a
                    // "Select your batch" CTA, or the CTA leads to an empty page.
                    const has_batches = !!(await Batch.exists({ course_id: enrollment.course_id }));

                    console.log('Batch found for enrollment:', {
                        course: (enrollment.course_id as any)?.title,
                        batch: batch?.title || 'No batch found',
                        payment_status: enrollment.payment_status
                    });

                    return {
                        ...enrollment.toObject(),
                        batch_id: batch,
                        has_batches
                    };
                })
            );

            return new serviceResponse<any>(true, 200, "Student enrolled courses fetched successfully", {
                enrollments: enrollmentsWithBatches,
                totalCount: enrollmentsWithBatches.length
            });
        } catch (error) {
            logger.error("Error fetching student enrolled courses: " + error);
            return new serviceResponse<null>(false, 500, "Failed to fetch student enrolled courses", null);
        }
    }

    // Get student payment history
    getStudentPaymentHistory = async (studentId: string) => {
        try {
            console.log('=== BACKEND: Fetching student payment history ===');
            console.log('Student ID:', studentId);
            
            // First verify the student exists
            const student = await Profile.findById(studentId).select("role");
            
            if (!student) {
                logger.error("Student not found");
                return new serviceResponse<null>(false, 404, "Student not found", null);
            }

            if (student.role !== "student") {
                logger.error("User is not a student");
                return new serviceResponse<null>(false, 403, "User is not a student", null);
            }

            // Get payments with populated enrollment and course information
            const payments = await Payment.find({ 
                student_id: studentId 
            })
            .populate({
                path: 'enrollment_id',
                select: 'course_id pricing_plan_id status payment_status createdAt',
                populate: [
                    {
                        path: 'course_id',
                        select: 'title description image_url',
                        populate: {
                            path: 'category',
                            select: 'name'
                        }
                    },
                    {
                        path: 'pricing_plan_id',
                        select: 'name price currency'
                    }
                ]
            })
            .sort({ createdAt: -1 });

            console.log('Found payments for student:', payments.length);
            if (payments.length > 0) {
                console.log('First payment:', {
                    amount: payments[0].amount,
                    currency: payments[0].currency,
                    status: payments[0].status,
                    payment_method: payments[0].payment_method,
                    course: (payments[0].enrollment_id as any)?.course_id?.title || 'No course'
                });
            }

            return new serviceResponse<any>(true, 200, "Student payment history fetched successfully", {
                payments,
                totalCount: payments.length
            });
        } catch (error) {
            logger.error("Error fetching student payment history: " + error);
            return new serviceResponse<null>(false, 500, "Failed to fetch student payment history", null);
        }
    }

    // Delete student by ID
    deleteStudent = async (studentId: string, userId: string) => {
        try {
            logger.info(`Starting deletion of student: ${studentId}`);

            // Check if student exists
            const student = await Profile.findById(studentId);
            if (!student) {
                logger.error("Student not found");
                return new serviceResponse<null>(false, 404, "Student not found", null);
            }

            // Check if user has permission to delete (admin only)
            const userProfile = await Profile.findById(userId).select("role");
            if (!userProfile || userProfile.role !== "admin") {
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "Only admins can delete students", null);
            }

            // Delete all enrollments for this student
            const deletedEnrollments = await Enrollment.deleteMany({ student_id: studentId });
            logger.info(`Deleted ${deletedEnrollments.deletedCount} enrollments for student ${studentId}`);

            // Delete all payments for this student
            const deletedPayments = await Payment.deleteMany({ student_id: studentId });
            logger.info(`Deleted ${deletedPayments.deletedCount} payments for student ${studentId}`);

            // Finally, delete the student profile
            const deletedStudent = await Profile.findByIdAndDelete(studentId);
            if (!deletedStudent) {
                logger.error("Failed to delete student profile");
                return new serviceResponse<null>(false, 500, "Failed to delete student", null);
            }

            logger.info(`Successfully deleted student: ${studentId}`);
            return new serviceResponse<null>(true, 200, "Student deleted successfully", null);

        } catch (error: any) {
            logger.error(`Error deleting student ${studentId}: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Failed to delete student", null);
        }
    }

    // Delete multiple students
    deleteMultipleStudents = async (studentIds: string[], userId: string) => {
        try {
            logger.info(`Starting bulk deletion of ${studentIds.length} students`);

            // Check if user has permission to delete (admin only)
            const userProfile = await Profile.findById(userId).select("role");
            if (!userProfile || userProfile.role !== "admin") {
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "Only admins can delete students", null);
            }

            // Check if all students exist
            const existingStudents = await Profile.find({ _id: { $in: studentIds } });
            if (existingStudents.length !== studentIds.length) {
                logger.error(`Found ${existingStudents.length} students out of ${studentIds.length} requested`);
                return new serviceResponse<null>(false, 404, "Some students not found", null);
            }

            // Delete all enrollments for these students
            const deletedEnrollments = await Enrollment.deleteMany({ student_id: { $in: studentIds } });
            logger.info(`Deleted ${deletedEnrollments.deletedCount} enrollments for ${studentIds.length} students`);

            // Delete all payments for these students
            const deletedPayments = await Payment.deleteMany({ student_id: { $in: studentIds } });
            logger.info(`Deleted ${deletedPayments.deletedCount} payments for ${studentIds.length} students`);

            // Finally, delete the student profiles
            const deletedStudents = await Profile.deleteMany({ _id: { $in: studentIds } });
            if (deletedStudents.deletedCount !== studentIds.length) {
                logger.error(`Only deleted ${deletedStudents.deletedCount} out of ${studentIds.length} students`);
                return new serviceResponse<null>(false, 500, "Failed to delete all students", null);
            }

            logger.info(`Successfully deleted ${deletedStudents.deletedCount} students`);
            return new serviceResponse<null>(true, 200, `Successfully deleted ${deletedStudents.deletedCount} students`, null);

        } catch (error: any) {
            logger.error(`Error deleting multiple students: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Failed to delete students", null);
        }
    }

}

export default StudentRepository;
