
import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/contexts/AuthContext';
import { BookOpen, Award, Trophy } from 'lucide-react';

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
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800">Welcome back, {firstName}!</h1>
      </div>

      {/* Profile Completion Banner */}
      <Card className="mb-6 border border-edmingle-light bg-edmingle-light">
        <CardContent className="p-4 flex items-center justify-between">
          <div className="flex items-center">
            <div className="text-edmingle-primary mr-2">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-info"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
            </div>
            <span className="text-gray-700">Complete your profile by adding a photo</span>
          </div>
          <Button 
            variant="outline" 
            className="bg-white text-edmingle-primary border-edmingle-primary hover:bg-edmingle-light"
          >
            Update Profile
          </Button>
        </CardContent>
      </Card>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
        <Card className="border-0 shadow-md">
          <CardContent className="p-6 flex flex-col items-center">
            <div className="w-16 h-16 bg-edmingle-light rounded-full flex items-center justify-center mb-4">
              <BookOpen className="h-8 w-8 text-edmingle-primary" />
            </div>
            <h2 className="text-4xl font-bold text-edmingle-primary">{courseStats.enrolled}</h2>
            <p className="text-center text-gray-500">Enrolled Courses</p>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-md">
          <CardContent className="p-6 flex flex-col items-center">
            <div className="w-16 h-16 bg-edmingle-light rounded-full flex items-center justify-center mb-4">
              <Award className="h-8 w-8 text-edmingle-primary" />
            </div>
            <h2 className="text-4xl font-bold text-edmingle-primary">{courseStats.active}</h2>
            <p className="text-center text-gray-500">Active Courses</p>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-md">
          <CardContent className="p-6 flex flex-col items-center">
            <div className="w-16 h-16 bg-edmingle-light rounded-full flex items-center justify-center mb-4">
              <Trophy className="h-8 w-8 text-edmingle-primary" />
            </div>
            <h2 className="text-4xl font-bold text-edmingle-primary">{courseStats.completed}</h2>
            <p className="text-center text-gray-500">Completed Courses</p>
          </CardContent>
        </Card>
      </div>

      {/* In Progress Courses */}
      <h2 className="text-xl font-bold mb-4 text-gray-800">In Progress Courses</h2>

      <div className="mb-6">
        <Card className="overflow-hidden border-0 shadow-md">
          <div className="grid grid-cols-1 md:grid-cols-3">
            <div className="bg-gray-100 h-44 md:h-full flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" className="text-gray-300"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.29 7 12 12 20.71 7"/><line x1="12" x2="12" y1="22" y2="12"/></svg>
            </div>
            <div className="col-span-2 p-6">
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
              
              <h3 className="text-lg font-bold text-gray-800">{inProgressCourse.title}</h3>
              <p className="text-sm text-gray-500 mb-2">
                Completed Lessons: {inProgressCourse.completedLessons} of {inProgressCourse.totalLessons} lesson
              </p>

              <Progress value={(inProgressCourse.completedLessons / inProgressCourse.totalLessons) * 100} className="h-2 bg-gray-100 mb-2" />
              <div className="flex justify-end mb-4">
                <span className="text-sm">{Math.round((inProgressCourse.completedLessons / inProgressCourse.totalLessons) * 100)}% Complete</span>
              </div>

              <div className="flex justify-end">
                <Button className="bg-edmingle-primary hover:bg-edmingle-dark">
                  Continue Learning
                </Button>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default Dashboard;
