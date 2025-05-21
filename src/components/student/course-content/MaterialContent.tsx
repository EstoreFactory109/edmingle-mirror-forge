
import React from 'react';
import { AspectRatio } from '@/components/ui/aspect-ratio';
import { AudioLines } from 'lucide-react';
import { Material } from '@/types/curriculum';
import { getYoutubeEmbedUrl, isYoutubeUrl } from '@/utils/videoUtils';

interface MaterialContentProps {
  material: Material | null;
}

const MaterialContent: React.FC<MaterialContentProps> = ({ material }) => {
  if (!material) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-500">Select a lesson to start learning</p>
      </div>
    );
  }

  switch (material.type.toLowerCase()) {
    case 'youtube':
      return (
        <div className="mb-4">
          <h3 className="text-xl font-bold mb-2">{material.title}</h3>
          {material.url ? (
            <div className="relative w-full rounded-lg overflow-hidden">
              <AspectRatio ratio={16 / 9}>
                <iframe 
                  src={getYoutubeEmbedUrl(material.url) || ''}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                  allowFullScreen
                  className="absolute top-0 left-0 w-full h-full"
                  title={material.title}
                ></iframe>
              </AspectRatio>
            </div>
          ) : (
            <div className="bg-gray-200 p-8 text-center rounded-md">
              <p>YouTube video URL not available</p>
            </div>
          )}
          {renderDescription(material)}
        </div>
      );
    
    case 'video':
      return (
        <div className="mb-4">
          <h3 className="text-xl font-bold mb-2">{material.title}</h3>
          {material.url ? (
            <div>
              {isYoutubeUrl(material.url) ? (
                <div className="relative w-full rounded-lg overflow-hidden">
                  <AspectRatio ratio={16 / 9}>
                    <iframe 
                      src={getYoutubeEmbedUrl(material.url) || ''}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                      allowFullScreen
                      className="absolute top-0 left-0 w-full h-full"
                      title={material.title}
                    ></iframe>
                  </AspectRatio>
                </div>
              ) : (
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
          {renderDescription(material)}
        </div>
      );
    
    case 'image':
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
          {renderDescription(material)}
        </div>
      );
    
    case 'audio':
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
          {renderDescription(material)}
        </div>
      );
    
    case 'document':
    case 'pdf':
      return (
        <div className="mb-4">
          <h3 className="text-xl font-bold mb-4">{material.title}</h3>
          {material.url ? (
            <div className="border rounded-lg overflow-hidden">
              <iframe 
                src={`${material.url}#toolbar=0&navpanes=0`}
                className="w-full h-[600px]"
                title={material.title}
              ></iframe>
            </div>
          ) : (
            <div className="bg-gray-200 p-8 text-center rounded-md">
              <p>Document not available</p>
            </div>
          )}
          {renderDescription(material)}
        </div>
      );
    
    case 'text':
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
    
    case 'quiz':
      return (
        <div className="mb-4">
          <h3 className="text-xl font-bold mb-4">{material.title}</h3>
          <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-md">
            <p>This quiz will be available soon. Stay tuned!</p>
          </div>
        </div>
      );
    
    default:
      return (
        <div className="mb-4">
          <h3 className="text-xl font-bold mb-4">{material.title}</h3>
          {material.description && (
            <p className="text-gray-700">{material.description}</p>
          )}
        </div>
      );
  }
};

const renderDescription = (material: Material) => {
  if (material.description) {
    return (
      <div className="mt-4">
        <h4 className="font-semibold mb-2">Description</h4>
        <p className="text-gray-700">{material.description}</p>
      </div>
    );
  }
  return null;
};

export default MaterialContent;
