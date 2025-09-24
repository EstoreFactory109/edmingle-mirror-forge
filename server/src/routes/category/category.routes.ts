import express from "express";
import categoryController from "@/controller/category.controller";

const router=express.Router();

router.post("/create-category",categoryController.createCategory);
router.get("/all-categories",categoryController.getAllCategories);
router.get("/category-by-id",categoryController.getCategoryById);
router.delete("/delete-category",categoryController.deleteCategory);
router.put("/update-category",categoryController.updateCategory);

export default router;