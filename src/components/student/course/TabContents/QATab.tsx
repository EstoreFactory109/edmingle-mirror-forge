
import React from 'react';
import { Button } from '@/components/ui/button';

const QATab = () => {
  return (
    <div className="bg-gray-50 p-8 rounded-lg text-center">
      <h3 className="text-lg font-semibold mb-2">Have a question?</h3>
      <p className="text-gray-600 mb-4">Ask your instructor anything about the course content.</p>
      <Button className="bg-edmingle-primary hover:bg-edmingle-dark">
        Ask a Question
      </Button>
    </div>
  );
};

export default QATab;
