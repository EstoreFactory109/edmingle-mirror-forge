
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { supabase } from "@/integrations/supabase/client";
import { PlusCircle, Plus, BookOpen } from "lucide-react";
import { Curriculum } from "@/types/curriculum";

interface CurriculumTabProps {
  courseId: string;
  curriculum: Curriculum[];
}

export const CurriculumTab = ({ courseId, curriculum }: CurriculumTabProps) => {
  const navigate = useNavigate();
  const [addCurriculumDialog, setAddCurriculumDialog] = useState(false);
  
  const form = useForm<{ name: string }>({
    defaultValues: {
      name: "",
    },
  });
  
  const handleAddCurriculum = async (data: { name: string }) => {
    try {
      console.log("Adding curriculum for course:", courseId, "with name:", data.name);
      const { data: newCurriculum, error } = await supabase
        .from("curriculum")
        .insert([
          {
            course_id: courseId,
            name: data.name,
            sections_count: 0,
          },
        ])
        .select();

      if (error) {
        console.error("Error creating curriculum:", error);
        toast.error("Failed to create curriculum");
        return;
      }

      console.log("Curriculum created:", newCurriculum);
      toast.success("Curriculum created successfully");
      setAddCurriculumDialog(false);
      form.reset();
      
      // Navigate to the new curriculum
      if (newCurriculum && newCurriculum[0]) {
        setTimeout(() => {
          navigate(`/admin/curriculum/${newCurriculum[0].id}?courseId=${courseId}&name=${encodeURIComponent(data.name)}`);
        }, 500);
      } else {
        // Refresh the page to show the new curriculum in the list
        window.location.reload();
      }
    } catch (error) {
      console.error("Error adding curriculum:", error);
      toast.error("An error occurred");
    }
  };
  
  const handleCurriculumClick = (curriculumId: string, curriculumName: string) => {
    console.log("Navigating to curriculum:", curriculumId, curriculumName);
    navigate(`/admin/curriculum/${curriculumId}?courseId=${courseId}&name=${encodeURIComponent(curriculumName)}`);
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-semibold">Curriculum</h2>
        <Button onClick={() => setAddCurriculumDialog(true)}>
          <Plus className="mr-2 h-4 w-4" /> Add Curriculum
        </Button>
      </div>

      {curriculum.length === 0 ? (
        <div className="py-12 border border-dashed rounded-lg flex flex-col items-center justify-center text-center">
          <div className="bg-gray-100 p-3 rounded-full mb-3">
            <BookOpen className="h-6 w-6 text-gray-500" />
          </div>
          <h3 className="font-medium mb-1">No curriculum created yet</h3>
          <p className="text-sm text-gray-500 mb-4">
            Start by adding a curriculum for this course
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => setAddCurriculumDialog(true)}
          >
            <PlusCircle className="mr-2 h-4 w-4" />
            Create Curriculum
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {curriculum.map((item) => (
            <div
              key={item.id}
              className="border rounded-lg p-4 hover:bg-gray-50 cursor-pointer transition-colors"
              onClick={() => handleCurriculumClick(item.id, item.name)}
            >
              <div className="flex justify-between items-center mb-2">
                <h3 className="font-medium">{item.name}</h3>
                <span className="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded-full">
                  {item.sections_count} sections
                </span>
              </div>
              <p className="text-sm text-gray-500">
                Click to manage sections and content
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Add Curriculum Dialog */}
      <Dialog open={addCurriculumDialog} onOpenChange={setAddCurriculumDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add New Curriculum</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleAddCurriculum)}>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="mb-4">
                    <FormLabel>Curriculum Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Main Curriculum" {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAddCurriculumDialog(false)}
                >
                  Cancel
                </Button>
                <Button type="submit">Add Curriculum</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
