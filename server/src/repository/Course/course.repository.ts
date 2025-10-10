import Course from "@/models/Courses/course.model";
import Category from "@/models/Courses/categories.model";
import Profile from "@/models/Profile/profile.model";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import { ICourse } from "@/Types/Models.Types";

class CourseRepository{
    createCourse = async (userId:string,title:string,description:string,image_url:string,duration_hours:number,created_by:string,category:string,is_published?:boolean,types?:'live'|'video',trainers?:string[],price?:number)=>{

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
            title, description, image_url, duration_hours, created_by, category, is_published, types, trainers, price
        });
        
        const course = await Course.create({title,description,image_url,duration_hours,created_by,category,is_published: is_published || false,types: types || 'live',trainers: trainers || [],price: price || 0});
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

    getAllCourses = async(afterId:string | undefined)=>{
        let getCourses = [];
        if(!afterId){
            getCourses = await Course.find().populate('trainers', '_id first_name last_name').populate('category', '_id name').sort({_id:-1}).limit(10);
        }else{
            getCourses = await Course.find({_id:{$gt:afterId}}).populate('trainers', '_id first_name last_name').populate('category', '_id name').sort({_id:-1}).limit(10);
        }
        if(!getCourses || getCourses.length === 0){
            logger.error("Courses could not be fetched");
            return new serviceResponse<null>(false, 404, "Courses not found", null);
        }

        console.log("Get All Courses - Total courses found:", getCourses.length);
        console.log("Get All Courses - Sample course data:", getCourses[0] ? {
            _id: getCourses[0]._id,
            title: getCourses[0].title,
            types: getCourses[0].types,
            duration_hours: getCourses[0].duration_hours
        } : "No courses found");

        return new serviceResponse<{courses:ICourse[]}>(true, 200, "Courses fetched successfully", {courses:getCourses});
    }

    getCourseById = async(id:string)=>{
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

        if(!getCourse){
            logger.error("Course not found");
            return new serviceResponse<null>(false, 404, "Course not found", null);
        }

        return new serviceResponse<{course:ICourse}>(true, 200, "Course fetched successfully", {course:getCourse});
    }

    updateCourse = async(id:string,userId:string,title?:string,description?:string,image_url?:string,duration_hours?:number,is_published?:boolean,types?:'live'|'video',trainers?:string[],price?:number)=>{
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

        if(types !== undefined){
            console.log("Update Course Repository - Setting types:", types);
            getCourse.types = types;
        }

        if(price !== undefined){
            console.log("Update Course Repository - Setting price:", price);
            getCourse.price = price;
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

        const deleteCourse = await Course.findByIdAndDelete(id);
        if(!deleteCourse){
            logger.error("Course could not be deleted");
            return new serviceResponse<null>(false, 500, "Course could not be deleted", null);
        }
        
        return new serviceResponse<null>(true, 200, "Course deleted successfully", null);
    }
}

export default CourseRepository;