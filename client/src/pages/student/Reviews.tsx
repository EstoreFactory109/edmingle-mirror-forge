
import React from 'react';
import EmptyState from '@/components/student/EmptyState';

const Reviews = () => {
  return (
    <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
      <h1 className="text-2xl font-bold mb-6 text-gray-800">Reviews</h1>
      <EmptyState 
        image="/lovable-uploads/53f8a9f6-9c22-4215-9f4d-ad6105a9e614.png"
        title="No Reviews Yet"
        message="You haven't submitted any reviews for your courses yet."
      />
    </div>
  );
};

export default Reviews;
