
import React from 'react';

const Subscriptions = () => {
  return (
    <div className="container p-6 max-w-6xl">
      <h1 className="text-2xl font-bold mb-6">Subscriptions</h1>
      <div className="bg-white rounded-md shadow-sm border border-gray-100 p-8 flex flex-col items-center justify-center">
        <div className="w-64 h-64">
          <img src="/lovable-uploads/53f8a9f6-9c22-4215-9f4d-ad6105a9e614.png" alt="Empty mailbox" className="w-full h-full object-contain" />
        </div>
        <p className="text-gray-500 mt-4">No active subscriptions</p>
      </div>
    </div>
  );
};

export default Subscriptions;
