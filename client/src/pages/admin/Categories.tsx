import { useState, useEffect } from "react";
import { toast } from "sonner";
import { CategoryForm, CategoryFormValues } from "@/components/admin/categories/CategoryForm";
import { CategoriesTable } from "@/components/admin/categories/CategoriesTable";
import { PaginationControls } from "@/components/admin/PaginationControls";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { usePagination } from "@/hooks/usePagination";
import { 
  fetchCategories, 
  createCategory, 
  updateCategory, 
  deleteCategory,
  setCurrentCategory,
  Category 
} from "@/store/slices/categoriesSlice";
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import {
  Drawer,
  DrawerContent,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const Categories = () => {
  // Redux hooks
  const dispatch = useAppDispatch();
  const { categories, loading, error, currentCategory } = useAppSelector(state => state.categories);
  
  // Local state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [allCategories, setAllCategories] = useState<Category[]>([]);

  // Fetch all categories on component mount
  useEffect(() => {
    const loadAllCategories = async () => {
      let allCats: Category[] = [];
      let hasMore = true;
      let reset = true;
      
      while (hasMore) {
        const result = await dispatch(fetchCategories({ reset }));
        if (fetchCategories.fulfilled.match(result)) {
          allCats = [...allCats, ...result.payload.categories];
          hasMore = result.payload.hasMore;
          reset = false;
        } else {
          hasMore = false;
        }
      }
      
      setAllCategories(allCats);
    };
    
    loadAllCategories();
  }, [dispatch]);

  // Pagination
  const {
    currentPage,
    totalPages,
    paginatedData: paginatedCategories,
    goToPage,
    canGoNext,
    canGoPrevious,
    startIndex,
    endIndex,
    totalItems,
  } = usePagination({ data: allCategories, itemsPerPage: 10 });

  // Show error messages
  useEffect(() => {
    if (error) {
      toast.error(error);
    }
  }, [error]);

  // Create a new category
  const handleCreateCategory = async (data: CategoryFormValues) => {
    const result = await dispatch(createCategory({
      name: data.name,
      description: data.description || ''
    }));
    
    if (createCategory.fulfilled.match(result)) {
      toast.success("Category created successfully");
      setIsDrawerOpen(false);
      // Refresh categories list
      setAllCategories([result.payload, ...allCategories]);
    }
  };

  // Update an existing category
  const handleUpdateCategory = async (data: CategoryFormValues) => {
    if (!editingCategory) return;
    
    const result = await dispatch(updateCategory({
      id: editingCategory._id,
      name: data.name,
      description: data.description || ''
    }));
    
    if (updateCategory.fulfilled.match(result)) {
      toast.success("Category updated successfully");
      setIsDrawerOpen(false);
      setEditingCategory(null);
    }
  };

  // Delete a category
  const handleDeleteCategory = async () => {
    if (!selectedCategoryId) return;
    
    const result = await dispatch(deleteCategory(selectedCategoryId));
    
    if (deleteCategory.fulfilled.match(result)) {
      toast.success("Category deleted successfully");
      setIsDeleteDialogOpen(false);
      setSelectedCategoryId(null);
      // Update local state
      setAllCategories(allCategories.filter(cat => cat._id !== selectedCategoryId));
    }
  };

  // Handle form submission
  const handleSubmit = (data: CategoryFormValues) => {
    if (editingCategory) {
      handleUpdateCategory(data);
    } else {
      handleCreateCategory(data);
    }
  };

  // Handle edit category
  const handleEditCategory = (category: Category) => {
    setEditingCategory(category);
    setIsDrawerOpen(true);
  };

  // Handle delete category confirm
  const handleDeleteClick = (id: string) => {
    setSelectedCategoryId(id);
    setIsDeleteDialogOpen(true);
  };

  // Handle drawer open/close
  const handleDrawerOpenChange = (open: boolean) => {
    setIsDrawerOpen(open);
    if (!open) {
      // Reset form when drawer closes
      setEditingCategory(null);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Categories</h1>
          <p className="text-sm text-gray-500">
            Manage your course categories to organize course content
          </p>
        </div>
        <Drawer open={isDrawerOpen} onOpenChange={handleDrawerOpenChange}>
          <DrawerTrigger asChild>
            <Button 
              className="flex items-center gap-2" 
              onClick={() => setIsDrawerOpen(true)}
            >
              <Plus className="h-4 w-4" />
              <span>Add Category</span>
            </Button>
          </DrawerTrigger>
          <DrawerContent>
            <div className="mx-auto w-full max-w-sm">
              <CategoryForm
                onSubmit={handleSubmit}
                initialValues={editingCategory || undefined}
                isEditing={!!editingCategory}
                isLoading={loading}
              />
            </div>
          </DrawerContent>
        </Drawer>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Course Categories</CardTitle>
          <CardDescription>
            Organize your courses into categories for better navigation
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CategoriesTable
            categories={paginatedCategories}
            onEdit={handleEditCategory}
            onDelete={handleDeleteClick}
            isLoading={loading && allCategories.length === 0}
          />
          <PaginationControls
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={goToPage}
            canGoNext={canGoNext}
            canGoPrevious={canGoPrevious}
            startIndex={startIndex}
            endIndex={endIndex}
            totalItems={totalItems}
          />
        </CardContent>
      </Card>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure you want to delete this category?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the category
              and remove its associations with any courses.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loading}>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDeleteCategory}
              disabled={loading}
              className="bg-red-600 hover:bg-red-700"
            >
              {loading ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Categories;
