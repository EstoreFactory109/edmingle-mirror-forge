import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Material } from "@/types/curriculum";
import { BookOpen, FileText, Video, Link, FileQuestion, History, Calendar } from "lucide-react";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api-config";
import { toast } from "sonner";
import { getAccessToken } from "@/lib/utils";
import { format } from "date-fns";
import { getAvailableMaterials } from "@/utils/automationUtils";

interface SelectionHistoryEntry {
  materialId: {
    _id: string;
    title: string;
    type: string;
    url?: string;
  } | string;
  selectedAt: string;
}

interface MaterialSelectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sectionId: string;
  sectionName: string;
  materials: Material[];
  onMaterialSelected: () => void;
  selectionHistory?: SelectionHistoryEntry[];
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
  onMaterialSelected,
  selectionHistory = []
}: MaterialSelectionDialogProps) => {
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Filter out materials that are already in the selection history
  const availableMaterials = getAvailableMaterials(materials, selectionHistory);

  const handleSelectMaterial = async () => {
    if (!selectedMaterialId) {
      toast.error("Please select a material");
      return;
    }

    try {
      setLoading(true);

      // Token comes from localStorage (same source as the rest of the app), NOT
      // Redux: Redux is only hydrated by AuthProvider's effect and can be empty
      // on a refresh / deep link while the session is still valid — which used
      // to surface here as a bogus "Please select a material". A missing token
      // is not fatal either; the accessToken cookie authenticates the request.
      const token = getAccessToken();

      // Add material to materialSelected array
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.curriculum.updateSectionAutomation}/${sectionId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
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

  // Helper to get material info from history entry
  const getHistoryMaterialInfo = (entry: SelectionHistoryEntry) => {
    if (typeof entry.materialId === 'object' && entry.materialId !== null) {
      return entry.materialId;
    }
    return null;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100vw-2rem)] max-w-2xl flex-col overflow-hidden sm:w-full">
        <DialogHeader>
          <DialogTitle>Select a Material for {sectionName}</DialogTitle>
          <DialogDescription>
            Please choose one material to access for this section.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4 overflow-y-auto flex-1">
          {/* Available Materials Section */}
          <div>
            <h3 className="text-sm font-medium text-gray-700 mb-2">
              Available Materials ({availableMaterials.length})
            </h3>
            <div className="space-y-2">
              {availableMaterials.length === 0 ? (
                <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg">
                  <Video className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                  <p>No materials available for selection</p>
                  <p className="text-xs mt-1">All materials have already been watched</p>
                </div>
              ) : (
                availableMaterials.map((material) => (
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
          </div>

          {/* Previously Watched Section */}
          {selectionHistory && selectionHistory.length > 0 && (
            <div className="border-t pt-4">
              <h3 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                <History className="h-4 w-4" />
                Previously Watched ({selectionHistory.length})
              </h3>
              <div className="space-y-2">
                {selectionHistory.map((entry, index) => {
                  const materialInfo = getHistoryMaterialInfo(entry);
                  if (!materialInfo) return null;
                  
                  return (
                    <div
                      key={index}
                      className="p-3 border rounded-lg bg-gray-50 opacity-75"
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex-shrink-0 mt-1">
                          {getMaterialIcon(materialInfo.type)}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <h4 className="font-medium text-gray-600">{materialInfo.title}</h4>
                            <Badge variant="secondary" className="text-xs">Watched</Badge>
                          </div>
                          <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
                            <Calendar className="h-3 w-3" />
                            <span>Selected on {format(new Date(entry.selectedAt), 'MMM dd, yyyy')}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-4 border-t">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSelectMaterial}
            disabled={!selectedMaterialId || loading || availableMaterials.length === 0}
          >
            {loading ? "Selecting..." : "Select Material"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

