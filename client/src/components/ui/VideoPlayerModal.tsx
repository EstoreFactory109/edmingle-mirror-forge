import React, { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { X, Play, Pause, Volume2, VolumeX, Maximize, Minimize, RotateCcw, Loader2 } from 'lucide-react';
import './video-player.css';

interface VideoPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  videoUrl: string;
  title?: string;
  type?: string;
}

const VideoPlayerModal: React.FC<VideoPlayerModalProps> = ({
  isOpen,
  onClose,
  videoUrl,
  title = "Video Player",
  type = "video"
}) => {
  const videoRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  // Initialize video player
  useEffect(() => {
    if (!isOpen || !videoUrl) return;

    console.log('Initializing video player with:', { videoUrl, type });

    // Reset states
    setIsLoading(true);
    setHasError(false);
    setIsPlaying(false);

    // Wait for ref to be available
    const maxRetries = 20; // Maximum 1 second of retries (20 * 50ms)
    
    const initializeVideo = (currentRetry = 0) => {
      if (!videoRef.current) {
        if (currentRetry >= maxRetries) {
          console.error('Video ref not available after maximum retries');
          setHasError(true);
          setIsLoading(false);
          return;
        }
        // Retry after a short delay if ref is not available
        setTimeout(() => initializeVideo(currentRetry + 1), 50);
        return;
      }

      // Clear previous content
      videoRef.current.innerHTML = '';

      // For YouTube videos, use iframe with watermark minimization
      console.log('Video initialization - type:', type, 'videoUrl:', videoUrl);
      
      // Check if it's a YouTube URL even if type is not 'youtube'
      const isYouTubeEmbed = videoUrl.includes('youtube.com/embed/') || 
                            videoUrl.includes('youtu.be/') || 
                            videoUrl.includes('youtube.com/watch');
      
      if (type === 'youtube' || isYouTubeEmbed) {
        console.log('Using iframe for YouTube video (type:', type, ', isYouTubeEmbed:', isYouTubeEmbed, ')');
        const iframe = document.createElement('iframe');
        
        // Add parameters to minimize YouTube branding
        try {
          const url = new URL(videoUrl);
          url.searchParams.set('modestbranding', '1'); // Reduces YouTube branding
          url.searchParams.set('rel', '0'); // Don't show related videos
          url.searchParams.set('showinfo', '0'); // Hide video info
          url.searchParams.set('iv_load_policy', '3'); // Hide annotations
          url.searchParams.set('cc_load_policy', '0'); // Hide closed captions by default
          url.searchParams.set('fs', '1'); // Allow fullscreen
          url.searchParams.set('autoplay', '0'); // Don't autoplay
          url.searchParams.set('controls', '1'); // Show controls
          iframe.src = url.toString();
        } catch (error) {
          // If URL parsing fails, use the videoUrl as-is
          console.warn('Failed to parse YouTube URL, using as-is:', error);
          iframe.src = videoUrl;
        }
        
        iframe.width = '100%';
        iframe.height = '100%';
        iframe.frameBorder = '0';
        iframe.allowFullscreen = true;
        iframe.style.border = 'none';
        iframe.style.position = 'absolute';
        iframe.style.top = '0';
        iframe.style.left = '0';
        iframe.style.width = '100%';
        iframe.style.height = '100%';
        iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture');
        
        videoRef.current.appendChild(iframe);
        setIsLoading(false);
        return;
      }

      // For Vimeo videos, use iframe
      if (videoUrl.includes('vimeo.com')) {
        console.log('Using iframe for Vimeo video');
        const iframe = document.createElement('iframe');
        
        // Convert Vimeo URL to embed format
        let embedUrl = videoUrl;
        if (videoUrl.includes('/vimeo.com/')) {
          const videoId = videoUrl.split('/').pop();
          embedUrl = `https://player.vimeo.com/video/${videoId}?autoplay=0&controls=1&loop=0&muted=0`;
        }
        
        iframe.src = embedUrl;
        iframe.width = '100%';
        iframe.height = '100%';
        iframe.frameBorder = '0';
        iframe.allowFullscreen = true;
        iframe.style.border = 'none';
        iframe.style.overflow = 'hidden';
        iframe.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture');
        
        videoRef.current.appendChild(iframe);
        setIsLoading(false);
        return;
      }

      // For other videos, use simple HTML5 video element
      const videoElement = document.createElement('video');
      videoElement.src = videoUrl;
      videoElement.controls = true;
      videoElement.preload = 'metadata';
      videoElement.style.width = '100%';
      videoElement.style.height = '100%';
      videoElement.style.objectFit = 'contain';
      
      console.log('Creating HTML5 video element with URL:', videoUrl);
      console.log('Video element created:', videoElement);
      
      // Add event listeners
      videoElement.addEventListener('loadstart', () => {
        console.log('Video load started');
        setIsLoading(true);
      });
      
      videoElement.addEventListener('loadedmetadata', () => {
        console.log('Video metadata loaded, duration:', videoElement.duration);
        setDuration(videoElement.duration);
        setIsLoading(false);
      });
      
      videoElement.addEventListener('canplay', () => {
        console.log('Video can play');
        setIsLoading(false);
      });
      
      videoElement.addEventListener('play', () => {
        console.log('Video started playing');
        setIsPlaying(true);
      });
      
      videoElement.addEventListener('pause', () => {
        console.log('Video paused');
        setIsPlaying(false);
      });
      
      videoElement.addEventListener('timeupdate', () => {
        setCurrentTime(videoElement.currentTime);
      });
      
      videoElement.addEventListener('volumechange', () => {
        setVolume(videoElement.volume);
        setIsMuted(videoElement.muted);
      });
      
      videoElement.addEventListener('error', (error) => {
        console.error('Video error:', error);
        console.error('Video error details:', {
          error: error,
          src: videoElement.src,
          networkState: videoElement.networkState,
          readyState: videoElement.readyState,
          errorCode: videoElement.error?.code,
          errorMessage: videoElement.error?.message
        });
        setHasError(true);
        setIsLoading(false);
      });
      
      videoRef.current.appendChild(videoElement);
      console.log('Simple HTML5 video element created and appended to DOM');
    };

    // Start initialization
    initializeVideo();

    return () => {
      if (videoRef.current) {
        videoRef.current.innerHTML = '';
      }
    };
  }, [isOpen, videoUrl, type]);

  // Cleanup on close
  useEffect(() => {
    if (!isOpen && videoRef.current) {
      videoRef.current.innerHTML = '';
      setIsPlaying(false);
      setCurrentTime(0);
      setIsLoading(true);
      setHasError(false);
    }
  }, [isOpen]);


  const formatTime = (time: number): string => {
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const handleClose = () => {
    onClose();
  };

  const handleRetry = () => {
    setHasError(false);
    setIsLoading(true);
    // Clear the video container and let useEffect re-run
    if (videoRef.current) {
      videoRef.current.innerHTML = '';
    }
    // Force a re-render by updating a state
    setIsLoading(false);
    setTimeout(() => {
      setIsLoading(true);
    }, 100);
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl w-full p-0 bg-black">
        <DialogHeader className="p-4 pb-2">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-white text-lg font-medium truncate pr-4">
              {title}
            </DialogTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClose}
              className="text-white hover:bg-gray-800 p-2"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </DialogHeader>
        
        <div className="relative">
          {/* Video Player */}
          <div className="relative bg-black">
            <div 
              ref={videoRef} 
              className={`w-full relative overflow-hidden ${type === 'youtube' ? 'youtube-iframe-container' : ''}`}
              style={{
                height: '500px',
                background: '#000',
                position: 'relative'
              }}
            />
            
            {/* Loading State */}
            {isLoading && (
              <div className="video-loading">
                <Loader2 className="h-8 w-8 animate-spin" />
                <p className="mt-2 text-sm">Loading video...</p>
              </div>
            )}
            
            {/* Error State */}
            {hasError && (
              <div className="video-error">
                <p className="text-lg font-medium">Unable to load video</p>
                <p className="text-sm mt-1">Please check the video URL and try again</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRetry}
                  className="mt-3"
                >
                  Retry
                </Button>
              </div>
            )}
            
            {/* Custom Controls Overlay - Temporarily disabled to use Video.js default controls */}
            {false && type !== 'youtube' && !hasError && (
              <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4">
              {/* Progress Bar */}
              <div className="mb-3">
                <input
                  type="range"
                  min="0"
                  max={duration || 0}
                  value={currentTime}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  className="w-full h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                  style={{
                    background: `linear-gradient(to right, #3b82f6 0%, #3b82f6 ${(currentTime / duration) * 100}%, #4b5563 ${(currentTime / duration) * 100}%, #4b5563 100%)`
                  }}
                />
              </div>
              
              {/* Control Buttons */}
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <button
                    onClick={togglePlay}
                    className="video-controls-button"
                  >
                    {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                  </button>
                  
                  <button
                    onClick={restart}
                    className="video-controls-button"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                  
                  <button
                    onClick={toggleMute}
                    className="video-controls-button"
                  >
                    {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                  
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.1"
                    value={volume}
                    onChange={(e) => handleVolumeChange(Number(e.target.value))}
                    className="w-20 h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                  />
                </div>
                
                <div className="flex items-center space-x-3">
                  <span className="text-white text-sm">
                    {formatTime(currentTime)} / {formatTime(duration)}
                  </span>
                  
                  <button
                    onClick={toggleFullscreen}
                    className="video-controls-button"
                  >
                    {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default VideoPlayerModal;
