import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Material } from "@/types/curriculum";
import { BookOpen, FileText, Video, Link, FileQuestion } from "lucide-react";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api-config";
import { toast } from "sonner";
import { useAppSelector } from "@/store/hooks";

interface MaterialSelectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sectionId: string;
  sectionName: string;
  materials: Material[];
  onMaterialSelected: () => void;
}

const getMaterialIcon = (type: string) => {
  const iconClass = "h-5 w-5";
  switch (type?.toLowerCase()) {
    case 'video':
      return <Video className={iconClass} />;
    case 'document':
      return <FileText className={iconClass} />;
    case 'reading':
      return <BookOpen className={iconClass} />;
    case 'link':
      return <Link className={iconClass} />;
    default:
      return <FileQuestion className={iconClass} />;
  }
};

export const MaterialSelectionDialog = ({
  open,
  onOpenChange,
  sectionId,
  sectionName,
  materials,
  onMaterialSelected
}: MaterialSelectionDialogProps) => {
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const user = useAppSelector(state => state.user.user);

  const handleSelectMaterial = async () => {
    if (!selectedMaterialId || !user?.accessToken) {
      toast.error("Please select a material");
      return;
    }

    try {
      setLoading(true);
      
      // Add material to materialSelected array
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.updateSectionAutomation}/${sectionId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.accessToken}`
        },
        credentials: 'include',
        body: JSON.stringify({
          materialSelected: [selectedMaterialId]
        })
      });

      const responseData = await response.json();

      if (!response.ok) {
        toast.error(responseData.message || "Failed to select material");
        return;
      }

      toast.success("Material selected successfully");
      onMaterialSelected();
      onOpenChange(false);
      setSelectedMaterialId(null);
    } catch (error) {
      console.error("Error selecting material:", error);
      toast.error("An error occurred while selecting material");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Select a Material for {sectionName}</DialogTitle>
          <DialogDescription>
            Please choose one material to access for this section.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-2 max-h-[400px] overflow-y-auto">
          {materials.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No materials available in this section
            </div>
          ) : (
            materials.map((material) => (
              <div
                key={material.id}
                onClick={() => setSelectedMaterialId(material.id)}
                className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                  selectedMaterialId === material.id
                    ? 'bg-blue-50 border-blue-500'
                    : 'bg-white hover:bg-gray-50'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 mt-1">
                    {getMaterialIcon(material.type)}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h4 className="font-medium">{material.title}</h4>
                      {material.is_required && (
                        <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded">
                          Required
                        </span>
                      )}
                    </div>
                    {material.description && (
                      <p className="text-sm text-gray-600 mt-1">{material.description}</p>
                    )}
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
                        {material.type}
                      </span>
                    </div>
                  </div>
                  <div className="flex-shrink-0">
                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        selectedMaterialId === material.id
                          ? 'border-blue-500 bg-blue-500'
                          : 'border-gray-300'
                      }`}
                    >
                      {selectedMaterialId === material.id && (
                        <div className="w-2 h-2 bg-white rounded-full" />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex justify-end gap-2 pt-4">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSelectMaterial}
            disabled={!selectedMaterialId || loading}
          >
            {loading ? "Selecting..." : "Select Material"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

