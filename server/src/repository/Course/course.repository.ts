import Course from "@/models/Courses/course.model";
import Category from "@/models/Courses/categories.model";
import Profile from "@/models/Profile/profile.model";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import { ICourse } from "@/Types/Models.Types";

class CourseRepository{
    createCourse = async (userId:string,title:string,description:string,image_url:string,duration_hours:number,created_by:string,category:string)=>{

        const checkProfile = await Profile.findById(userId).select("role");
        if(!checkProfile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false, 404, "Profile not found", null);
        }

        if(checkProfile.role !== "admin"){
            logger.error("User is not an admin");
            return new serviceResponse<null>(false, 403, "User is not an admin", null);
        }

        const course = await Course.create({title,description,image_url,duration_hours,created_by,category});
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

        return new serviceResponse<{course:ICourse}>(true, 200, "Course created successfully", {course:course});
    }

    getAllCourses = async(afterId:string | undefined)=>{
        let getCourses = [];
        if(!afterId){
            getCourses = await Course.find().sort({_id:-1}).limit(10);
        }else{
            getCourses = await Course.find({_id:{$gt:afterId}}).sort({_id:-1}).limit(10);
        }

        if(!getCourses || getCourses.length === 0){
            logger.error("Courses could not be fetched");
            return new serviceResponse<null>(false, 404, "Courses not found", null);
        }

        return new serviceResponse<{courses:ICourse[]}>(true, 200, "Courses fetched successfully", {courses:getCourses});
    }

    getCourseById = async(id:string)=>{
        const getCourse = await Course.findById(id)
                            .populate('category', '_id name')
                            .populate('created_by', '_id first_name last_name');

        if(!getCourse){
            logger.error("Course not found");
            return new serviceResponse<null>(false, 404, "Course not found", null);
        }

        return new serviceResponse<{course:ICourse}>(true, 200, "Course fetched successfully", {course:getCourse});
    }

    updateCourse = async(id:string,userId:string,title?:string,description?:string,image_url?:string,duration_hours?:number)=>{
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
    }
}

export default CourseRepository;