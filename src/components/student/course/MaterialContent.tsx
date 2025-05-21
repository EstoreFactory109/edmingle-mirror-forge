
import React from 'react';
import { Material } from '@/types/curriculum';
import VideoMaterial from './MaterialRenderers/VideoMaterial';
import AudioMaterial from './MaterialRenderers/AudioMaterial';
import ImageMaterial from './MaterialRenderers/ImageMaterial';
import DocumentMaterial from './MaterialRenderers/DocumentMaterial';
import TextMaterial from './MaterialRenderers/TextMaterial';
import QuizMaterial from './MaterialRenderers/QuizMaterial';
import DefaultMaterial from './MaterialRenderers/DefaultMaterial';

interface MaterialContentProps {
  material: Material | null;
}

const MaterialContent = ({ material }: MaterialContentProps) => {
  if (!material) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-500">Select a lesson to start learning</p>
      </div>
    );
  }

  const renderContent = () => {
    switch (material.type.toLowerCase()) {
      case 'youtube':
      case 'video':
        return <VideoMaterial material={material} />;
      case 'audio':
        return <AudioMaterial material={material} />;
      case 'image':
        return <ImageMaterial material={material} />;
      case 'document':
      case 'pdf':
        return <DocumentMaterial material={material} />;
      case 'text':
        return <TextMaterial material={material} />;
      case 'quiz':
        return <QuizMaterial material={material} />;
      default:
        return <DefaultMaterial material={material} />;
    }
  };

  return renderContent();
};

export default MaterialContent;
