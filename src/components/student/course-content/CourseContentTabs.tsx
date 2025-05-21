
import React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { AspectRatio } from '@/components/ui/aspect-ratio';
import { Skeleton } from '@/components/ui/skeleton';
import { Material } from '@/types/curriculum';
import MaterialContent from './MaterialContent';

interface CourseContentTabsProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  activeMaterial: Material | null;
  course: any;
  meetings: any[];
  meetingsLoading: boolean;
}

const CourseContentTabs: React.FC<CourseContentTabsProps> = ({
  activeTab,
  setActiveTab,
  activeMaterial,
  course,
  meetings,
  meetingsLoading
}) => {
  return (
    <div className="flex-grow md:w-3/4">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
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

        <TabsContent value="curriculum" className="pt-6">
          <MaterialContent material={activeMaterial} />
        </TabsContent>

        <TabsContent value="overview" className="pt-6">
          <div className="space-y-4">
            <h2 className="text-xl font-bold">Course Description</h2>
            <p className="text-gray-700">{course.description}</p>
            
            {course.imageUrl && (
              <div className="mt-4">
                <div className="w-full">
                  <AspectRatio ratio={16 / 9}>
                    <img 
                      src={course.imageUrl} 
                      alt={course.title} 
                      className="rounded-lg object-cover w-full h-full" 
                    />
                  </AspectRatio>
                </div>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="zoom" className="pt-6">
          <div className="space-y-4">
            <h2 className="text-lg font-medium mb-4">Live Classes for this Course</h2>
            
            {meetingsLoading ? (
              <div className="space-y-6">
                {[...Array(2)].map((_, i) => (
                  <Skeleton key={i} className="h-40 w-full" />
                ))}
              </div>
            ) : meetings.length > 0 ? (
              <div className="space-y-4">
                {meetings.map(meeting => (
                  <ZoomMeetingCard key={meeting.id} meeting={meeting} />
                ))}
              </div>
            ) : (
              <div className="bg-gray-50 p-8 rounded-lg text-center">
                <p className="text-gray-500">No live classes have been scheduled for this course yet.</p>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="qa" className="pt-6">
          <div className="bg-gray-50 p-8 rounded-lg text-center">
            <h3 className="text-lg font-semibold mb-2">Have a question?</h3>
            <p className="text-gray-600 mb-4">Ask your instructor anything about the course content.</p>
            <Button className="bg-edmingle-primary hover:bg-edmingle-dark">
              Ask a Question
            </Button>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

// Import at the top level instead of dynamically
import ZoomMeetingCard from '@/components/student/ZoomMeetingCard';

export default CourseContentTabs;
