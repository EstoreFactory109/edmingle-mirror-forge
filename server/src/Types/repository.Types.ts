import serviceResponse from "@/utils/serviceResponse";

export interface IAdminRepository{
    createUser:(first_name:string,last_name:string,email:string,phone:string,role:string,password:string)=>Promise<serviceResponse<any> | undefined>;
    loginUser:(email:string,password:string)=>Promise<serviceResponse<any> | undefined>;
    getAdminProfile:(adminId:string)=>Promise<serviceResponse<any> | undefined>;
    updateAdminProfile:(adminId:string,updateData:any)=>Promise<serviceResponse<any> | undefined>;
    verifyCurrentPassword:(adminId:string,currentPassword:string)=>Promise<serviceResponse<any> | undefined>;
    changePassword:(adminId:string,newPassword:string)=>Promise<serviceResponse<any> | undefined>;
}

export interface IStudentRepository{
    createUser:(first_name:string,last_name:string,email:string,phone:string,role:string,password:string,pregnancy_stage:string,trimester?:string,createdByAdmin?:boolean)=>Promise<serviceResponse<any> | undefined>;
    loginUser:(email:string,password:string)=>Promise<serviceResponse<any> | undefined>;
    getAllStudents:(afterId:string|undefined)=>Promise<serviceResponse<any> | undefined>;
    searchStudents:(searchQuery:string)=>Promise<serviceResponse<any> | undefined>;
    verifyCurrentPassword:(userId:string,currentPassword:string)=>Promise<serviceResponse<any> | undefined>;
    changePassword:(userId:string,newPassword:string)=>Promise<serviceResponse<any> | undefined>;
}

export interface ITrainerRepository{
    createUser:(userId:string,first_name:string,last_name:string,email:string,phone:string,role:string,password:string)=>Promise<serviceResponse<any> | undefined>;
    loginUser:(email:string,password:string)=>Promise<serviceResponse<any> | undefined>;
    getAllTrainers:(afterId:string|undefined,userId:string)=>Promise<serviceResponse<any> | undefined>;
    getTrainerProfile:(trainerId:string)=>Promise<serviceResponse<any> | undefined>;
    updateTrainerProfile:(trainerId:string,updateData:any)=>Promise<serviceResponse<any> | undefined>;
    getTrainerCourses:(trainerId:string)=>Promise<serviceResponse<any> | undefined>;
    getTrainerBatches:(trainerId:string)=>Promise<serviceResponse<any> | undefined>;
    verifyCurrentPassword:(trainerId:string,currentPassword:string)=>Promise<serviceResponse<any> | undefined>;
    changePassword:(trainerId:string,newPassword:string)=>Promise<serviceResponse<any> | undefined>;
}

export interface ICurriculumRepository{
    createCurriculum:(course_id:string,name:string,created_from?:string,display?:'all' | 'trainer' | 'student' | 'none')=>Promise<serviceResponse<any> | undefined>;
    getCurriculumById:(id:string)=>Promise<serviceResponse<any> | undefined>;
    getCurriculumsByCourseId:(course_id:string)=>Promise<serviceResponse<any> | undefined>;
    updateCurriculum:(id:string,userId:string,course_id:string,name:string,sectionCount:number,display?:'all' | 'trainer' | 'student' | 'none')=>Promise<serviceResponse<any> | undefined>;
    deleteCurriculum:(id:string)=>Promise<serviceResponse<any> | undefined>;
    getAllCurriculums:(page?:number,limit?:number)=>Promise<serviceResponse<any> | undefined>;
}

export interface ICurriculumSectionRepository{
    createSection:(userId:string,curriculum_id:string,name:string,description?:string,is_prerequisite?:boolean,section_order?:number,display?:string)=>Promise<serviceResponse<any> | undefined>;
    getSectionById:(id:string)=>Promise<serviceResponse<any> | undefined>;
    getSectionsByCurriculumId:(curriculum_id:string)=>Promise<serviceResponse<any> | undefined>;
    updateSection:(id:string,userId:string,updateData:any)=>Promise<serviceResponse<any> | undefined>;
    updateSectionAutomation:(id:string,userId:string,automationData:any)=>Promise<serviceResponse<any> | undefined>;
    cleanupMaterialSelectedOutsideRange:(curriculumId?:string)=>Promise<serviceResponse<any> | undefined>;
    deleteSection:(id:string)=>Promise<serviceResponse<any> | undefined>;
    reorderSections:(curriculum_id:string,sectionOrders:Array<{id:string,order:number}>)=>Promise<serviceResponse<any> | undefined>;
    enableVideoSchedulesAutomation:(sectionId:string,userId:string)=>Promise<serviceResponse<any> | undefined>;
    enableWebinarSchedulesAutomation:(sectionId:string,userId:string)=>Promise<serviceResponse<any> | undefined>;
    disableWebinarSchedulesAutomation:(sectionId:string,userId:string)=>Promise<serviceResponse<any> | undefined>;
}

export interface ICurriculumMaterialRepository{
    createMaterial:(userId:string,section_id:string,title:string,type?:string,description?:string,url?:string,content?:string,is_required?:boolean,material_order?:number,display?:string)=>Promise<serviceResponse<any> | undefined>;
    getMaterialById:(id:string)=>Promise<serviceResponse<any> | undefined>;
    getMaterialsBySectionId:(section_id:string)=>Promise<serviceResponse<any> | undefined>;
    updateMaterial:(id:string,userId:string,updateData:any)=>Promise<serviceResponse<any> | undefined>;
    deleteMaterial:(id:string)=>Promise<serviceResponse<any> | undefined>;
    reorderMaterials:(section_id:string,materialOrders:Array<{id:string,order:number}>)=>Promise<serviceResponse<any> | undefined>;
}

export interface ICommonLoginRepository {
    loginUser: (email: string, password: string) => Promise<serviceResponse<{ userId: string, email: string } | null>>;
}

export interface ICommonRepository {
    loginUser: (email: string, password: string) => Promise<serviceResponse<any> | undefined>;
    getAllUsers: (afterId: string | undefined) => Promise<serviceResponse<any> | undefined>;
    updateForgotPasswordOtp: (email: string, otp: string, otpExpiry: Date) => Promise<serviceResponse<any> | undefined>;
    getUserByEmail: (email: string) => Promise<serviceResponse<any> | undefined>;
    getForgotPasswordOtp: (email: string) => Promise<serviceResponse<any> | undefined>;
    clearForgotPasswordOtp: (email: string) => Promise<serviceResponse<any> | undefined>;
    verifyEmailAndPhone: (email: string, phone: string) => Promise<serviceResponse<any> | undefined>;
    resetPassword: (email: string, newPassword: string) => Promise<serviceResponse<any> | undefined>;
}

export interface IMandatoryInfoRepository{
    updateMandatoryInfo:(email:string,phone:string,pregnancy_stage:string,trimester?:string)=>Promise<serviceResponse<any> | undefined>;
}