import CourseRepository from "@/repository/Course/course.repository";

class CoursesService{
    private repository:CourseRepository;

    constructor(repository:CourseRepository){
        this.repository = repository;
    }

    createCourseService = async(userId:string,title:string,description:string,image_url:string,duration_hours:number,created_by:string,category:string,is_published?:boolean,types?:'live'|'video'|'webinar',trainers?:string[],price?:Array<{duration:number,durationType:'daily'|'weekly'|'monthly',amount:number}>,who_is_suitable_for?:string,program_structure?:string,hidden?:boolean,free_trial?:boolean,intro_video_url?:string,hidden_from?:'all'|'students'|'trainers',partner_yoga_enabled?:boolean)=>{
        return await this.repository.createCourse(userId,title,description,image_url,duration_hours,created_by,category,is_published,types,trainers,price,who_is_suitable_for,program_structure,hidden,free_trial,intro_video_url,hidden_from,partner_yoga_enabled);
    }

    getAllCoursesService = async(afterId:string | undefined, userId?: string)=>{
        return await this.repository.getAllCourses(afterId, userId);
    }
    
    getCourseByIdService = async(id:string, userId?: string)=>{
        return await this.repository.getCourseById(id, userId);
    }

    updateCourseService = async(id:string,userId:string,title?:string,description?:string,image_url?:string,duration_hours?:number,is_published?:boolean,types?:'live'|'video'|'webinar',trainers?:string[],price?:Array<{duration:number,durationType:'daily'|'weekly'|'monthly',amount:number}>,who_is_suitable_for?:string,program_structure?:string,hidden?:boolean,free_trial?:boolean,intro_video_url?:string,hidden_from?:'all'|'students'|'trainers',category?:string,partner_yoga_enabled?:boolean)=>{
        return await this.repository.updateCourse(id,userId,title,description,image_url,duration_hours,is_published,types,trainers,price,who_is_suitable_for,program_structure,hidden,free_trial,intro_video_url,hidden_from,category,partner_yoga_enabled);
    }
    
    deleteCourseService = async(id:string,userId:string)=>{
        return await this.repository.deleteCourse(id,userId);
    }

    getCourseDeletionSummaryService = async(id:string)=>{
        return await this.repository.getCourseDeletionSummary(id);
    }
}

export default CoursesService;
