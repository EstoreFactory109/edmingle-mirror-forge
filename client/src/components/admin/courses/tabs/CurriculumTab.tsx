
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api-config";
import { useAppSelector } from "@/store/hooks";
import { PlusCircle, Plus, BookOpen, ChevronDown, ChevronRight, Play, FileText, Link, Video, File, Users, Clock } from "lucide-react";
import { Curriculum } from "@/types/curriculum";
import VideoPlayerModal from "@/components/ui/VideoPlayerModal";
import { isYoutubeUrl, getYoutubeEmbedUrl } from "@/utils/videoUtils";

interface CurriculumTabProps {
  courseId: string;
  curriculum: Curriculum[];
  onUpdateSuccess?: () => void;
}

export const CurriculumTab = ({ courseId, curriculum, onUpdateSuccess }: CurriculumTabProps) => {
  const navigate = useNavigate();
  const [addCurriculumDialog, setAddCurriculumDialog] = useState(false);
  const [expandedSections, setExpandedSections] = useState<{ [key: string]: boolean }>({});
  // Embedded video preview — same iframe player students use, so embedding issues surface here too.
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<{ url: string; title: string; type: string } | null>(null);

  const isVideoMaterial = (material: any) =>
    material.type?.toLowerCase() === 'video' ||
    (!!material.url && (isYoutubeUrl(material.url) || material.url.includes('youtube.com') || material.url.includes('youtu.be')));

  const playMaterialVideo = (material: any) => {
    if (!material.url) { toast.error('No URL set for this material'); return; }
    let videoUrl = material.url;
    let videoType = (material.type || 'video').toLowerCase();
    if (isYoutubeUrl(material.url) || material.url.includes('youtube.com') || material.url.includes('youtu.be')) {
      videoUrl = getYoutubeEmbedUrl(material.url) || material.url;
      videoType = 'youtube';
    }
    setSelectedVideo({ url: videoUrl, title: material.title, type: videoType });
    setVideoModalOpen(true);
  };
  const user = useAppSelector(state => state.user.user);
  
  const form = useForm<{ name: string }>({
    defaultValues: {
      name: "",
    },
  });
  
  // Debug: Log curriculum data
  console.log("CurriculumTab - Received curriculum data:", curriculum);

  const toggleSection = (sectionId: string) => {
    setExpandedSections(prev => ({
      ...prev,
      [sectionId]: !prev[sectionId]
    }));
  };

  const getMaterialIcon = (type: string) => {
    switch (type.toLowerCase()) {
      case 'video':
        return <Video className="h-4 w-4" />;
      case 'link':
        return <Link className="h-4 w-4" />;
      case 'file':
        return <File className="h-4 w-4" />;
      case 'text':
        return <FileText className="h-4 w-4" />;
      default:
        return <FileText className="h-4 w-4" />;
    }
  };
  
  const handleAddCurriculum = async (data: { name: string }) => {
    if (!user?.accessToken) {
      toast.error("Authentication required");
      return;
    }
    
    try {
      console.log("Adding curriculum for course:", courseId, "with name:", data.name);
      console.log("Form data received:", data);
      console.log("Course ID type:", typeof courseId);
      console.log("Course ID value:", courseId);
      
      const requestBody = {
        course_id: courseId,
        name: data.name
      };
      
      console.log("Request body:", requestBody);
      console.log("Request body stringified:", JSON.stringify(requestBody));
      console.log("API endpoint:", `${API_BASE_URL}${API_ENDPOINTS.curriculum.create}`);
      
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.create}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify(requestBody)
      });

      const responseData = await response.json();
      console.log("Curriculum creation response:", responseData);

      if (!response.ok) {
        toast.error(responseData.message || "Failed to create curriculum");
        return;
      }

      console.log("Curriculum created:", responseData.data);
      toast.success("Curriculum created successfully");
      setAddCurriculumDialog(false);
      form.reset();
      
      // Call the update success callback to refresh course data
      if (onUpdateSuccess) {
        onUpdateSuccess();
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
        <div className="space-y-6">
          {curriculum.map((curriculumItem, curriculumIndex) => {
            console.log(`Curriculum item ${curriculumIndex}:`, curriculumItem);
            return (
              <Card key={curriculumItem.id || curriculumItem._id} className="w-full">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <BookOpen className="h-5 w-5 text-blue-600" />
                      <div>
                        <CardTitle className="text-lg">{curriculumItem.name}</CardTitle>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="secondary" className="text-xs">
                            <Users className="h-3 w-3 mr-1" />
                            {curriculumItem.sections_count} sections
                          </Badge>
                          <Badge variant="outline" className="text-xs">
                            <Clock className="h-3 w-3 mr-1" />
                            {curriculumItem.sections?.reduce((total, section) => total + (section.materials?.length || 0), 0)} materials
                          </Badge>
                        </div>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCurriculumClick(curriculumItem.id || curriculumItem._id, curriculumItem.name)}
                    >
                      <Play className="h-4 w-4 mr-2" />
                      Manage
                    </Button>
                  </div>
                </CardHeader>
                
                <CardContent className="pt-0">
                  {curriculumItem.sections && curriculumItem.sections.length > 0 ? (
                    <div className="space-y-3">
                      {curriculumItem.sections.map((section: any, sectionIndex: number) => (
                        <Collapsible
                          key={section._id || section.id}
                          open={expandedSections[section._id || section.id]}
                          onOpenChange={() => toggleSection(section._id || section.id)}
                        >
                          <CollapsibleTrigger asChild>
                            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 cursor-pointer transition-colors">
                              <div className="flex items-center gap-3">
                                {expandedSections[section._id || section.id] ? (
                                  <ChevronDown className="h-4 w-4 text-gray-500" />
                                ) : (
                                  <ChevronRight className="h-4 w-4 text-gray-500" />
                                )}
                                <div>
                                  <h4 className="font-medium text-sm">{section.name}</h4>
                                  <p className="text-xs text-gray-500">{section.description || 'No description'}</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                {section.is_prerequisite && (
                                  <Badge variant="destructive" className="text-xs">Prerequisite</Badge>
                                )}
                                <Badge variant="outline" className="text-xs">
                                  {section.materials?.length || 0} materials
                                </Badge>
                              </div>
                            </div>
                          </CollapsibleTrigger>
                          
                          <CollapsibleContent>
                            <div className="ml-6 mt-3 space-y-2">
                              {section.materials && section.materials.length > 0 ? (
                                section.materials.map((material: any, materialIndex: number) => (
                                  <div
                                    key={material._id || material.id}
                                    className="flex items-center gap-3 p-2 bg-white border rounded-lg hover:bg-gray-50 transition-colors"
                                  >
                                    <div className="flex-shrink-0">
                                      {getMaterialIcon(material.type)}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-2">
                                        <h5 className="font-medium text-sm truncate">{material.title}</h5>
                                        {material.is_required && (
                                          <Badge variant="secondary" className="text-xs">Required</Badge>
                                        )}
                                      </div>
                                      <p className="text-xs text-gray-500 truncate">{material.description || 'No description'}</p>
                                      {material.url && (
                                        <a
                                          href={material.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-xs text-blue-600 hover:text-blue-800 truncate block"
                                        >
                                          {material.url}
                                        </a>
                                      )}
                                    </div>
                                    <div className="flex-shrink-0 flex items-center gap-2">
                                      {isVideoMaterial(material) && material.url && (
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          title="Play (embedded — what students see)"
                                          onClick={() => playMaterialVideo(material)}
                                        >
                                          <Play className="h-4 w-4" />
                                        </Button>
                                      )}
                                      <Badge variant="outline" className="text-xs">
                                        {material.type}
                                      </Badge>
                                    </div>
                                  </div>
                                ))
                              ) : (
                                <div className="text-center py-4 text-gray-500 text-sm">
                                  No materials in this section
                                </div>
                              )}
                            </div>
                          </CollapsibleContent>
                        </Collapsible>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-6 text-gray-500">
                      <BookOpen className="h-8 w-8 mx-auto mb-2 text-gray-300" />
                      <p className="text-sm">No sections in this curriculum</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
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

      {/* Embedded video preview — same player students use, so embedding issues show here too. */}
      <VideoPlayerModal
        isOpen={videoModalOpen}
        onClose={() => setVideoModalOpen(false)}
        videoUrl={selectedVideo?.url || ''}
        title={selectedVideo?.title}
        type={selectedVideo?.type}
      />
    </div>
  );
};
