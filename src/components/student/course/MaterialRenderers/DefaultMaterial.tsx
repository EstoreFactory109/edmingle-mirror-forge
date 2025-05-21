
import React from 'react';
import { Material } from '@/types/curriculum';

interface DefaultMaterialProps {
  material: Material;
}

const DefaultMaterial = ({ material }: DefaultMaterialProps) => {
  return (
    <div className="mb-4">
      <h3 className="text-xl font-bold mb-4">{material.title}</h3>
      {material.description && (
        <p className="text-gray-700">{material.description}</p>
      )}
    </div>
  );
};

export default DefaultMaterial;
