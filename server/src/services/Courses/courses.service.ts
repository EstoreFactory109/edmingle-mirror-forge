import CourseRepository from "@/repository/Course/course.repository";

class CoursesService{
    private repository:CourseRepository;

    constructor(repository:CourseRepository){
        this.repository = repository;
    }

    createCourseService = async(userId:string,title:string,description:string,image_url:string,duration_hours:number,created_by:string,category:string)=>{
        return await this.repository.createCourse(userId,title,description,image_url,duration_hours,created_by,category);
    }

    getAllCoursesService = async(afterId:string | undefined)=>{
        return await this.repository.getAllCourses(afterId);
    }
    
    getCourseByIdService = async(id:string)=>{
        return await this.repository.getCourseById(id);
    }

    updateCourseService = async(id:string,userId:string,title?:string,description?:string,image_url?:string,duration_hours?:number)=>{
        return await this.repository.updateCourse(id,userId,title,description,image_url,duration_hours);
    }
    
    deleteCourseService = async(id:string,userId:string)=>{
        return await this.repository.deleteCourse(id,userId);
    }
}

export default CoursesService;
