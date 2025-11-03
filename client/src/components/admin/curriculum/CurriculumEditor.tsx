
import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TabsContent } from "@/components/ui/tabs";
import { useCurriculumSections } from "@/hooks/useCurriculumSections";
import { CurriculumHeader } from "./CurriculumHeader";
import { CurriculumTabs } from "./CurriculumTabs";
import { SectionsList } from "./SectionsList";
import { AddSectionForm } from "./AddSectionForm";
import { CurriculumError } from "./CurriculumError";
import { MaterialSelector } from "./MaterialSelector";
import { MaterialForm } from "./MaterialForm";
import { Section, CurriculumSection } from "@/types/curriculum";

export const CurriculumEditor = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  
  const curriculumName = searchParams.get("name") || "Curriculum";
  
  const [addSectionDialogOpen, setAddSectionDialogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("sections");
  const [materialDialogOpen, setMaterialDialogOpen] = useState(false);
  const [selectedMaterialType, setSelectedMaterialType] = useState<string | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [addMaterialFormOpen, setAddMaterialFormOpen] = useState(false);

  const { 
    sections, 
    isLoading, 
    error, 
    fetchSections,
    updateSections 
  } = useCurriculumSections(id);
  
  const handleNavigateBack = () => {
    // Try to go back, fallback to courses if no history
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/admin/courses');
    }
  };

  const handleOpenMaterialDialog = (sectionId: string) => {
    setSelectedSectionId(sectionId);
    setMaterialDialogOpen(true);
  };

  const handleMaterialTypeSelect = (materialType: string) => {
    setSelectedMaterialType(materialType);
    setMaterialDialogOpen(false);
    setAddMaterialFormOpen(true);
  };

  const handleMaterialSave = () => {
    setAddMaterialFormOpen(false);
    setSelectedMaterialType(null);
    // Refresh data after saving
    fetchSections();
  };

  const handleSectionAdded = (newSection: CurriculumSection) => {
    updateSections(newSection);
    setAddSectionDialogOpen(false);
  };

  if (error) {
    return <CurriculumError errorMessage={error.message} onNavigateBack={handleNavigateBack} />;
  }
  
  return (
    <div className="container mx-auto p-4 md:p-6">
      {/* Header */}
      <CurriculumHeader 
        curriculumName={curriculumName}
        onNavigateBack={handleNavigateBack}
        onAddSection={() => setAddSectionDialogOpen(true)}
      />
      
      {/* Tabs */}
      <CurriculumTabs 
        activeTab={activeTab} 
        setActiveTab={setActiveTab} 
        sectionsCount={sections.length}
      >
        <TabsContent value="sections" className="mt-0 p-0">
          <SectionsList 
            sections={sections}
            isLoading={isLoading}
            onAddMaterial={handleOpenMaterialDialog}
          />
        </TabsContent>
        
        <TabsContent value="tests" className="mt-0 p-0">
          <div className="py-12 text-center">
            <p className="text-gray-500">Test feature coming soon</p>
          </div>
        </TabsContent>
      </CurriculumTabs>
      
      {/* Add Section Dialog */}
      <Dialog open={addSectionDialogOpen} onOpenChange={setAddSectionDialogOpen}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle>Add New Section</DialogTitle>
          </DialogHeader>
          
          {id && (
            <AddSectionForm 
              curriculumId={id} 
              onSuccess={handleSectionAdded} 
              onCancel={() => setAddSectionDialogOpen(false)}
              currentSectionsCount={sections.length}
            />
          )}
        </DialogContent>
      </Dialog>
      
      {/* Material Type Selection Dialog */}
      <MaterialSelector
        isOpen={materialDialogOpen}
        onClose={() => setMaterialDialogOpen(false)}
        onSelect={handleMaterialTypeSelect}
        sectionId={selectedSectionId || ""}
      />
      
      {/* Add Material Form Dialog */}
      {selectedMaterialType && selectedSectionId && (
        <Dialog open={addMaterialFormOpen} onOpenChange={setAddMaterialFormOpen}>
          <DialogContent className="sm:max-w-[550px]">
            <DialogHeader>
              <DialogTitle>Add {selectedMaterialType} Material</DialogTitle>
            </DialogHeader>
            
            <MaterialForm
              sectionId={selectedSectionId}
              materialType={selectedMaterialType}
              onSave={handleMaterialSave}
              onCancel={() => setAddMaterialFormOpen(false)}
            />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
