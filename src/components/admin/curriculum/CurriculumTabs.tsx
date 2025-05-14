
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface CurriculumTabsProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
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
    <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-4">
      <TabsList className="border-b w-full flex rounded-none p-0 h-auto">
        <TabsTrigger 
          value="sections" 
          className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary px-4 py-2 -mb-px data-[state=active]:bg-transparent"
        >
          Curriculum
        </TabsTrigger>
        <TabsTrigger 
          value="tests" 
          className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary px-4 py-2 -mb-px data-[state=active]:bg-transparent"
        >
          Tests
        </TabsTrigger>
      </TabsList>
      {children}
    </Tabs>
  );
};
