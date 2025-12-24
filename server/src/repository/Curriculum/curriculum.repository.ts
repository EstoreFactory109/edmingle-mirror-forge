import { ICurriculumRepository } from "@/Types/repository.Types";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import Curriculum from "@/models/Curriculum/curriculum.model";
import { Types } from "mongoose";
import User from "@/models/Profile/profile.model";
import Course from "@/models/Courses/course.model";

class CurriculumRepository implements ICurriculumRepository {

    createCurriculum = async (course_id: string, name: string, created_from?: string, display: string = 'all') => {
        try {
            // Validate course_id format
            if (!Types.ObjectId.isValid(course_id)) {
                logger.error("Invalid course ID format");
                return new serviceResponse<null>(false, 400, "Invalid course ID format", null);
            }

            const getUser = await User.findById(created_from).select("role");
            if(!getUser){
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            if(getUser.role !== "admin"){
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "User is not an admin", null);
            }

            // Verify that the course exists before creating the curriculum
            const course = await Course.findById(course_id);
            if (!course) {
                logger.error(`Course not found with ID: ${course_id}`);
                return new serviceResponse<null>(false, 404, "Course not found", null);
            }

            const curriculum = await Curriculum.create({
                course_id: new Types.ObjectId(course_id),
                name,
                created_from,
                sections: [],
                sections_count: 0,
                display
            });

            if (!curriculum) {
                logger.error("Curriculum could not be created");
                return new serviceResponse<null>(false, 400, "Curriculum could not be created", null);
            }

            // Update the course to add the curriculum ID
            try {
                const updateCourse = await Course.findByIdAndUpdate(
                    course_id, 
                    { $addToSet: { curriculums: curriculum._id } }, 
                    { new: true }
                );
                
                if(!updateCourse){
                    // If course update fails, delete the curriculum we just created to maintain consistency
                    await Curriculum.findByIdAndDelete(curriculum._id);
                    logger.error(`Course could not be updated. Rolled back curriculum creation for ID: ${curriculum._id}`);
                    return new serviceResponse<null>(false, 500, "Course could not be updated. The course may have been deleted.", null);
                }
            } catch (updateError: any) {
                // If course update fails, delete the curriculum we just created to maintain consistency
                await Curriculum.findByIdAndDelete(curriculum._id);
                logger.error(`Error updating course: ${updateError.message}. Rolled back curriculum creation for ID: ${curriculum._id}`);
                return new serviceResponse<null>(false, 500, `Course could not be updated: ${updateError.message}`, null);
            }

            logger.info(`Curriculum created successfully with ID: ${curriculum._id}`);
            return new serviceResponse<any>(true, 201, "Curriculum created successfully", curriculum);
        } catch (error: any) {
            logger.error(`Error creating curriculum: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    getCurriculumById = async (id: string) => {
        try {
            if (!Types.ObjectId.isValid(id)) {
                logger.error("Invalid curriculum ID format");
                return new serviceResponse<null>(false, 400, "Invalid curriculum ID format", null);
            }

            const curriculum = await Curriculum.findById(id)
                .populate({
                    path: 'sections',
                    populate: {
                        path: 'materials',
                        model: 'CurriculumMaterial'
                    }
                });

            if (!curriculum) {
                logger.error(`Curriculum not found with ID: ${id}`);
                return new serviceResponse<null>(false, 404, "Curriculum not found", null);
            }

            return new serviceResponse<any>(true, 200, "Curriculum retrieved successfully", curriculum);
        } catch (error: any) {
            logger.error(`Error retrieving curriculum: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    getCurriculumsByCourseId = async (course_id: string) => {
        try {
            if (!Types.ObjectId.isValid(course_id)) {
                logger.error("Invalid course ID format");
                return new serviceResponse<null>(false, 400, "Invalid course ID format", null);
            }

            const curriculums = await Curriculum.find({ course_id: new Types.ObjectId(course_id) })
                .populate({
                    path: 'sections',
                    populate: {
                        path: 'materials',
                        model: 'CurriculumMaterial'
                    }
                })
                .sort({ createdAt: -1 });

            return new serviceResponse<any>(true, 200, "Curriculums retrieved successfully", curriculums);
        } catch (error: any) {
            logger.error(`Error retrieving curriculums: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    updateCurriculum = async (id: string, userId: string, course_id: string, name: string, sectionCount: number, display?: 'all' | 'trainer' | 'student' | 'none') => {
        try {

            // Validate user ID format
            if (!Types.ObjectId.isValid(userId)) {
                logger.error("Invalid user ID format");
                return new serviceResponse<null>(false, 400, "Invalid user ID format", null);
            }

            const getUser = await User.findById(userId).select("role");
            if(!getUser){
                logger.error("User not found");
                return new serviceResponse<null>(false, 404, "User not found", null);
            }
            if(getUser.role !== "admin"){
                logger.error("User is not an admin");
                return new serviceResponse<null>(false, 403, "User is not an admin", null);
            }

            // Validate curriculum ID format
            if (!Types.ObjectId.isValid(id)) {
                logger.error("Invalid curriculum ID format");
                return new serviceResponse<null>(false, 400, "Invalid curriculum ID format", null);
            }

            const curriculum = await Curriculum.findById(id);
            if(!curriculum){
                logger.error("Curriculum not found");
                return new serviceResponse<null>(false, 404, "Curriculum not found", null);
            }

            if(course_id){
                // Validate course_id format before creating ObjectId
                if (!Types.ObjectId.isValid(course_id)) {
                    logger.error("Invalid course_id format");
                    return new serviceResponse<null>(false, 400, "Invalid course_id format", null);
                }
                curriculum.course_id = new Types.ObjectId(course_id);
                const updateCourse = await Course.findByIdAndUpdate(course_id, { $addToSet: { curriculums: curriculum._id } }, { new: true });
                if(!updateCourse){
                    logger.error("Course could not be updated");
                    return new serviceResponse<null>(false, 500, "Course could not be updated", null);
                }
            }
            if(name){
                curriculum.name = name;
            }
            if(sectionCount){
                curriculum.sections_count = sectionCount;
            }
            if(display){
                curriculum.display = display;
            }

            const updateCurriculum = await curriculum.save();
            if(!updateCurriculum){
                logger.error("Curriculum could not be updated");
                return new serviceResponse<null>(false, 500, "Curriculum could not be updated", null);
            }

            return new serviceResponse<any>(true, 200, "Curriculum updated successfully", updateCurriculum);
        } catch (error: any) {
            logger.error(`Error updating curriculum: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    deleteCurriculum = async (id: string) => {
        try {
            if (!Types.ObjectId.isValid(id)) {
                logger.error("Invalid curriculum ID format");
                return new serviceResponse<null>(false, 400, "Invalid curriculum ID format", null);
            }

            // First, find the curriculum to get the course_id before deleting
            const curriculum = await Curriculum.findById(id);

            if (!curriculum) {
                logger.error(`Curriculum not found with ID: ${id}`);
                return new serviceResponse<null>(false, 404, "Curriculum not found", null);
            }

            // Remove the curriculum from the Course's curriculums array
            if (curriculum.course_id) {
                await Course.findByIdAndUpdate(
                    curriculum.course_id,
                    { $pull: { curriculums: new Types.ObjectId(id) } },
                    { new: true }
                );
                logger.info(`Removed curriculum ${id} from course ${curriculum.course_id}`);
            }

            // Now delete the curriculum
            await Curriculum.findByIdAndDelete(id);

            logger.info(`Curriculum deleted successfully with ID: ${id}`);
            return new serviceResponse<null>(true, 200, "Curriculum deleted successfully", null);
        } catch (error: any) {
            logger.error(`Error deleting curriculum: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }

    getAllCurriculums = async (page: number = 1, limit: number = 10) => {
        try {
            const skip = (page - 1) * limit;
            
            const curriculums = await Curriculum.find()
                .populate({
                    path: 'sections',
                    populate: {
                        path: 'materials',
                        model: 'CurriculumMaterial'
                    }
                })
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit);

            const total = await Curriculum.countDocuments();

            const result = {
                curriculums,
                pagination: {
                    currentPage: page,
                    totalPages: Math.ceil(total / limit),
                    totalItems: total,
                    itemsPerPage: limit
                }
            };

            return new serviceResponse<any>(true, 200, "Curriculums retrieved successfully", result);
        } catch (error: any) {
            logger.error(`Error retrieving curriculums: ${error.message}`);
            return new serviceResponse<null>(false, 500, "Internal server error", null);
        }
    }
}

export default CurriculumRepository;
