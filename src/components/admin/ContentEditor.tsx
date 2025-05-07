
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import { FileText, Youtube, Image, FileExcel, Plus, X } from 'lucide-react';

interface ContentEditorProps {
  initialValue: string;
  onChange: (content: string) => void;
  className?: string;
}

type ContentType = 'text' | 'youtube' | 'image' | 'file-excel' | 'file-text';

interface ContentBlock {
  type: ContentType;
  content: string;
  title?: string;
}

const ContentEditor = ({ initialValue, onChange, className = '' }: ContentEditorProps) => {
  // Parse initial value if it's JSON
  const parseInitialValue = (): ContentBlock[] => {
    try {
      if (!initialValue) return [];
      const parsed = JSON.parse(initialValue);
      return Array.isArray(parsed) ? parsed : [{ type: 'text', content: initialValue }];
    } catch (e) {
      return initialValue ? [{ type: 'text', content: initialValue }] : [];
    }
  };

  const [blocks, setBlocks] = useState<ContentBlock[]>(parseInitialValue);
  const [activeTab, setActiveTab] = useState<ContentType>('text');
  const [currentBlock, setCurrentBlock] = useState<ContentBlock>({ type: 'text', content: '', title: '' });

  const handleAddBlock = () => {
    const newBlocks = [...blocks, { ...currentBlock }];
    setBlocks(newBlocks);
    setCurrentBlock({ type: activeTab, content: '', title: '' });
    
    // Update parent component
    onChange(JSON.stringify(newBlocks));
  };

  const handleRemoveBlock = (index: number) => {
    const newBlocks = [...blocks];
    newBlocks.splice(index, 1);
    setBlocks(newBlocks);
    
    // Update parent component
    onChange(JSON.stringify(newBlocks));
  };

  const renderInputForContentType = () => {
    switch (activeTab) {
      case 'text':
        return (
          <Textarea
            placeholder="Enter text content..."
            value={currentBlock.content}
            onChange={(e) => setCurrentBlock({ ...currentBlock, type: 'text', content: e.target.value })}
            className="h-32"
          />
        );
      case 'youtube':
        return (
          <div className="space-y-2">
            <Input
              placeholder="Video title (optional)"
              value={currentBlock.title || ''}
              onChange={(e) => setCurrentBlock({ ...currentBlock, title: e.target.value })}
            />
            <Input
              placeholder="YouTube video URL or embed code"
              value={currentBlock.content}
              onChange={(e) => setCurrentBlock({ ...currentBlock, type: 'youtube', content: e.target.value })}
            />
            <p className="text-xs text-gray-500">
              Example: https://www.youtube.com/watch?v=dQw4w9WgXcQ
            </p>
          </div>
        );
      case 'image':
        return (
          <div className="space-y-2">
            <Input
              placeholder="Image title (optional)"
              value={currentBlock.title || ''}
              onChange={(e) => setCurrentBlock({ ...currentBlock, title: e.target.value })}
            />
            <Input
              placeholder="Image URL"
              value={currentBlock.content}
              onChange={(e) => setCurrentBlock({ ...currentBlock, type: 'image', content: e.target.value })}
            />
            <p className="text-xs text-gray-500">
              Enter a direct link to an image
            </p>
          </div>
        );
      case 'file-excel':
        return (
          <div className="space-y-2">
            <Input
              placeholder="Excel file title (optional)"
              value={currentBlock.title || ''}
              onChange={(e) => setCurrentBlock({ ...currentBlock, title: e.target.value })}
            />
            <Input
              placeholder="Excel file URL"
              value={currentBlock.content}
              onChange={(e) => setCurrentBlock({ ...currentBlock, type: 'file-excel', content: e.target.value })}
            />
          </div>
        );
      case 'file-text':
        return (
          <div className="space-y-2">
            <Input
              placeholder="Text file title (optional)"
              value={currentBlock.title || ''}
              onChange={(e) => setCurrentBlock({ ...currentBlock, title: e.target.value })}
            />
            <Input
              placeholder="Text file URL"
              value={currentBlock.content}
              onChange={(e) => setCurrentBlock({ ...currentBlock, type: 'file-text', content: e.target.value })}
            />
          </div>
        );
      default:
        return null;
    }
  };

  const renderPreview = (block: ContentBlock, index: number) => {
    switch (block.type) {
      case 'text':
        return (
          <div className="p-3 bg-white border rounded-md">
            <div className="flex justify-between mb-2">
              <span className="flex items-center text-sm font-medium">
                <FileText className="w-4 h-4 mr-1" /> Text Content
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-5 w-5 rounded-full p-0 text-red-500"
                onClick={() => handleRemoveBlock(index)}
              >
                <X className="h-3 w-3" />
              </Button>
            </div>
            <div className="text-sm whitespace-pre-wrap">{block.content}</div>
          </div>
        );
      case 'youtube':
        return (
          <div className="p-3 bg-white border rounded-md">
            <div className="flex justify-between mb-2">
              <span className="flex items-center text-sm font-medium">
                <Youtube className="w-4 h-4 mr-1 text-red-500" />
                {block.title || 'YouTube Video'}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-5 w-5 rounded-full p-0 text-red-500"
                onClick={() => handleRemoveBlock(index)}
              >
                <X className="h-3 w-3" />
              </Button>
            </div>
            <div className="text-xs text-blue-500 truncate">{block.content}</div>
          </div>
        );
      case 'image':
        return (
          <div className="p-3 bg-white border rounded-md">
            <div className="flex justify-between mb-2">
              <span className="flex items-center text-sm font-medium">
                <Image className="w-4 h-4 mr-1 text-purple-500" />
                {block.title || 'Image'}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-5 w-5 rounded-full p-0 text-red-500"
                onClick={() => handleRemoveBlock(index)}
              >
                <X className="h-3 w-3" />
              </Button>
            </div>
            {block.content && (
              <div className="max-h-32 overflow-hidden rounded">
                <img
                  src={block.content}
                  alt={block.title || 'Content image'}
                  className="w-full h-auto object-cover"
                  onError={(e) => (e.currentTarget.src = "https://placehold.co/600x400?text=Image+Not+Found")}
                />
              </div>
            )}
          </div>
        );
      case 'file-excel':
        return (
          <div className="p-3 bg-white border rounded-md">
            <div className="flex justify-between mb-2">
              <span className="flex items-center text-sm font-medium">
                <FileExcel className="w-4 h-4 mr-1 text-green-500" />
                {block.title || 'Excel File'}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-5 w-5 rounded-full p-0 text-red-500"
                onClick={() => handleRemoveBlock(index)}
              >
                <X className="h-3 w-3" />
              </Button>
            </div>
            <div className="text-xs text-blue-500 truncate">{block.content}</div>
          </div>
        );
      case 'file-text':
        return (
          <div className="p-3 bg-white border rounded-md">
            <div className="flex justify-between mb-2">
              <span className="flex items-center text-sm font-medium">
                <FileText className="w-4 h-4 mr-1 text-blue-500" />
                {block.title || 'Text File'}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-5 w-5 rounded-full p-0 text-red-500"
                onClick={() => handleRemoveBlock(index)}
              >
                <X className="h-3 w-3" />
              </Button>
            </div>
            <div className="text-xs text-blue-500 truncate">{block.content}</div>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Content blocks preview */}
      {blocks.length > 0 && (
        <div className="space-y-2 mb-4">
          <h4 className="text-sm font-medium">Content Blocks</h4>
          <div className="space-y-2">
            {blocks.map((block, i) => (
              <div key={i}>{renderPreview(block, i)}</div>
            ))}
          </div>
        </div>
      )}

      {/* Add new content block */}
      <div className="border rounded-md p-4 bg-gray-50">
        <h4 className="text-sm font-medium mb-3">Add Content Block</h4>
        
        <Tabs
          value={activeTab}
          onValueChange={(value) => {
            setActiveTab(value as ContentType);
            setCurrentBlock({ type: value as ContentType, content: '', title: '' });
          }}
          className="w-full"
        >
          <TabsList className="grid grid-cols-5">
            <TabsTrigger value="text" className="text-xs">
              <FileText className="h-4 w-4 mr-1" />
              <span className="hidden sm:inline">Text</span>
            </TabsTrigger>
            <TabsTrigger value="youtube" className="text-xs">
              <Youtube className="h-4 w-4 mr-1" />
              <span className="hidden sm:inline">YouTube</span>
            </TabsTrigger>
            <TabsTrigger value="image" className="text-xs">
              <Image className="h-4 w-4 mr-1" />
              <span className="hidden sm:inline">Image</span>
            </TabsTrigger>
            <TabsTrigger value="file-excel" className="text-xs">
              <FileExcel className="h-4 w-4 mr-1" />
              <span className="hidden sm:inline">Excel</span>
            </TabsTrigger>
            <TabsTrigger value="file-text" className="text-xs">
              <FileText className="h-4 w-4 mr-1" />
              <span className="hidden sm:inline">Document</span>
            </TabsTrigger>
          </TabsList>
          
          <TabsContent value={activeTab} className="mt-4">
            {renderInputForContentType()}
          </TabsContent>
        </Tabs>

        <Button 
          className="mt-4" 
          size="sm"
          onClick={handleAddBlock} 
          disabled={!currentBlock.content}
        >
          <Plus className="h-4 w-4 mr-1" />
          Add {activeTab === 'text' ? 'Text' : 
               activeTab === 'youtube' ? 'Video' : 
               activeTab === 'image' ? 'Image' : 
               activeTab === 'file-excel' ? 'Excel File' : 
               'Document'}
        </Button>
      </div>
    </div>
  );
};

export default ContentEditor;
