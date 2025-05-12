
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import AdminLayout from "@/components/admin/AdminLayout";
import { CategoryForm, CategoryFormValues } from "@/components/admin/categories/CategoryForm";
import { CategoriesTable, Category } from "@/components/admin/categories/CategoriesTable";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  // State
  const [categories, setCategories] = useState<Category[]>([]);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Fetch categories on component mount
  useEffect(() => {
    fetchCategories();
  }, []);

  // Fetch categories from Supabase
  const fetchCategories = async () => {
    try {
      setIsLoading(true);
      const { data, error } = await supabase
        .from('categories')
        .select('id, name, description, created_at, updated_at')
        .order('name');

      if (error) {
        throw error;
      }

      // Format and enrich with course counts
      const formattedCategories = await Promise.all(
        data.map(async (category) => {
          // Get course count for each category
          const { data: courseCountData, error: courseCountError } = await supabase
            .rpc('get_category_course_count', { category_id: category.id });
          
          if (courseCountError) {
            console.error('Error getting course count:', courseCountError);
            return {
              ...category,
              courses: 0,
            };
          }

          return {
            ...category,
            courses: courseCountData || 0,
          };
        })
      );

      setCategories(formattedCategories);
    } catch (error) {
      console.error('Error fetching categories:', error);
      toast.error("Failed to load categories");
    } finally {
      setIsLoading(false);
    }
  };

  // Create a new category
  const createCategory = async (data: CategoryFormValues) => {
    try {
      setIsSubmitting(true);
      
      const { data: newCategory, error } = await supabase
        .from('categories')
        .insert([{ 
          name: data.name, 
          description: data.description || null 
        }])
        .select()
        .single();

      if (error) {
        if (error.code === '23505') {
          toast.error("A category with this name already exists");
        } else {
          toast.error("Error creating category");
          console.error(error);
        }
        return;
      }

      toast.success("Category created successfully");
      setIsDrawerOpen(false);
      
      // Refresh categories list
      fetchCategories();
      
    } catch (error) {
      console.error('Error creating category:', error);
      toast.error("Failed to create category");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Update an existing category
  const updateCategory = async (data: CategoryFormValues) => {
    if (!editingCategory) return;
    
    try {
      setIsSubmitting(true);
      
      const { error } = await supabase
        .from('categories')
        .update({ 
          name: data.name, 
          description: data.description || null 
        })
        .eq('id', editingCategory.id);

      if (error) {
        if (error.code === '23505') {
          toast.error("A category with this name already exists");
        } else {
          toast.error("Error updating category");
          console.error(error);
        }
        return;
      }

      toast.success("Category updated successfully");
      setIsDrawerOpen(false);
      setEditingCategory(null);
      
      // Refresh categories list
      fetchCategories();
      
    } catch (error) {
      console.error('Error updating category:', error);
      toast.error("Failed to update category");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete a category
  const deleteCategory = async () => {
    if (!selectedCategoryId) return;
    
    try {
      setIsDeleting(true);
      
      const { error } = await supabase
        .from('categories')
        .delete()
        .eq('id', selectedCategoryId);

      if (error) {
        toast.error("Error deleting category");
        console.error(error);
        return;
      }

      toast.success("Category deleted successfully");
      setIsDeleteDialogOpen(false);
      setSelectedCategoryId(null);
      
      // Refresh categories list
      fetchCategories();
      
    } catch (error) {
      console.error('Error deleting category:', error);
      toast.error("Failed to delete category");
    } finally {
      setIsDeleting(false);
    }
  };

  // Handle form submission
  const handleSubmit = (data: CategoryFormValues) => {
    if (editingCategory) {
      updateCategory(data);
    } else {
      createCategory(data);
    }
  };

  // Handle edit category
  const handleEditCategory = (category: Category) => {
    setEditingCategory(category);
    setIsDrawerOpen(true);
  };

  // Handle delete category
  const handleDeleteCategory = (id: string) => {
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
    <AdminLayout>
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
                isLoading={isSubmitting}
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
            categories={categories}
            onEdit={handleEditCategory}
            onDelete={handleDeleteCategory}
            isLoading={isLoading}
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
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={deleteCategory}
              disabled={isDeleting}
              className="bg-red-600 hover:bg-red-700"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
};

export default Categories;
