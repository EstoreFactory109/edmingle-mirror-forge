import Course from "@/models/Courses/course.model";
import Category from "@/models/Courses/categories.model";
import Profile from "@/models/Profile/profile.model";
import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
import { isEnrollmentExpired } from "@/utils/enrollmentExpiration";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import { ICourse } from "@/Types/Models.Types";
import CourseCascadeDeleteService from "@/services/CascadeDelete/courseCascadeDelete.service";
import { isCourseHiddenForRole } from "@/utils/courseVisibility";
import { Types } from "mongoose";

class CourseRepository{
    createCourse = async (userId:string,title:string,description:string,image_url:string,duration_hours:number,created_by:string,category:string,is_published?:boolean,types?:'live'|'video'|'webinar',trainers?:string[],price?:Array<{duration:number,durationType:'daily'|'weekly'|'monthly',amount:number}>,who_is_suitable_for?:string,program_structure?:string,hidden?:boolean,free_trial?:boolean,intro_video_url?:string,hidden_from?:'all'|'students'|'trainers',partner_yoga_enabled?:boolean)=>{

        const checkProfile = await Profile.findById(userId).select("role");
        if(!checkProfile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false, 404, "Profile not found", null);
        }

        if(checkProfile.role !== "admin"){
            logger.error("User is not an admin");
            return new serviceResponse<null>(false, 403, "User is not an admin", null);
        }

        console.log("Create Course Repository - Creating course with:", {
            title, description, image_url, duration_hours, created_by, category, is_published, types, trainers, price, hidden
        });
        
        const course = await Course.create({title,description,image_url,duration_hours,created_by,category,is_published: is_published || false,types: types || 'live',trainers: trainers || [],price: price || [],who_is_suitable_for: who_is_suitable_for || '',program_structure: program_structure || '',hidden: hidden || false,hidden_from: hidden ? (hidden_from || 'all') : 'all',free_trial: free_trial || false,partner_yoga_enabled: partner_yoga_enabled || false,intro_video_url: intro_video_url || ''});
        if(!course){
            logger.error("Course could not be created");
            return new serviceResponse<null>(false, 500, "Course could not be created", null);
        }

        const updateCategory = await Category.findByIdAndUpdate( category,
            { $push: { courses: course._id } },
            { new: true });
        if(!updateCategory){
            logger.error("Category could not be updated");
            return new serviceResponse<null>(false, 500, "Category could not be updated", null);
        }

        // Update trainer profiles with course ID
        if(trainers && trainers.length > 0){
            await Profile.updateMany(
                { _id: { $in: trainers } },
                { $push: { courses: course._id } }
            );
        }

        return new serviceResponse<{course:ICourse}>(true, 200, "Course created successfully", {course:course});
    }

    getAllCourses = async(afterId:string | undefined, userId?: string)=>{
        // Resolve the viewer's role (anonymous => student audience).
        let role: string | undefined;
        if (userId) {
            const userProfile = await Profile.findById(userId).select('role');
            role = userProfile?.role;
        }
        const isAdmin = role === 'admin';

        // Build query - only show published courses for non-admin users
        // For admins, query is empty {} to return ALL courses (including those with is_published: undefined, null, false, or true)
        let query: any = {};
        if (!isAdmin) {
            // The public /courses catalogue is PUBLIC: it lists only published, fully-visible
            // courses. ANY hidden course (regardless of hidden_from) is excluded here — hidden
            // courses are reached only via the enrolled-student panel / assigned-trainer panel /
            // admin, per the hidden_from rules enforced on those endpoints.
            query.is_published = true;
            query.hidden = { $ne: true };
        }

        let getCourses = [];
        if(!afterId){
            getCourses = await Course.find(query).populate('trainers', '_id first_name last_name').populate('category', '_id name').sort({_id:-1}).limit(10);
        }else{
            // For pagination with descending sort (_id: -1), we need to use $lt (less than) 
            // because in descending order, "next" means older items with smaller IDs
            // Example: If current token is 69119a..., next page should have IDs < 69119a... (older courses)
            if (isAdmin) {
                // Admin: get all courses with _id < afterId (regardless of is_published)
                query._id = {$lt: afterId};
            } else {
                // Non-admin: get published, non-hidden courses with _id < afterId
                query._id = {$lt: afterId};
            }
            getCourses = await Course.find(query).populate('trainers', '_id first_name last_name').populate('category', '_id name').sort({_id:-1}).limit(10);
        }
        
        // Log total count for debugging
        if (isAdmin && !afterId) {
            const totalCount = await Course.countDocuments({});
            console.log("Get All Courses - Total courses in database:", totalCount);
        }
        
        if(!getCourses || getCourses.length === 0){
            logger.info("No courses found for the given criteria");
            return new serviceResponse<{courses:ICourse[]}>(true, 200, "No courses found", {courses:[]});
        }

        console.log("Get All Courses - Total courses found:", getCourses.length);
        console.log("Get All Courses - User is admin:", isAdmin);
        console.log("Get All Courses - User ID:", userId);
        console.log("Get All Courses - Query used:", JSON.stringify(query));
        console.log("Get All Courses - AfterId:", afterId);
        console.log("Get All Courses - Sample course data:", getCourses[0] ? {
            _id: getCourses[0]._id,
            title: getCourses[0].title,
            types: getCourses[0].types,
            duration_hours: getCourses[0].duration_hours,
            is_published: getCourses[0].is_published,
            hidden: getCourses[0].hidden
        } : "No courses found");

        return new serviceResponse<{courses:ICourse[]}>(true, 200, "Courses fetched successfully", {courses:getCourses});
    }

    getCourseById = async(id:string, userId?: string)=>{
        // Check if user is admin
        let isAdmin = false;
        let isEnrolled = false;
        let role: string | undefined;
        if (userId) {
            const userProfile = await Profile.findById(userId).select('role');
            role = userProfile?.role;
            isAdmin = role === 'admin';

            // Check if user is enrolled in this course (for hidden courses access)
            if (!isAdmin) {
                const enrollment = await Enrollment.findOne({
                    student_id: userId,
                    course_id: id,
                    status: { $in: ['active', 'completed'] }
                });
                // A free trial that has passed its expiry no longer grants access — block the
                // whole course at trial end. Uses the same date-level expiry check as the
                // student portal (isEnrollmentExpired) so access and the portal stay consistent.
                const trialExpired = !!enrollment
                    && (enrollment as any).is_trial === true
                    && isEnrollmentExpired(enrollment);
                isEnrolled = !!enrollment && !trialExpired;
            }
        }

        const getCourse = await Course.findById(id)
                            .populate('category', '_id name')
                            .populate('created_by', '_id first_name last_name')
                            .populate('trainers', '_id first_name last_name')
                            .populate({
                                path: 'curriculums',
                                populate: {
                                    path: 'sections',
                                    populate: {
                                        path: 'materials',
                                        model: 'CurriculumMaterial'
                                    }
                                }
                            });

        // Debug logging for curriculum data
        if (getCourse && getCourse.curriculums) {
            const populatedCurriculums = getCourse.curriculums as any[];
            console.log('Course curriculums count:', populatedCurriculums.length);
            console.log('Course curriculums data:', populatedCurriculums.map(c => ({
                _id: c._id,
                name: c.name,
                display: c.display
            })));
            
            // Check for duplicate curriculum IDs and deduplicate if needed
            const curriculumIds = populatedCurriculums.map(c => c._id.toString());
            const uniqueIds = [...new Set(curriculumIds)];
            if (curriculumIds.length !== uniqueIds.length) {
                console.log('Duplicate curriculum IDs found, deduplicating...');
                // Update the course to remove duplicates
                await Course.findByIdAndUpdate(id, { 
                    $set: { 
                        curriculums: uniqueIds.map(id => new Types.ObjectId(id)) 
                    } 
                });
                console.log('Course curriculums deduplicated');
            }
        }

        if(!getCourse){
            logger.error("Course not found");
            return new serviceResponse<null>(false, 404, "Course not found", null);
        }

        // If user is not admin and course is not published, return 404
        if (!isAdmin && !getCourse.is_published) {
            logger.error("Course not found - draft course accessed by non-admin user");
            return new serviceResponse<null>(false, 404, "Course not found", null);
        }

        // If the course is hidden from this viewer's role, only admins or enrolled
        // users may access it (respects hidden_from; missing => 'all' = everyone).
        if (!isAdmin && !isEnrolled && isCourseHiddenForRole(getCourse.hidden, (getCourse as any).hidden_from, role)) {
            logger.error("Course not found - hidden course accessed by non-enrolled user");
            return new serviceResponse<null>(false, 404, "Course not found", null);
        }

        // Free-trial courses: the page stays visible (so users can see the preview and
        // tap "Start Free Trial"), but the curriculum content is locked unless the user
        // has an active (non-expired) enrollment/trial. This enforces "no access after
        // the trial ends" while still allowing the start-trial CTA.
        if (getCourse.free_trial && !isAdmin && !isEnrolled) {
            (getCourse as any).curriculums = [];
            (getCourse as any).content_locked = true;
        }

        console.log("Get Course By ID - Course found:", {
            _id: getCourse._id,
            title: getCourse.title,
            is_published: getCourse.is_published,
            hidden: getCourse.hidden,
            user_is_admin: isAdmin,
            user_is_enrolled: isEnrolled,
            user_id: userId
        });

        return new serviceResponse<{course:ICourse}>(true, 200, "Course fetched successfully", {course:getCourse});
    }

    updateCourse = async(id:string,userId:string,title?:string,description?:string,image_url?:string,duration_hours?:number,is_published?:boolean,types?:'live'|'video'|'webinar',trainers?:string[],price?:Array<{duration:number,durationType:'daily'|'weekly'|'monthly',amount:number}>,who_is_suitable_for?:string,program_structure?:string,hidden?:boolean,free_trial?:boolean,intro_video_url?:string,hidden_from?:'all'|'students'|'trainers',category?:string,partner_yoga_enabled?:boolean)=>{
        const checkProfile = await Profile.findById(userId).select("role");
        if(!checkProfile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false, 404, "Profile not found", null);
        }

        if(checkProfile.role !== "admin"){
            logger.error("User is not an admin");
            return new serviceResponse<null>(false, 403, "User is not an admin", null);
        }

        const getCourse = await Course.findById(id);
        if(!getCourse){
            logger.error("Course not found");
            return new serviceResponse<null>(false, 404, "Course not found", null);
        }
        
        if(title){
            getCourse.title = title;
        }

        if(description){
            getCourse.description = description;
        }
        
        if(image_url){
            getCourse.image_url = image_url;
        }

        if(duration_hours){
            getCourse.duration_hours = duration_hours;
        }

        if(is_published !== undefined){
            getCourse.is_published = is_published;
        }

        if(hidden !== undefined){
            console.log("Update Course Repository - Setting hidden:", hidden);
            getCourse.hidden = hidden;
        }

        if(hidden_from !== undefined){
            console.log("Update Course Repository - Setting hidden_from:", hidden_from);
            getCourse.hidden_from = hidden_from;
        }

        // hidden_from is only meaningful when the course is hidden. Once the final
        // hidden state is known, normalize it to 'all' for any non-hidden course so
        // no stale audience scope lingers. (Visibility checks already short-circuit
        // on !hidden, so this only tidies stored state — it changes no behaviour.)
        if(!getCourse.hidden){
            getCourse.hidden_from = 'all';
        }

        if(partner_yoga_enabled !== undefined){
            getCourse.partner_yoga_enabled = partner_yoga_enabled;
        }
        if(free_trial !== undefined){
            getCourse.free_trial = free_trial;
        }

        if(types !== undefined){
            console.log("Update Course Repository - Setting types:", types);
            getCourse.types = types;
        }

        if(price !== undefined){
            console.log("Update Course Repository - Setting price:", price);
            getCourse.price = price as any;
        }

        if(who_is_suitable_for !== undefined){
            console.log("Update Course Repository - Setting who_is_suitable_for:", who_is_suitable_for);
            getCourse.who_is_suitable_for = who_is_suitable_for;
        }

        if(program_structure !== undefined){
            console.log("Update Course Repository - Setting program_structure:", program_structure);
            getCourse.program_structure = program_structure;
        }

        if(intro_video_url !== undefined){
            console.log("Update Course Repository - Setting intro_video_url:", intro_video_url);
            getCourse.intro_video_url = intro_video_url;
        }

        // Handle trainer assignments
        if(trainers !== undefined){
            console.log("Update Course Repository - Updating trainers:", trainers);
            
            // Get current trainers
            const currentTrainers = getCourse.trainers || [];
            
            // Remove course from trainers who are no longer assigned
            const trainersToRemove = currentTrainers.filter(trainerId => !trainers.includes(trainerId));
            if(trainersToRemove.length > 0){
                await Profile.updateMany(
                    { _id: { $in: trainersToRemove } },
                    { $pull: { courses: id } }
                );
            }
            
            // Add course to new trainers
            const trainersToAdd = trainers.filter(trainerId => !currentTrainers.includes(trainerId));
            if(trainersToAdd.length > 0){
                await Profile.updateMany(
                    { _id: { $in: trainersToAdd } },
                    { $push: { courses: id } }
                );
            }
            
            // Update course trainers
            getCourse.trainers = trainers;
        }

        // Handle category change: keep the Category.courses back-reference in sync by
        // moving this course id from its previous category to the new one. Ignored when
        // category is not provided or unchanged (empty string never wipes the category).
        if(category !== undefined && category !== '' && String(getCourse.category ?? '') !== String(category)){
            console.log("Update Course Repository - Changing category to:", category);
            const previousCategory = getCourse.category;
            getCourse.category = category as any;
            if(previousCategory){
                await Category.findByIdAndUpdate(previousCategory, { $pull: { courses: id } });
            }
            await Category.findByIdAndUpdate(category, { $addToSet: { courses: id } });
        }


        const updateCourse = await getCourse.save();
        if(!updateCourse){
            logger.error("Course could not be updated");
            return new serviceResponse<null>(false, 500, "Course could not be updated", null);
        }

        return new serviceResponse<{course:ICourse}>(true, 200, "Course updated successfully", {course:updateCourse});
    }

    deleteCourse = async(id:string,userId:string)=>{
        
        const checkProfile = await Profile.findById(userId).select("role");
        if(!checkProfile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false, 404, "Profile not found", null);
        }
        
        if(checkProfile.role !== "admin"){
            logger.error("User is not an admin");
            return new serviceResponse<null>(false, 403, "User is not an admin", null);
        }

        // Use the cascade delete service
        const result = await CourseCascadeDeleteService.deleteCourseAndRelatedData(id);
        
        if(!result.success){
            logger.error(`Failed to delete course ${id}: ${result.error}`);
            return new serviceResponse<null>(false, 500, result.error || "Course could not be deleted", null);
        }

        logger.info(`Successfully deleted course ${id} and related data: ${JSON.stringify(result.deletedCounts)}`);
        return new serviceResponse<null>(true, 200, "Course and all related data deleted successfully", null);
    }

    getCourseDeletionSummary = async(id:string)=>{
        const summary = await CourseCascadeDeleteService.getDeletionSummary(id);
        if(!summary){
            logger.error("Course not found for deletion summary");
            return new serviceResponse<null>(false, 404, "Course not found", null);
        }
        
        return new serviceResponse<any>(true, 200, "Deletion summary retrieved successfully", summary);
    }
}

export default CourseRepository;
