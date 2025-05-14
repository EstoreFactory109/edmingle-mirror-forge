
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { supabase } from "@/integrations/supabase/client";
import { Book } from "lucide-react";

interface Curriculum {
  id: string;
  name: string;
  sections: number;
}

interface CurriculumTabProps {
  curriculum: Curriculum[];
  courseId?: string;
}

interface CurriculumFormData {
  name: string;
  source: string;
}

export const CurriculumTab = ({ curriculum: initialCurriculum, courseId }: CurriculumTabProps) => {
  const navigate = useNavigate();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [curriculum, setCurriculum] = useState<Curriculum[]>(initialCurriculum);
  
  const form = useForm<CurriculumFormData>({
    defaultValues: {
      name: "",
      source: "scratch"
    }
  });
  
  const handleCreateCurriculum = async (data: CurriculumFormData) => {
    if (!courseId) {
      toast.error("Course ID is missing");
      return;
    }
    
    setIsLoading(true);
    
    try {
      // Insert new curriculum into the database
      const { data: newCurriculum, error } = await supabase
        .from('curriculum')
        .insert({
          name: data.name,
          course_id: courseId,
          created_from: data.source
        })
        .select();
        
      if (error) {
        throw error;
      }
      
      if (newCurriculum && newCurriculum[0]) {
        // Add the new curriculum to the list with sections set to 0
        setCurriculum([...curriculum, {
          id: newCurriculum[0].id,
          name: newCurriculum[0].name,
          sections: 0
        }]);
      }
      
      toast.success("Curriculum created successfully");
      setIsDialogOpen(false);
      form.reset();
    } catch (error) {
      console.error("Error creating curriculum:", error);
      toast.error("Failed to create curriculum");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCurriculumClick = (curriculumId: string, curriculumName: string) => {
    if (!courseId) return;
    navigate(`/admin/curriculum/${curriculumId}?courseId=${courseId}&name=${encodeURIComponent(curriculumName)}`);
  };
  
  return (
    <>
      <div className="flex justify-between items-center mb-4">
        <div className="text-sm">All Curriculums <span className="ml-2 bg-gray-200 px-2 py-1 rounded">{curriculum.length}</span></div>
        <Button onClick={() => setIsDialogOpen(true)}>+ Add Curriculum</Button>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-16">Sr.</TableHead>
            <TableHead>Curriculum Name</TableHead>
            <TableHead>Content</TableHead>
            <TableHead className="w-24">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {curriculum.length > 0 ? (
            curriculum.map((item, index) => (
              <TableRow key={item.id}>
                <TableCell>{index + 1}</TableCell>
                <TableCell>
                  <button 
                    className="text-blue-600 hover:underline text-left"
                    onClick={() => handleCurriculumClick(item.id, item.name)}
                  >
                    {item.name}
                  </button>
                </TableCell>
                <TableCell>
                  <div className="flex items-center">
                    <Book className="h-4 w-4 mr-1" />
                    {item.sections} Section(s)
                  </div>
                </TableCell>
                <TableCell>
                  <button className="text-gray-500">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="1"></circle>
                      <circle cx="19" cy="12" r="1"></circle>
                      <circle cx="5" cy="12" r="1"></circle>
                    </svg>
                  </button>
                </TableCell>
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={4} className="text-center py-8">
                No curriculums found
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {/* Add Curriculum Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle>Add Curriculum</DialogTitle>
            <p className="text-sm text-gray-500">
              Add some basic details to create your course.
            </p>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleCreateCurriculum)} className="space-y-6">
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <h3 className="text-sm font-medium mb-2">Select an option</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div 
                        className={`border rounded-md p-4 cursor-pointer ${form.watch('source') === 'scratch' ? 'border-blue-500 bg-blue-50' : 'border-gray-200'}`}
                        onClick={() => form.setValue('source', 'scratch')}
                      >
                        <div className="flex items-center">
                          <div className={`w-5 h-5 rounded-full border ${form.watch('source') === 'scratch' ? 'bg-blue-500 border-blue-500' : 'border-gray-300'} flex items-center justify-center mr-2`}>
                            {form.watch('source') === 'scratch' && (
                              <span className="text-white text-xs">✓</span>
                            )}
                          </div>
                          <span className="font-medium">Create from scratch</span>
                        </div>
                        <p className="text-xs mt-2 text-gray-500">Start adding content for your course without a template</p>
                      </div>
                      <div 
                        className={`border rounded-md p-4 cursor-pointer ${form.watch('source') === 'existing' ? 'border-blue-500 bg-blue-50' : 'border-gray-200'}`}
                        onClick={() => form.setValue('source', 'existing')}
                      >
                        <div className="flex items-center">
                          <div className={`w-5 h-5 rounded-full border ${form.watch('source') === 'existing' ? 'bg-blue-500 border-blue-500' : 'border-gray-300'} flex items-center justify-center mr-2`}>
                            {form.watch('source') === 'existing' && (
                              <span className="text-white text-xs">✓</span>
                            )}
                          </div>
                          <span className="font-medium">Use from another course</span>
                        </div>
                        <p className="text-xs mt-2 text-gray-500">Use a pre-existing curriculum from another course</p>
                      </div>
                    </div>
                  </div>

                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Curriculum Name</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="Enter curriculum name" 
                            {...field}
                            maxLength={100}
                          />
                        </FormControl>
                        <div className="text-xs text-right text-gray-500">
                          {field.value.length} / 100
                        </div>
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              <DialogFooter>
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => setIsDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  disabled={isLoading || !form.formState.isValid}
                >
                  Create Curriculum
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
};
