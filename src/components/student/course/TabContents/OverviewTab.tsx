
import React from 'react';
import { AspectRatio } from '@/components/ui/aspect-ratio';

interface OverviewTabProps {
  course: {
    description: string;
    imageUrl?: string;
    title: string;
  } | null;
}

const OverviewTab = ({ course }: OverviewTabProps) => {
  if (!course) return null;
  
  return (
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
  );
};

export default OverviewTab;
