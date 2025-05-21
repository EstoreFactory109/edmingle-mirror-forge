
import React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface CourseHeaderProps {
  course: {
    title: string;
    instructor: string;
  } | null;
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

const CourseHeader = ({ course, activeTab, setActiveTab }: CourseHeaderProps) => {
  if (!course) return null;
  
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-bold text-gray-800">{course.title}</h1>
      <div className="text-sm text-gray-500 mt-1">
        <span>Instructor: {course.instructor}</span>
      </div>
      
      <Tabs defaultValue={activeTab} onValueChange={setActiveTab} className="mt-6">
        <TabsList className="border-b w-full justify-start rounded-none p-0 h-auto">
          <TabsTrigger 
            value="curriculum" 
            className="px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
          >
            Curriculum
          </TabsTrigger>
          <TabsTrigger 
            value="overview" 
            className="px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
          >
            Overview
          </TabsTrigger>
          <TabsTrigger 
            value="zoom" 
            className="px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
          >
            Live Classes
          </TabsTrigger>
          <TabsTrigger 
            value="qa" 
            className="px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none"
          >
            Q&A
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  );
};

export default CourseHeader;
