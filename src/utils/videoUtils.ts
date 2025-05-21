
/**
 * Utility functions for handling video URLs, particularly YouTube
 */

/**
 * Extracts YouTube video ID from various YouTube URL formats
 */
export const getYoutubeVideoId = (url: string): string | null => {
  if (!url) return null;
  
  // Regular expression to match various YouTube URL formats
  const regExp = /^(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:embed\/|watch\?v=|v\/)|youtu\.be\/)([\w-]{11})(?:\S+)?$/;
  const match = url.match(regExp);
  
  return match ? match[1] : null;
};

/**
 * Converts any YouTube URL to embed format
 */
export const getYoutubeEmbedUrl = (url: string): string | null => {
  const videoId = getYoutubeVideoId(url);
  return videoId ? `https://www.youtube.com/embed/${videoId}` : null;
};

/**
 * Checks if a URL is a YouTube video URL
 */
export const isYoutubeUrl = (url: string): boolean => {
  return !!getYoutubeVideoId(url);
};

/**
 * Normalizes a YouTube URL to embed format if it's a YouTube URL,
 * otherwise returns the original URL
 */
export const normalizeVideoUrl = (url: string, type: string): string => {
  if ((type === 'youtube' || type === 'video') && isYoutubeUrl(url)) {
    const embedUrl = getYoutubeEmbedUrl(url);
    return embedUrl || url;
  }
  return url;
};

/**
 * Detects whether a URL is likely to be a YouTube URL and returns appropriate material type
 */
export const detectMaterialTypeFromUrl = (url: string, currentType: string): string => {
  if (isYoutubeUrl(url)) {
    return 'youtube';
  }
  return currentType;
};
