
import React from 'react';
import { Skeleton } from '@/components/ui/skeleton';

const CourseContentSkeleton = () => {
  return (
    <div className="container max-w-7xl p-6">
      <div className="flex flex-col space-y-4">
        <Skeleton className="h-12 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-6">
          <div className="col-span-2">
            <Skeleton className="h-[400px] w-full" />
          </div>
          <div>
            <Skeleton className="h-[600px] w-full" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default CourseContentSkeleton;
