
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Plus, File, Trash2, Edit } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Material } from "@/types/curriculum";
import { Skeleton } from "@/components/ui/skeleton";

interface SectionMaterialsProps {
  sectionId: string;
  onAddMaterial: () => void;
}

export const SectionMaterials = ({ sectionId, onAddMaterial }: SectionMaterialsProps) => {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchMaterials = async () => {
    try {
      console.log(`Fetching materials for section: ${sectionId}`);
      setIsLoading(true);
      
      // The curriculum_materials table is defined in SQL, but not in the TypeScript types yet
      // We need to use a more generic approach to fetch the data
      const { data, error } = await supabase
        .from('curriculum_materials')
        .select('*')
        .eq('section_id', sectionId)
        .order('material_order', { ascending: true });

      if (error) {
        console.error("Error fetching materials:", error);
        toast.error("Failed to load materials");
        return;
      }

      console.log(`Materials found for section ${sectionId}:`, data?.length || 0);
      
      // Type assertion to ensure TypeScript knows this is a Material[]
      setMaterials(data as unknown as Material[]);
    } catch (error) {
      console.error("Error:", error);
      toast.error("An error occurred while loading materials");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (sectionId) {
      fetchMaterials();
    }
  }, [sectionId]);

  const getIconForMaterialType = (type: string) => {
    return <File className="h-4 w-4" />;
  };

  const handleDeleteMaterial = async (id: string) => {
    try {
      const { error } = await supabase
        .from('curriculum_materials')
        .delete()
        .eq('id', id);

      if (error) {
        throw error;
      }

      setMaterials(materials.filter(material => material.id !== id));
      toast.success("Material deleted successfully");
    } catch (error) {
      console.error("Error deleting material:", error);
      toast.error("Failed to delete material");
    }
  };

  return (
    <div className="mt-4">
      {isLoading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="flex items-center justify-between p-3 border rounded-md">
              <div className="flex items-center">
                <Skeleton className="h-6 w-6 mr-3 rounded" />
                <div>
                  <Skeleton className="h-4 w-24 mb-1" />
                  <Skeleton className="h-3 w-32" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : materials.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-gray-500 mb-4">No materials added here</p>
          <Button onClick={onAddMaterial} variant="outline" className="flex items-center">
            <Plus className="h-4 w-4 mr-2" />
            Add Material
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-2">
            {materials.map((material) => (
              <div 
                key={material.id}
                className="flex items-center justify-between p-3 border rounded-md bg-white"
              >
                <div className="flex items-center">
                  <div className="mr-3">
                    {getIconForMaterialType(material.type)}
                  </div>
                  <div>
                    <h4 className="font-medium">{material.title}</h4>
                    {material.description && (
                      <p className="text-sm text-gray-500">{material.description}</p>
                    )}
                  </div>
                </div>
                
                <div className="flex items-center">
                  <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="h-8 w-8 p-0 text-red-500"
                    onClick={() => handleDeleteMaterial(material.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
