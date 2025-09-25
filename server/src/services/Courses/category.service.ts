import CategoryRepository from "@/repository/Course/category.repository";


class CategoryService{
    private repository:CategoryRepository;

    constructor(repository:CategoryRepository){
        this.repository = repository;
    }

    createCategoryService = async(name:string,description:string,userId:string)=>{
        return await this.repository.createCategory(name,description,userId);
    }

    getAllCategoriesService = async(afterId:string | undefined)=>{
        return await this.repository.getAllCategories(afterId);
    }
    
    getCategoryByIdService = async(id:string)=>{
        return await this.repository.getCategoryById(id);
    }

    deleteCategoryService = async(id:string,userId:string)=>{
        return await this.repository.deleteCategory(id,userId);
    }
    
    updateCategoryService = async(id:string,userId:string,name?:string,description?:string)=>{
        return await this.repository.updateCategory(id,userId,name,description);
    }
}

export default CategoryService;