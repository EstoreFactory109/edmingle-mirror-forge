
import React from 'react';

interface EmptyStateProps {
  image: string;
  title: string;
  message: string;
}

const EmptyState = ({ image, title, message }: EmptyStateProps) => {
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-8 flex flex-col items-center justify-center text-center">
      <div className="w-64 h-64 mb-4">
        <img src={image} alt="Empty state" className="w-full h-full object-contain" />
      </div>
      <h3 className="text-lg font-semibold text-gray-800 mb-2">{title}</h3>
      <p className="text-gray-500">{message}</p>
    </div>
  );
};

export default EmptyState;
