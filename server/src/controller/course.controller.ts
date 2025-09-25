import CourseService from "@/services/Courses/courses.service";
import CourseRepository from "@/repository/Course/course.repository";
import logger from "@/utils/logger";
import {Request,Response} from "express";
import "@/Types/requests.d";
import asyncHandler from "@/utils/asynchandler";
import asyncError from "@/utils/asyncError";
import asyncResponse from "@/utils/asyncResponse";
import { NextTokens } from "@/utils/tokens";


class CourseController{
    private repository = new CourseRepository();
    private service = new CourseService(this.repository);

    createCourse = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const userId = req.User?.userId;
        const {title,description,image_url,duration_hours,category}:{title:string,description:string,image_url:string,duration_hours:number,category:string} = req.body;
        
        if(!req.User){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        if(!title || !description || !image_url || !duration_hours  || !category){
            console.log(title,description,image_url,duration_hours,category);
            logger.error("All fields are required");
            return res.status(400).json(new asyncError(400,"All fields are required",[]));
        }
        const createCourseResponse = await this.service.createCourseService(userId,title,description,image_url,duration_hours,userId,category);
        if(!createCourseResponse?.success){
            logger.error("Course could not be created");
            return res.status(createCourseResponse.status).json(new asyncError(createCourseResponse.status,createCourseResponse.message,[]));
        }

        return res.status(createCourseResponse.status).json(new asyncResponse(createCourseResponse.status,createCourseResponse.message,createCourseResponse.data));
    })

    getAllCourses = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        let afterId = req.nextTokenForCourse?.index?.toString();
        console.log(afterId);
        const getAllCoursesResponse = await this.service.getAllCoursesService(afterId);
        if(!getAllCoursesResponse?.success){
            logger.error("Courses could not be fetched");
            return res.status(getAllCoursesResponse.status).json(new asyncError(getAllCoursesResponse.status,getAllCoursesResponse.message,[]));
        }
        console.log(getAllCoursesResponse.data?.courses);

        const nextToken = new NextTokens(getAllCoursesResponse.data?.courses[0]._id as string )
        const nextTokenResponse = nextToken.generateNextToken();
        if(!nextTokenResponse){
            logger.error("NextToken could not be generated");
            return res.status(400).json(new asyncError(400,"NextToken could not be generated",[]));
        }
        res.cookie("nextTokenForCourse",nextTokenResponse,{httpOnly:true,secure:true});
        return res.status(getAllCoursesResponse.status).json(new asyncResponse(getAllCoursesResponse.status,getAllCoursesResponse.message,getAllCoursesResponse.data));
    })

    getCourseById = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const id = req.params.id;
        const getCourseByIdResponse = await this.service.getCourseByIdService(id);
        if(!getCourseByIdResponse?.success){
            logger.error("Course could not be fetched");
            return res.status(getCourseByIdResponse.status).json(new asyncError(getCourseByIdResponse.status,getCourseByIdResponse.message,[]));
        }
        return res.status(getCourseByIdResponse.status).json(new asyncResponse(getCourseByIdResponse.status,getCourseByIdResponse.message,getCourseByIdResponse.data));
    })

    updateCourse = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const id = req.params.id;
        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }           
        const {title,description,image_url,duration_hours} = req.body;
        const updateCourseResponse = await this.service.updateCourseService(id,userId,title,description,image_url,duration_hours);
        if(!updateCourseResponse?.success){
            logger.error("Course could not be updated");
            return res.status(updateCourseResponse.status).json(new asyncError(updateCourseResponse.status,updateCourseResponse.message,[]));
        }
        return res.status(updateCourseResponse.status).json(new asyncResponse(updateCourseResponse.status,updateCourseResponse.message,updateCourseResponse.data));
    })

    deleteCourse = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const id = req.params.id;
        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        const deleteCourseResponse = await this.service.deleteCourseService(id,userId);
        if(!deleteCourseResponse || !deleteCourseResponse.success){
            logger.error("Course could not be deleted");
            return res.status(deleteCourseResponse?.status || 500).json(new asyncError(deleteCourseResponse?.status || 500,deleteCourseResponse?.message || "Internal server error",[]));
        }
        return res.status(deleteCourseResponse.status).json(new asyncResponse(deleteCourseResponse.status,deleteCourseResponse.message,deleteCourseResponse.data));
    })
}

export default new CourseController();