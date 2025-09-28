import express from "express";
import categoryController from "@/controller/category.controller";
import authenticate from "@/middleware/auth/auth.middleware";
import nextTokenMiddlewareForCategory from "@/middleware/NextToken/nextTokenForCategory.middleware";

const router=express.Router();

router.post("/create-category",authenticate,categoryController.createCategory);
router.get("/all-categories",nextTokenMiddlewareForCategory,categoryController.getAllCategories);
router.get("/category-by-id/:id",categoryController.getCategoryById);
router.delete("/delete-category",authenticate,categoryController.deleteCategory);
router.put("/update-category/:id",authenticate,categoryController.updateCategory);

export default router;