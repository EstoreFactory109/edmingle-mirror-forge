
import { useState } from "react";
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

// Define sample categories
const sampleCategories = [
  { id: 1, name: "Web Development", courses: 12 },
  { id: 2, name: "Data Science", courses: 8 },
  { id: 3, name: "Mobile Development", courses: 6 },
  { id: 4, name: "Design", courses: 4 },
  { id: 5, name: "DevOps", courses: 3 },
  { id: 6, name: "Marketing", courses: 5 },
];

const Categories = () => {
  const [categories, setCategories] = useState<Category[]>(sampleCategories);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const handleSubmit = (data: CategoryFormValues) => {
    if (editingCategory) {
      // Update existing category
      setCategories(prevCategories => 
        prevCategories.map(cat => 
          cat.id === editingCategory.id 
            ? { ...cat, name: data.name } 
            : cat
        )
      );
      setEditingCategory(null);
    } else {
      // Add new category
      const newCategory = {
        id: categories.length > 0 ? Math.max(...categories.map(c => c.id)) + 1 : 1,
        name: data.name,
        courses: 0,
      };
      setCategories([...categories, newCategory]);
    }
    setIsDrawerOpen(false);
  };

  const handleEditCategory = (category: Category) => {
    setEditingCategory(category);
    setIsDrawerOpen(true);
  };

  const handleDeleteCategory = (id: number) => {
    setCategories(categories.filter(cat => cat.id !== id));
  };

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
          />
        </CardContent>
      </Card>
    </AdminLayout>
  );
};

export default Categories;
