
import React from 'react';
import { Material } from '@/types/curriculum';

interface TextMaterialProps {
  material: Material;
}

const TextMaterial = ({ material }: TextMaterialProps) => {
  return (
    <div className="mb-4">
      <h3 className="text-xl font-bold mb-4">{material.title}</h3>
      <div className="prose max-w-none">
        {material.content ? (
          <div dangerouslySetInnerHTML={{ __html: material.content }} />
        ) : (
          <p className="text-gray-500">No content available for this document</p>
        )}
      </div>
    </div>
  );
};

export default TextMaterial;
