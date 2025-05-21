
import React from 'react';
import { AudioLines } from 'lucide-react';
import { Material } from '@/types/curriculum';

interface AudioMaterialProps {
  material: Material;
}

const AudioMaterial = ({ material }: AudioMaterialProps) => {
  return (
    <div className="mb-4">
      <h3 className="text-xl font-bold mb-2">{material.title}</h3>
      {material.url ? (
        <div className="bg-gray-100 p-6 rounded-lg border border-gray-200">
          <div className="w-full flex justify-center mb-4">
            <AudioLines className="h-24 w-24 text-edmingle-primary opacity-75" />
          </div>
          <audio 
            controls 
            className="w-full"
          >
            <source src={material.url} type={`audio/${material.url.split('.').pop()}`} />
            Your browser does not support the audio element.
          </audio>
        </div>
      ) : (
        <div className="bg-gray-200 p-8 text-center rounded-md">
          <p>Audio not available</p>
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

export default AudioMaterial;
