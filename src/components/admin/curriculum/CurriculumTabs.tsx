
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface CurriculumTabsProps {
  activeTab: string;
  setActiveTab: (value: string) => void;
  children: React.ReactNode;
  sectionsCount: number;
}

export const CurriculumTabs = ({ 
  activeTab, 
  setActiveTab, 
  children, 
  sectionsCount 
}: CurriculumTabsProps) => {
  return (
    <>
      <div className="border-b mb-6">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="bg-transparent border-b-0">
            <TabsTrigger 
              value="sections" 
              className="data-[state=active]:border-b-2 data-[state=active]:border-blue-600 data-[state=active]:text-blue-600 rounded-none"
            >
              Sections
            </TabsTrigger>
            <TabsTrigger 
              value="tests" 
              className="data-[state=active]:border-b-2 data-[state=active]:border-blue-600 data-[state=active]:text-blue-600 rounded-none"
            >
              Tests
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      
      <div className="flex items-center mb-6">
        <div className="text-sm">
          Sections <span className="ml-2 bg-gray-200 px-2 py-1 rounded">{sectionsCount}</span>
        </div>
        <div className="text-sm ml-4">
          Materials <span className="ml-2 bg-gray-200 px-2 py-1 rounded">0</span>
        </div>
      </div>
      
      {children}
    </>
  );
};
