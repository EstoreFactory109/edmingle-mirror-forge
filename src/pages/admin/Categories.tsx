
import { useState } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { 
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import { Layers, Plus, Pencil, Trash2 } from "lucide-react";
import { 
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";

// Define sample categories
const sampleCategories = [
  { id: 1, name: "Web Development", courses: 12 },
  { id: 2, name: "Data Science", courses: 8 },
  { id: 3, name: "Mobile Development", courses: 6 },
  { id: 4, name: "Design", courses: 4 },
  { id: 5, name: "DevOps", courses: 3 },
  { id: 6, name: "Marketing", courses: 5 },
];

// Form schema
const categoryFormSchema = z.object({
  name: z.string().min(2, { message: "Category name must be at least 2 characters" }),
});

type CategoryFormValues = z.infer<typeof categoryFormSchema>;

const Categories = () => {
  const [categories, setCategories] = useState(sampleCategories);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<{ id: number, name: string } | null>(null);

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: {
      name: "",
    },
  });

  const onSubmit = (data: CategoryFormValues) => {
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
    form.reset();
    setIsDrawerOpen(false);
  };

  const handleEditCategory = (category: { id: number, name: string }) => {
    setEditingCategory(category);
    form.setValue("name", category.name);
    setIsDrawerOpen(true);
  };

  const handleDeleteCategory = (id: number) => {
    setCategories(categories.filter(cat => cat.id !== id));
  };

  const handleDrawerOpenChange = (open: boolean) => {
    setIsDrawerOpen(open);
    if (!open) {
      // Reset form when drawer closes
      form.reset();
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
              <DrawerHeader>
                <DrawerTitle>
                  {editingCategory ? "Edit Category" : "Create New Category"}
                </DrawerTitle>
                <DrawerDescription>
                  {editingCategory 
                    ? "Update the category details below." 
                    : "Fill in the form below to create a new category."}
                </DrawerDescription>
              </DrawerHeader>
              <div className="p-4 pb-0">
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                    <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Category Name</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Web Development" {...field} />
                          </FormControl>
                          <FormDescription>
                            Enter a descriptive name for the category
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div className="flex justify-end space-x-2">
                      <DrawerClose asChild>
                        <Button variant="outline">Cancel</Button>
                      </DrawerClose>
                      <Button type="submit">
                        {editingCategory ? "Update" : "Create"}
                      </Button>
                    </div>
                  </form>
                </Form>
              </div>
              <DrawerFooter className="pt-2">
                {/* Footer content if needed */}
              </DrawerFooter>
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Category</TableHead>
                <TableHead>Courses</TableHead>
                <TableHead className="w-[100px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.map((category) => (
                <TableRow key={category.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-gray-500" />
                      {category.name}
                    </div>
                  </TableCell>
                  <TableCell>{category.courses}</TableCell>
                  <TableCell>
                    <div className="flex space-x-2">
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => handleEditCategory(category)}
                      >
                        <Pencil className="h-4 w-4" />
                        <span className="sr-only">Edit</span>
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => handleDeleteCategory(category.id)}
                        className="text-red-500 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                        <span className="sr-only">Delete</span>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </AdminLayout>
  );
};

export default Categories;
