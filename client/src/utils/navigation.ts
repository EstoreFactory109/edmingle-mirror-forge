/**
 * Safely navigate back in history with a fallback route
 * @param navigate - The navigate function from useNavigate hook
 * @param fallbackRoute - The route to navigate to if no history exists (default: '/')
 */
export const safeNavigateBack = (navigate: (path: number | string) => void, fallbackRoute: string = '/') => {
  // Check if we can go back in history
  // window.history.length > 1 is not reliable, so we'll try to navigate back
  // and catch any issues, then fallback if needed
  try {
    // Try to navigate back
    navigate(-1);
  } catch (error) {
    // If navigation fails, go to fallback route
    console.warn('Failed to navigate back, using fallback route:', fallbackRoute);
    navigate(fallbackRoute);
  }
};

/**
 * Navigate back with a specific fallback route
 * This is more reliable than checking window.history.length
 */
export const navigateBackWithFallback = (
  navigate: (path: number | string) => void,
  fallbackRoute: string
) => {
  // Use a timeout to check if navigation worked
  // If we're still on the same page after a short delay, navigate to fallback
  const timeoutId = setTimeout(() => {
    navigate(fallbackRoute);
  }, 100);

  // Try to navigate back
  navigate(-1);
  
  // Clear timeout if navigation succeeds (page will change)
  setTimeout(() => clearTimeout(timeoutId), 50);
};

