
import React from 'react';
import { Material } from '@/types/curriculum';

interface ImageMaterialProps {
  material: Material;
}

const ImageMaterial = ({ material }: ImageMaterialProps) => {
  return (
    <div className="mb-4">
      <h3 className="text-xl font-bold mb-2">{material.title}</h3>
      {material.url ? (
        <div className="w-full rounded-lg overflow-hidden border border-gray-200">
          <div className="max-h-[600px] overflow-auto flex justify-center bg-gray-100 p-2">
            <img 
              src={material.url} 
              alt={material.title} 
              className="max-w-full h-auto object-contain"
            />
          </div>
        </div>
      ) : (
        <div className="bg-gray-200 p-8 text-center rounded-md">
          <p>Image not available</p>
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

export default ImageMaterial;
