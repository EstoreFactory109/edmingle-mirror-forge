
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { 
  Video, 
  FileText, 
  Youtube, 
  Image, 
  FileIcon, 
  Table, 
  SlidersHorizontal, 
  FileJson, 
  Archive, 
  Package, 
  Link, 
  BookText, 
  ListChecks, 
  PanelLeftClose, 
  CreditCard, 
  Radio
} from "lucide-react";

type MaterialType = 
  | "video"
  | "audio"
  | "pdf"
  | "youtube"
  | "image"
  | "doc"
  | "sheet"
  | "slide"
  | "text/HTML"
  | "zip"
  | "scorm-zip"
  | "link"
  | "exercise"
  | "assignment"
  | "programming-assignment"
  | "form";

interface MaterialTypeOption {
  id: MaterialType;
  name: string;
  icon: React.ReactNode;
}

interface MaterialSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (materialType: MaterialType) => void;
  sectionId: string;
}

export const MaterialSelector = ({
  isOpen,
  onClose,
  onSelect,
  sectionId,
}: MaterialSelectorProps) => {
  const materialTypes: MaterialTypeOption[] = [
    { id: "video", name: "Video", icon: <Video /> },
    { id: "audio", name: "Audio", icon: <Radio /> },
    { id: "pdf", name: "PDF", icon: <FileText /> },
    { id: "youtube", name: "Youtube", icon: <Youtube /> },
    { id: "image", name: "Image", icon: <Image /> },
    { id: "doc", name: "Doc", icon: <FileIcon /> },
    { id: "sheet", name: "Sheet", icon: <Table /> },
    { id: "slide", name: "Slide", icon: <SlidersHorizontal /> },
    { id: "text/HTML", name: "Text/HTML", icon: <FileJson /> },
    { id: "zip", name: "Zip", icon: <Archive /> },
    { id: "scorm-zip", name: "Scorm Zip", icon: <Package /> },
    { id: "link", name: "Link", icon: <Link /> },
    { id: "exercise", name: "Exercise", icon: <BookText /> },
    { id: "assignment", name: "Assignment", icon: <ListChecks /> },
    { id: "programming-assignment", name: "Programming Assignment", icon: <PanelLeftClose /> },
    { id: "form", name: "Form", icon: <CreditCard /> },
  ];

  const handleSelectMaterialType = (materialType: MaterialType) => {
    onSelect(materialType);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Add Material</DialogTitle>
        </DialogHeader>
        
        <div className="py-4">
          <div className="mb-2 flex justify-between items-center">
            <span className="text-base">Select material type or</span>
            <Button variant="link" className="text-blue-600 p-0">Clone from existing library</Button>
          </div>
          
          <div className="grid grid-cols-4 gap-4">
            {materialTypes.map((type) => (
              <div 
                key={type.id}
                className="flex flex-col items-center justify-center p-3 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors"
                onClick={() => handleSelectMaterialType(type.id)}
              >
                <div className="w-10 h-10 flex items-center justify-center mb-2">
                  {type.icon}
                </div>
                <span className="text-sm text-center">{type.name}</span>
              </div>
            ))}
          </div>
          
          <div className="mt-6 text-sm text-gray-600">
            If you don't see your format listed here, please upload it as a zip file.
          </div>
        </div>
        
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="default">Continue</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
