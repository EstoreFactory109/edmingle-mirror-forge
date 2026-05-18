
import React from 'react';
import EmptyState from '@/components/student/EmptyState';

const Wishlist = () => {
  return (
    <div className="container w-full max-w-6xl min-w-0 p-4 sm:p-6">
      <h1 className="text-2xl font-bold mb-6 text-gray-800">Wishlist</h1>
      <EmptyState 
        image="/lovable-uploads/53f8a9f6-9c22-4215-9f4d-ad6105a9e614.png"
        title="Your Wishlist is Empty"
        message="You haven't added any courses to your wishlist yet."
      />
    </div>
  );
};

export default Wishlist;
