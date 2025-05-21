
import React from 'react';
import { AspectRatio } from '@/components/ui/aspect-ratio';
import { isYoutubeUrl, getYoutubeEmbedUrl } from '@/utils/videoUtils';
import { Material } from '@/types/curriculum';

interface VideoMaterialProps {
  material: Material;
}

const VideoMaterial = ({ material }: VideoMaterialProps) => {
  return (
    <div className="mb-4">
      <h3 className="text-xl font-bold mb-2">{material.title}</h3>
      {material.url ? (
        <div>
          {isYoutubeUrl(material.url) ? (
            // YouTube video embedded as iframe
            <div className="relative w-full rounded-lg overflow-hidden">
              <AspectRatio ratio={16 / 9}>
                <iframe 
                  src={getYoutubeEmbedUrl(material.url) || ''}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                  allowFullScreen
                  className="absolute top-0 left-0 w-full h-full"
                ></iframe>
              </AspectRatio>
            </div>
          ) : (
            // Regular video player
            <div className="relative w-full rounded-lg overflow-hidden">
              <AspectRatio ratio={16 / 9}>
                <video 
                  controls 
                  className="absolute top-0 left-0 w-full h-full"
                >
                  <source src={material.url} type="video/mp4" />
                  Your browser does not support the video tag.
                </video>
              </AspectRatio>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-gray-200 p-8 text-center rounded-md">
          <p>Video URL not available</p>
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

export default VideoMaterial;
