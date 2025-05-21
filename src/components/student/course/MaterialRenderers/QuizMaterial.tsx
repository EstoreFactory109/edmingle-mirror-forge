
import React from 'react';
import { Material } from '@/types/curriculum';

interface QuizMaterialProps {
  material: Material;
}

const QuizMaterial = ({ material }: QuizMaterialProps) => {
  return (
    <div className="mb-4">
      <h3 className="text-xl font-bold mb-4">{material.title}</h3>
      <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-md">
        <p>This quiz will be available soon. Stay tuned!</p>
      </div>
    </div>
  );
};

export default QuizMaterial;
