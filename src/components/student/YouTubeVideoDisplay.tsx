
// src/components/student/YouTubeVideoDisplay.tsx
import React, { useState, useEffect, CSSProperties } from 'react';

interface YouTubeVideoDisplayProps {
  videoId: string;
}

const YouTubeVideoDisplay: React.FC<YouTubeVideoDisplayProps> = ({ videoId }) => {
  const [isMobile, setIsMobile] = useState(false);
  
  // Handle responsive design
  useEffect(() => {
    // Check if we're on mobile initially
    setIsMobile(window.innerWidth <= 767);
    
    // Update on window resize
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 767);
    };
    
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  
  // Define styles based on screen size with proper TypeScript types
  const desktopStyles: {
    ytWrapper: CSSProperties;
    ytFrameContainer: CSSProperties;
    ytFrameContainerIframe: CSSProperties;
  } = {
    ytWrapper: {
      overflow: 'hidden',
      maxWidth: '100%'
    },
    ytFrameContainer: {
      position: 'relative' as const,
      paddingBottom: '56.25%', 
      paddingTop: '25px',
      width: '300%',
      left: '-100%'
    },
    ytFrameContainerIframe: {
      position: 'absolute' as const, 
      top: 0, 
      left: 0, 
      width: '100%', 
      height: '100%'
    }
  };
  
  const mobileStyles: {
    ytWrapper: CSSProperties;
    ytFrameContainer: CSSProperties;
    ytFrameContainerIframe: CSSProperties;
  } = {
    ytWrapper: {
      maxWidth: '100%'
    },
    ytFrameContainer: {
      width: '100%'
    },
    ytFrameContainerIframe: {
      width: '100%',
      aspectRatio: '16/9',
      display: 'block'
    }
  };
  
  // Select appropriate styles based on screen size
  const styles = isMobile ? mobileStyles : desktopStyles;

  return (
    <div className="yt-wrapper" style={styles.ytWrapper}>
      <div className="yt-frame-container" style={styles.ytFrameContainer}>
        <iframe 
          src={`https://www.youtube.com/embed/${videoId}?autoplay=0&loop=1&color=white&controls=1&modestbranding=1&playsinline=1&rel=0&enablejsapi=1&playlist=${videoId}`} 
          title="YouTube video player" 
          frameBorder="0" 
          style={styles.ytFrameContainerIframe}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    </div>
  );
};

export default YouTubeVideoDisplay;
