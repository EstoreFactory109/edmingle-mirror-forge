
import React from 'react';
import EmptyState from '@/components/student/EmptyState';

const QuizAttempts = () => {
  return (
    <div className="container p-6 max-w-6xl">
      <h1 className="text-2xl font-bold mb-6 text-gray-800">My Quiz Attempts</h1>
      <EmptyState 
        image="/lovable-uploads/53f8a9f6-9c22-4215-9f4d-ad6105a9e614.png"
        title="No Quiz Attempts"
        message="You haven't attempted any quizzes yet."
      />
    </div>
  );
};

export default QuizAttempts;
