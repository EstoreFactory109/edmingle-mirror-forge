import CourseService from "@/services/Courses/courses.service";
import CourseRepository from "@/repository/Course/course.repository";
import logger from "@/utils/logger";
import {Request,Response} from "express";
import "@/Types/requests.d";
import asyncHandler from "@/utils/asynchandler";
import asyncError from "@/utils/asyncError";
import asyncResponse from "@/utils/asyncResponse";
import { NextTokens } from "@/utils/tokens";
import uploadToCloudinary from "@/services/cloudinary/cloudinary";


class CourseController{
    private repository = new CourseRepository();
    private service = new CourseService(this.repository);

    createCourse = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const userId = req.User?.userId;
        const {title,description,duration_hours,category,is_published,types,trainers:trainersString,price}:{title:string,description:string,duration_hours:number,category:string,is_published?:boolean,types?:'live'|'video',trainers?:string,price?:number} = req.body;
        
        // Parse trainers from JSON string
        let trainers: string[] = [];
        if(trainersString){
            try {
                trainers = JSON.parse(trainersString);
            } catch (error) {
                console.error("Error parsing trainers:", error);
                trainers = [];
            }
        }
        
        console.log("Create Course Controller - Received data:", {
            title, description, duration_hours, category, is_published, types, trainers, price
        });

        const fileData = req.file;
        
        if(!req.User){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        if(!title || !description || !fileData || !duration_hours  || !category){
            logger.error("All fields are required");
            return res.status(400).json(new asyncError(400,"All fields are required",[]));
        }

        // Handle both file path (local) and buffer (serverless)
        const fileInput = fileData.buffer || fileData.path;
        const image_url = await uploadToCloudinary(fileInput);
        if(!image_url){
            logger.error("Image could not be uploaded");
            return res.status(400).json(new asyncError(400,"Image could not be uploaded",[]));
        }
        const createCourseResponse = await this.service.createCourseService(userId,title,description,image_url,duration_hours,userId,category,is_published,types,trainers,price);
        if(!createCourseResponse?.success){
            logger.error("Course could not be created");
            return res.status(createCourseResponse.status).json(new asyncError(createCourseResponse.status,createCourseResponse.message,[]));
        }

        return res.status(createCourseResponse.status).json(new asyncResponse(createCourseResponse.status,createCourseResponse.message,createCourseResponse.data));
    })

    getAllCourses = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        let afterId = req.nextTokenForCourse?.index?.toString();
        const getAllCoursesResponse = await this.service.getAllCoursesService(afterId);
        if(!getAllCoursesResponse?.success){
            logger.error("Courses could not be fetched");
            return res.status(getAllCoursesResponse.status).json(new asyncError(getAllCoursesResponse.status,getAllCoursesResponse.message,[]));
        }

        // Generate next token if there are courses
        let nextTokenStr = null;
        if(getAllCoursesResponse.data?.courses && getAllCoursesResponse.data.courses.length > 0){
            const lastCourse = getAllCoursesResponse.data.courses[getAllCoursesResponse.data.courses.length - 1];
            const nextToken = new NextTokens(lastCourse._id as string);
            nextTokenStr = nextToken.generateNextToken();
        }
        
        return res.status(getAllCoursesResponse.status).json(new asyncResponse(
            getAllCoursesResponse.status,
            getAllCoursesResponse.message,
            {
                ...getAllCoursesResponse.data,
                nextToken: nextTokenStr
            }
        ));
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
        const {title,description,image_url,duration_hours,is_published,types,trainers,price} = req.body;
        
        console.log("Update Course Controller - Received data:", {
            id, title, description, image_url, duration_hours, is_published, types, trainers, price
        });
        
        const updateCourseResponse = await this.service.updateCourseService(id,userId,title,description,image_url,duration_hours,is_published,types,trainers,price);
        if(!updateCourseResponse?.success){
            logger.error("Course could not be updated");
            return res.status(updateCourseResponse.status).json(new asyncError(updateCourseResponse.status,updateCourseResponse.message,[]));
        }
        return res.status(updateCourseResponse.status).json(new asyncResponse(updateCourseResponse.status,updateCourseResponse.message,updateCourseResponse.data));
    })

    deleteCourse = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const id = req.body.id || req.params.id;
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