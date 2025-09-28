import asyncHandler from "@/utils/asynchandler";
import {Request,Response} from "express";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import logger from "@/utils/logger";
import CategoryService from "@/services/Courses/category.service";
import CategoryRepository from "@/repository/Course/category.repository";
import { NextTokens } from "@/utils/tokens";

class CategoryController{
    private repository = new CategoryRepository();
    private service = new CategoryService(this.repository);

    createCategory = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const userId = req.User?.userId;
        const {name,description} = req.body;
    
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
    
        if(!name || !description){
            logger.error("All fields are required");
            return res.status(400).json(new asyncError(400,"All fields are required",[]));
        }
    
        const createCategoryResponse = await this.service.createCategoryService(name,description,userId);
        if(!createCategoryResponse?.success){
            logger.error("Category could not be created");
            return res.status(createCategoryResponse.status).json(new asyncError(createCategoryResponse.status,createCategoryResponse.message,[]));
        }
        return res.status(createCategoryResponse.status).json(new asyncResponse(createCategoryResponse.status,createCategoryResponse.message,createCategoryResponse.data));
    })

    getAllCategories = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const afterId = req.nextTokenForCategory?.index?.toString();
        const getAllCategoriesResponse = await this.service.getAllCategoriesService(afterId);
        if(!getAllCategoriesResponse?.success){
            logger.error("Categories could not be fetched");
            return res.status(getAllCategoriesResponse.status).json(new asyncError(getAllCategoriesResponse.status,getAllCategoriesResponse.message,[]));
        }
        
        // Generate next token if there are categories
        let nextTokenStr = null;
        if(getAllCategoriesResponse.data?.categories && getAllCategoriesResponse.data.categories.length > 0){
            const lastCategory = getAllCategoriesResponse.data.categories[getAllCategoriesResponse.data.categories.length - 1];
            const nextToken = new NextTokens(lastCategory._id as string);
            nextTokenStr = nextToken.generateNextToken();
        }
        
        return res.status(getAllCategoriesResponse.status).json(new asyncResponse(
            getAllCategoriesResponse.status,
            getAllCategoriesResponse.message,
            {
                ...getAllCategoriesResponse.data,
                nextToken: nextTokenStr
            }
        ));
    })

    getCategoryById = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const id = req.params.id;
        const getCategoryByIdResponse = await this.service.getCategoryByIdService(id);
        if(!getCategoryByIdResponse?.success){
            logger.error("Category could not be fetched");
            return res.status(getCategoryByIdResponse.status).json(new asyncError(getCategoryByIdResponse.status,getCategoryByIdResponse.message,[]));
        }
        return res.status(getCategoryByIdResponse.status).json(new asyncResponse(getCategoryByIdResponse.status,getCategoryByIdResponse.message,getCategoryByIdResponse.data));
    })

    deleteCategory = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const id = req.body.id || req.params.id;
        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        const deleteCategoryResponse = await this.service.deleteCategoryService(id,userId);
        if(!deleteCategoryResponse?.success){
            logger.error("Category could not be deleted");
            return res.status(deleteCategoryResponse.status).json(new asyncError(deleteCategoryResponse.status,deleteCategoryResponse.message,[]));
        }
        return res.status(deleteCategoryResponse.status).json(new asyncResponse(deleteCategoryResponse.status,deleteCategoryResponse.message,deleteCategoryResponse.data));
    })

    updateCategory = asyncHandler(async(req:Request,res:Response):Promise<Response>=>{
        const id = req.params.id;
        const userId = req.User?.userId;
        if(!userId){
            logger.error("User not authenticated");
            return res.status(401).json(new asyncError(401,"User not authenticated",[]));
        }
        const {name,description} = req.body;
        const updateCategoryResponse = await this.service.updateCategoryService(id,userId,name,description);
        if(!updateCategoryResponse?.success){
            logger.error("Category could not be updated");
            return res.status(updateCategoryResponse.status).json(new asyncError(updateCategoryResponse.status,updateCategoryResponse.message,[]));
        }
        return res.status(updateCategoryResponse.status).json(new asyncResponse(updateCategoryResponse.status,updateCategoryResponse.message,updateCategoryResponse.data));
    })
}

export default new CategoryController();