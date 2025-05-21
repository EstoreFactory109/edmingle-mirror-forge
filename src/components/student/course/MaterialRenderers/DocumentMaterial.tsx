
import React from 'react';
import { Material } from '@/types/curriculum';

interface DocumentMaterialProps {
  material: Material;
}

const DocumentMaterial = ({ material }: DocumentMaterialProps) => {
  return (
    <div className="mb-4">
      <h3 className="text-xl font-bold mb-4">{material.title}</h3>
      {material.url ? (
        <div className="border rounded-lg overflow-hidden">
          <iframe 
            src={`${material.url}#toolbar=0&navpanes=0`}
            className="w-full h-[600px]"
          ></iframe>
        </div>
      ) : (
        <div className="bg-gray-200 p-8 text-center rounded-md">
          <p>Document not available</p>
        </div>
      )}
      {material.description && (
        <div className="mt-4">
          <h4 className="font-semibold mb-2">Description</h4>
          <p className="text-gray-700">{material.description}</p>
        </div>
      )}
    </div>
  );
};

export default DocumentMaterial;
