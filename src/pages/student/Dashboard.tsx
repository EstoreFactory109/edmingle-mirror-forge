
import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/contexts/AuthContext';

const Dashboard = () => {
  const { user } = useAuth();
  const firstName = user?.user_metadata?.first_name || 'Student';

  // Mock data
  const courseStats = {
    enrolled: 6,
    active: 2,
    completed: 0
  };

  const inProgressCourse = {
    id: 1,
    title: 'New Course test',
    completedLessons: 0,
    totalLessons: 1,
    imageUrl: '',
    rating: 0
  };

  return (
    <div className="container p-6 max-w-6xl">
      <Card className="mb-6 border border-red-100 bg-red-50">
        <CardContent className="p-4 flex items-center justify-between">
          <div className="flex items-center">
            <div className="text-red-600 mr-2">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-info"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
            </div>
            <span>Set Your Profile Photo</span>
          </div>
          <Button variant="outline" className="bg-red-100 text-red-600 border-red-200">Click Here</Button>
        </CardContent>
      </Card>

      <h1 className="text-2xl font-bold mb-6">Dashboard</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
        <Card>
          <CardContent className="p-6 flex flex-col items-center">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-edmingle-primary"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
            </div>
            <h2 className="text-4xl font-bold">{courseStats.enrolled}</h2>
            <p className="text-center text-gray-500">Enrolled Courses</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 flex flex-col items-center">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-edmingle-primary"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
            </div>
            <h2 className="text-4xl font-bold">{courseStats.active}</h2>
            <p className="text-center text-gray-500">Active Courses</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 flex flex-col items-center">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-edmingle-primary"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>
            </div>
            <h2 className="text-4xl font-bold">{courseStats.completed}</h2>
            <p className="text-center text-gray-500">Completed Courses</p>
          </CardContent>
        </Card>
      </div>

      <h2 className="text-xl font-bold mb-4">In Progress Courses</h2>

      <div className="mb-6">
        <Card className="overflow-hidden">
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
                <span className="ml-2 text-sm">0.00</span>
              </div>
              
              <h3 className="text-lg font-bold">{inProgressCourse.title}</h3>
              <p className="text-sm text-gray-500 mb-2">
                Completed Lessons: {inProgressCourse.completedLessons} of {inProgressCourse.totalLessons} lesson
              </p>

              <Progress value={(inProgressCourse.completedLessons / inProgressCourse.totalLessons) * 100} className="h-1 mb-1" />
              <div className="flex justify-end">
                <span className="text-sm">{Math.round((inProgressCourse.completedLessons / inProgressCourse.totalLessons) * 100)}% Complete</span>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default Dashboard;
