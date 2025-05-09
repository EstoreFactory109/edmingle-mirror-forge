
import React, { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

const EnrolledCourses = () => {
  // Mock data for courses
  const courses = [
    { 
      id: 1, 
      title: 'Private: P101 Wednesday Class recording', 
      completed: 0, 
      total: 1, 
      progress: 0,
      rating: 0,
      status: 'enrolled'
    },
    { 
      id: 2, 
      title: 'Private: P101 Tuesday Class Recording', 
      completed: 0, 
      total: 1, 
      progress: 0,
      rating: 0,
      status: 'active'
    },
    { 
      id: 3, 
      title: 'Private: P101 Friday Class recording', 
      completed: 0, 
      total: 1, 
      progress: 0,
      rating: 0,
      status: 'completed'
    },
  ];
  
  const enrolledCourses = courses.filter(c => c.status === 'enrolled');
  const activeCourses = courses.filter(c => c.status === 'active');
  const completedCourses = courses.filter(c => c.status === 'completed');
  
  const [activeTab, setActiveTab] = useState('enrolled');
  
  // Render course card
  const renderCourseCard = (course) => (
    <Card key={course.id} className="overflow-hidden mb-6">
      <div className="grid grid-cols-1 md:grid-cols-3">
        <div className="bg-gray-100 h-44 md:h-full flex items-center justify-center">
          <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" className="text-gray-300"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.29 7 12 12 20.71 7"/><line x1="12" x2="12" y1="22" y2="12"/></svg>
        </div>
        <div className="col-span-2 p-4">
          <div className="flex mb-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <svg 
                key={star}
                xmlns="http://www.w3.org/2000/svg" 
                width="20" height="20" 
                viewBox="0 0 24 24" 
                fill="none" 
                stroke="currentColor" 
                strokeWidth="2" 
                strokeLinecap="round" 
                strokeLinejoin="round" 
                className="text-gray-300"
              >
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
              </svg>
            ))}
          </div>
          
          <h3 className="text-lg font-bold">{course.title}</h3>
          <div className="flex justify-between mt-4">
            <span>{course.completed}/{course.total}</span>
            <span>{course.progress}% Complete</span>
          </div>
          <Progress value={course.progress} className="h-1 mb-4" />
          
          <div className="flex justify-center">
            <Button className="bg-edmingle-primary hover:bg-red-600 w-full md:w-56">
              Start Learning
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
  
  return (
    <div className="container p-6 max-w-6xl">
      <h1 className="text-2xl font-bold mb-6">Enrolled Courses</h1>
      
      <Tabs defaultValue="enrolled" value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-6 border-b w-full justify-start rounded-none p-0 h-auto">
          <TabsTrigger 
            value="enrolled" 
            className={`px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none`}
          >
            Enrolled Courses ({enrolledCourses.length})
          </TabsTrigger>
          <TabsTrigger 
            value="active" 
            className={`px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none`}
          >
            Active Courses ({activeCourses.length})
          </TabsTrigger>
          <TabsTrigger 
            value="completed" 
            className={`px-4 py-2 border-b-2 data-[state=active]:border-edmingle-primary border-transparent rounded-none data-[state=active]:bg-transparent data-[state=active]:shadow-none`}
          >
            Completed Courses
          </TabsTrigger>
        </TabsList>
        
        <TabsContent value="enrolled">
          <div>
            {enrolledCourses.map(course => renderCourseCard(course))}
          </div>
        </TabsContent>
        
        <TabsContent value="active">
          <div>
            {activeCourses.map(course => renderCourseCard(course))}
          </div>
        </TabsContent>
        
        <TabsContent value="completed">
          <div>
            {completedCourses.map(course => renderCourseCard(course))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default EnrolledCourses;
