import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SubBatchPage from "./SubBatch";
import ExtraClassesPage from "./ExtraClasses";

const SupplementaryClasses = () => {
  const [activeTab, setActiveTab] = useState("sub-batches");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Supplementary Classes</h1>
          <p className="text-sm text-gray-500">
            Manage sub batches and extra classes
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList>
          <TabsTrigger value="sub-batches">Sub Batches</TabsTrigger>
          <TabsTrigger value="extra-classes">Extra Classes</TabsTrigger>
        </TabsList>
        
        <TabsContent value="sub-batches" className="mt-6 space-y-6">
          <SubBatchPage />
        </TabsContent>
        
        <TabsContent value="extra-classes" className="mt-6 space-y-6">
          <ExtraClassesPage />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default SupplementaryClasses;

