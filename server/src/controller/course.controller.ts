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
import { filterByDisplay, filterCurriculumHierarchy } from "@/utils/displayFilter";
import Course from "@/models/Courses/course.model";
import CourseShareLink from "@/models/Courses/courseShareLink.model";
import crypto from "crypto";


class CourseController{
    private repository = new CourseRepository();
    private service = new CourseService(this.repository);

    createCourse = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const userId = req.User?.userId;
        const {title,description,duration_hours,category,is_published,types,trainers:trainersString,price,who_is_suitable_for,program_structure,intro_video_url,hidden,hidden_from,free_trial,partner_yoga_enabled}:{title:string,description:string,duration_hours:number,category:string,is_published?:boolean,types?:'live'|'video'|'webinar',trainers?:string,price?:string,who_is_suitable_for?:string,program_structure?:string,intro_video_url?:string,hidden?:boolean|string,hidden_from?:string,free_trial?:boolean|string,partner_yoga_enabled?:boolean|string} = req.body;
        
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
        
        // Parse price from JSON string
        let parsedPrice: Array<{duration:number,durationType:'daily'|'weekly'|'monthly',amount:number}> = [];
        if(price){
            try {
                parsedPrice = JSON.parse(price);
            } catch (error) {
                console.error("Error parsing price:", error);
                parsedPrice = [];
            }
        }
        
        // Parse hidden from string to boolean if needed
        const parsedHidden = typeof hidden === 'string' ? hidden === 'true' : !!hidden;
        const parsedFreeTrial = typeof free_trial === 'string' ? free_trial === 'true' : !!free_trial;
        const parsedPartnerYoga = typeof partner_yoga_enabled === 'string' ? partner_yoga_enabled === 'true' : !!partner_yoga_enabled;
        // Audience a hidden course is hidden from; default 'all'. Ignore invalid values.
        const parsedHiddenFrom: 'all'|'students'|'trainers' =
            (hidden_from === 'students' || hidden_from === 'trainers') ? hidden_from : 'all';
        
        console.log("Create Course Controller - Received data:", {
            title, description, duration_hours, category, is_published, types, trainers, price: parsedPrice, hidden: parsedHidden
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
        const image_url = await uploadToCloudinary(fileInput, fileData.mimetype);
        if(!image_url){
            logger.error("Image could not be uploaded");
            return res.status(400).json(new asyncError(400,"Image could not be uploaded",[]));
        }
        const createCourseResponse = await this.service.createCourseService(userId,title,description,image_url,duration_hours,userId,category,is_published,types,trainers,parsedPrice,who_is_suitable_for,program_structure,parsedHidden,parsedFreeTrial,intro_video_url,parsedHiddenFrom,parsedPartnerYoga);
        if(!createCourseResponse?.success){
            logger.error("Course could not be created");
            return res.status(createCourseResponse.status).json(new asyncError(createCourseResponse.status,createCourseResponse.message,[]));
        }

        return res.status(createCourseResponse.status).json(new asyncResponse(createCourseResponse.status,createCourseResponse.message,createCourseResponse.data));
    })

    getAllCourses = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        let afterId = req.nextTokenForCourse?.index?.toString();
        const userId = req.User?.userId; // Get userId from authenticated user (optional, can be null)
        console.log("Get All Courses Controller - User ID:", userId);
        console.log("Get All Courses Controller - User object:", req.User);
        
        const getAllCoursesResponse = await this.service.getAllCoursesService(afterId, userId);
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
        const userId = req.User?.userId; // Get userId from authenticated user (optional, can be null)
        const userRole = req.User?.role || 'student'; // Get user role, default to student
        console.log("Get Course By ID Controller - User ID:", userId);
        console.log("Get Course By ID Controller - User object:", req.User);
        console.log("Get Course By ID Controller - User role:", userRole);
        
        const getCourseByIdResponse = await this.service.getCourseByIdService(id, userId);
        if(!getCourseByIdResponse?.success){
            logger.error("Course could not be fetched");
            return res.status(getCourseByIdResponse.status).json(new asyncError(getCourseByIdResponse.status,getCourseByIdResponse.message,[]));
        }
        
        // Apply display filtering to curriculum data based on user role
        if (getCourseByIdResponse.data?.course?.curriculums) {
            console.log("Applying display filtering to curriculums for role:", userRole);
            const curriculumsToFilter = getCourseByIdResponse.data.course.curriculums as any[];
            const filteredCurriculums = curriculumsToFilter
                .map(curriculum => filterCurriculumHierarchy(curriculum, userRole, userId))
                .filter(curriculum => curriculum !== null); // Remove null results (hidden curriculums)
            
            console.log("Original curriculums count:", curriculumsToFilter.length);
            console.log("Filtered curriculums count:", filteredCurriculums.length);
            
            (getCourseByIdResponse.data.course as any).curriculums = filteredCurriculums;
        }
        
        return res.status(getCourseByIdResponse.status).json(new asyncResponse(getCourseByIdResponse.status,getCourseByIdResponse.message,getCourseByIdResponse.data));
    })

    getCourseByShareToken = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const token = String(req.params.token || '').trim();
        if(!token){
            return res.status(400).json(new asyncError(400,"Share token is required",[]));
        }

        const share = await CourseShareLink.findOneAndUpdate(
            { token, active: true },
            { $inc: { click_count: 1 }, $set: { last_clicked_at: new Date() } },
            { new: true }
        ).lean();
        if(!share){
            return res.status(404).json(new asyncError(404,"Course not found",[]));
        }

        const course = await Course.findById(share.course_id)
            .populate('category', '_id name')
            .populate('created_by', '_id first_name last_name')
            .populate('trainers', '_id first_name last_name')
            .populate({
                path: 'curriculums',
                populate: {
                    path: 'sections',
                    populate: { path: 'materials', model: 'CurriculumMaterial' }
                }
            });
        if(!course || !course.is_published){
            return res.status(404).json(new asyncError(404,"Course not found",[]));
        }

        if(course.curriculums){
            const filtered = (course.curriculums as any[])
                .map(curriculum => filterCurriculumHierarchy(curriculum, 'student', null))
                .filter(curriculum => curriculum !== null);
            (course as any).curriculums = filtered;
        }

        return res.status(200).json(new asyncResponse(200,"Course fetched successfully",{ course, share_token: token }));
    })

    generateCourseShareLink = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const userId = req.User?.userId;
        if(!userId){
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        if(req.User?.role !== 'admin'){
            return res.status(403).json(new asyncError(403,"Only admins can generate course share links",[]));
        }

        const courseId = String(req.params.id || req.body.course_id || '').trim();
        if(!courseId){
            return res.status(400).json(new asyncError(400,"Course ID is required",[]));
        }

        const course = await Course.findById(courseId).select('_id').lean();
        if(!course){
            return res.status(404).json(new asyncError(404,"Course not found",[]));
        }

        const existing = await CourseShareLink.findOne({ course_id: courseId, active: true }).lean();
        if(existing){
            return res.status(200).json(new asyncResponse(200,"Course share link fetched",{
                token: existing.token,
                url: `${req.protocol}://${req.get('host')}/course-link/${existing.token}`
            }));
        }

        let token = '';
        for(let i = 0; i < 5; i++){
            const candidate = crypto.randomBytes(9).toString('base64url');
            const taken = await CourseShareLink.exists({ token: candidate });
            if(!taken){ token = candidate; break; }
        }
        if(!token){
            return res.status(500).json(new asyncError(500,"Could not generate share link",[]));
        }

        const created = await CourseShareLink.create({ token, course_id: courseId, created_by: userId, active: true });
        return res.status(201).json(new asyncResponse(201,"Course share link generated",{
            token: created.token,
            url: `${req.protocol}://${req.get('host')}/course-link/${created.token}`
        }));
    })

    updateCourse = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const id = req.params.id;
        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        // image_url/trainers/is_published/hidden/free_trial may arrive either as native
        // JSON types (existing JSON-body callers) or as strings (multipart/form-data,
        // used when a new thumbnail file is attached) — parsed below to handle both.
        const {title,description,image_url,duration_hours,is_published:isPublishedInput,types,trainers:trainersInput,price,who_is_suitable_for,program_structure,intro_video_url,hidden:hiddenInput,hidden_from,free_trial:freeTrialInput,partner_yoga_enabled:partnerYogaInput,category}:{title?:string,description?:string,image_url?:string,duration_hours?:number,is_published?:boolean|string,types?:'live'|'video'|'webinar',trainers?:string[]|string,price?:string,who_is_suitable_for?:string,program_structure?:string,intro_video_url?:string,hidden?:boolean|string,hidden_from?:string,free_trial?:boolean|string,partner_yoga_enabled?:boolean|string,category?:string} = req.body;

        // Only accept a valid hidden_from; leave unchanged (undefined) otherwise.
        const parsedHiddenFrom: 'all'|'students'|'trainers'|undefined =
            (hidden_from === 'all' || hidden_from === 'students' || hidden_from === 'trainers') ? hidden_from : undefined;

        // Parse price from JSON string if provided
        let parsedPrice: Array<{duration:number,durationType:'daily'|'weekly'|'monthly',amount:number}> | undefined = undefined;
        if(price){
            try {
                parsedPrice = JSON.parse(price);
            } catch (error) {
                console.error("Error parsing price:", error);
                parsedPrice = [];
            }
        }

        // trainers arrives as a real array from a JSON body, or a JSON-encoded string
        // from multipart/form-data (like createCourse's trainersString).
        let trainers: string[] | undefined = undefined;
        if(Array.isArray(trainersInput)){
            trainers = trainersInput;
        } else if(typeof trainersInput === 'string' && trainersInput){
            try {
                trainers = JSON.parse(trainersInput);
            } catch (error) {
                console.error("Error parsing trainers:", error);
            }
        }

        // Booleans arrive as real booleans (JSON body) or "true"/"false" strings
        // (multipart/form-data). undefined stays undefined either way, so the
        // repository's `!== undefined` guards correctly leave the field unchanged.
        const toOptionalBool = (v: boolean|string|undefined): boolean|undefined =>
            v === undefined ? undefined : (typeof v === 'string' ? v === 'true' : v);
        const is_published = toOptionalBool(isPublishedInput);
        const hidden = toOptionalBool(hiddenInput);
        const free_trial = toOptionalBool(freeTrialInput);
        const partner_yoga_enabled = toOptionalBool(partnerYogaInput);

        // A newly attached thumbnail always wins over any image_url passed in the body.
        let finalImageUrl = image_url;
        if(req.file){
            const fileInput = req.file.buffer || req.file.path;
            const uploadedUrl = await uploadToCloudinary(fileInput, req.file.mimetype);
            if(!uploadedUrl){
                logger.error("Image could not be uploaded");
                return res.status(400).json(new asyncError(400,"Image could not be uploaded",[]));
            }
            finalImageUrl = uploadedUrl;
        }

        const updateCourseResponse = await this.service.updateCourseService(id,userId,title,description,finalImageUrl,duration_hours,is_published,types,trainers,parsedPrice,who_is_suitable_for,program_structure,hidden,free_trial,intro_video_url,parsedHiddenFrom,category,partner_yoga_enabled);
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

    getCourseDeletionSummary = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const id = req.params.id;
        if(!id){
            logger.error("Course ID not provided");
            return res.status(400).json(new asyncError(400,"Course ID is required",[]));
        }
        
        const summaryResponse = await this.service.getCourseDeletionSummaryService(id);
        if(!summaryResponse || !summaryResponse.success){
            logger.error("Could not get course deletion summary");
            return res.status(summaryResponse?.status || 500).json(new asyncError(summaryResponse?.status || 500,summaryResponse?.message || "Internal server error",[]));
        }
        
        return res.status(summaryResponse.status).json(new asyncResponse(summaryResponse.status,summaryResponse.message,summaryResponse.data));
    })
}

export default new CourseController();
