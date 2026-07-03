import Profile from "@/models/Profile/profile.model";
import Category from "@/models/Courses/categories.model";
import logger from "@/utils/logger";
import serviceResponse from "@/utils/serviceResponse";
import {ICategory} from "@/Types/Models.Types";

class CategoryRepository{
    createCategory = async (name:string,description:string,userId:string) => {
        const checkProfile = await Profile.findById(userId).select("role");
        if(!checkProfile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false, 404, "Profile not found", null);
        }

        if(checkProfile.role !== "admin"){
            logger.error("User is not an admin");
            return new serviceResponse<null>(false, 403, "User is not an admin", null);
        }

        let category;
        try {
            category = await Category.create({name,description});
        } catch (err: any) {
            // The `name` index is unique — a duplicate name throws E11000. Return a
            // clean 409 instead of letting it bubble up as an unhandled 500.
            if (err?.code === 11000) {
                logger.error(`Duplicate category name: ${name}`);
                return new serviceResponse<null>(false, 409, "A category with this name already exists", null);
            }
            throw err;
        }
        if(!category){
            logger.error("Category could not be created");
            return new serviceResponse<null>(false, 500, "Category could not be created", null);
        }

        return new serviceResponse<{category:ICategory}>(true, 200, "Category created successfully", {category:category});
    }

    getAllCategories = async(afterId:string | undefined)=>{
        let getCategories = [];
        if(!afterId){
            getCategories = await Category.find().sort({_id:-1}).limit(10);
        }else{
            getCategories = await Category.find({_id:{$gt:afterId}}).sort({_id:-1}).limit(10);
        }
        if(!getCategories || getCategories.length === 0){
            logger.error("Categories could not be fetched");
            return new serviceResponse<null>(false, 404, "Categories not found", null);
        }

        return new serviceResponse<{categories:ICategory[]}>(true, 200, "Categories fetched successfully", {categories:getCategories});
    }

    getCategoryById = async(id:string)=>{

        const getCategory = await Category.findById(id);
        if(!getCategory){
            logger.error("Category not found");
            return new serviceResponse<null>(false, 404, "Category not found", null);
        }

        return new serviceResponse<{category:ICategory}>(true, 200, "Category fetched successfully", {category:getCategory});
    }

    deleteCategory = async(id:string,userId:string)=>{
        
        const checkProfile = await Profile.findById(userId).select("role");
        if(!checkProfile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false, 404, "Profile not found", null);
        }

        if(checkProfile.role !== "admin"){
            logger.error("User is not an admin");
            return new serviceResponse<null>(false, 403, "User is not an admin", null);
        }

        const deleteCategory = await Category.findByIdAndDelete(id);
        if(!deleteCategory){
            logger.error("Category could not be deleted");
            return new serviceResponse<null>(false, 500, "Category could not be deleted", null);
        }

        return new serviceResponse<null>(true, 200, "Category deleted successfully", null);
    }

    updateCategory = async(id:string,userId:string,name?:string,description?:string)=>{

        const checkProfile = await Profile.findById(userId).select("role");
        if(!checkProfile){
            logger.error("Profile not found");
            return new serviceResponse<null>(false, 404, "Profile not found", null);
        }

        if(checkProfile.role !== "admin"){
            logger.error("User is not an admin");
            return new serviceResponse<null>(false, 403, "User is not an admin", null);
        }

        const getCategory = await Category.findById(id);

        if(!getCategory){
            logger.error("Category not found");
            return new serviceResponse<null>(false, 404, "Category not found", null);
        }
        
        if(name){
            getCategory.name = name;
        }

        if(description){
            getCategory.description = description;
        }
        
        let updateCategory;
        try {
            updateCategory = await getCategory.save();
        } catch (err: any) {
            // Renaming to a name that already exists throws E11000 on the unique
            // `name` index — return a clean 409 rather than an unhandled 500.
            if (err?.code === 11000) {
                logger.error(`Duplicate category name on update: ${name}`);
                return new serviceResponse<null>(false, 409, "A category with this name already exists", null);
            }
            throw err;
        }

        if(!updateCategory){
            logger.error("Category could not be updated");
            return new serviceResponse<null>(false, 500, "Category could not be updated", null);
        }

        return new serviceResponse<{category:ICategory}>(true, 200, "Category updated successfully", {category:updateCategory});
    }
}

export default CategoryRepository;