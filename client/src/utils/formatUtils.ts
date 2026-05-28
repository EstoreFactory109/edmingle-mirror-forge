/**
 * Utility functions for formatting text content
 */

/**
 * Formats description text by converting HTML br tags to newlines and stripping other HTML tags.
 * Handles both regular HTML tags and HTML-encoded tags (e.g., &lt;br&gt;).
 * 
 * @param text - The text to format (may contain HTML)
 * @returns Formatted plain text with newlines
 */
export const formatDescription = (text?: string | null): string => {
  if (!text) return '';
  
  return text
    // Handle HTML-encoded br tags: &lt;br&gt;, &lt;br/&gt;, &lt;br /&gt;
    .replace(/&lt;br\s*\/?&gt;/gi, '\n')
    // Handle regular br tags: <br>, <br/>, <br />
    .replace(/<br\s*\/?>/gi, '\n')
    // Handle HTML-encoded tags (remove them)
    .replace(/&lt;[^&]*&gt;/gi, '')
    // Handle regular HTML tags (remove them)
    .replace(/<[^>]+>/g, '')
    // Trim extra whitespace
    .trim();
};

/**
 * Truncates text to a specified length, adding ellipsis if truncated.
 * 
 * @param text - The text to truncate
 * @param maxLength - Maximum length before truncation
 * @returns Truncated text with ellipsis if needed
 */
export const truncateText = (text: string, maxLength: number): string => {
  if (!text || text.length <= maxLength) return text;
  return text.slice(0, maxLength).trim() + '...';
};

/**
 * Formats description for display in HTML context (converts br to actual line breaks).
 * Use this when you need to render with dangerouslySetInnerHTML but want clean output.
 * 
 * @param text - The text to format
 * @returns HTML-safe formatted text
 */
export const formatDescriptionForHtml = (text?: string | null): string => {
  if (!text) return '';
  
  return text
    // Handle HTML-encoded br tags and convert to actual br
    .replace(/&lt;br\s*\/?&gt;/gi, '<br>')
    // Normalize br tags
    .replace(/<br\s*\/?>/gi, '<br>')
    // Remove other HTML-encoded tags
    .replace(/&lt;(?!br)[^&]*&gt;/gi, '')
    .trim();
};

/**
 * Removes embedded price snippets from HTML (e.g. "₹ 2800 /mo") so pricing
 * is only shown in the dedicated package selector, not duplicated in copy.
 */
export const removePricesFromHtml = (html?: string | null): string => {
  if (!html) return '';

  return html
    .replace(/[₹$€£]\s*\d+[\d,]*/gi, '')
    .replace(/\/\s*(mo|month|week|day|yr|year)\s*/gi, '')
    .replace(/~~\s*[₹$€£]?\s*\d+[\d,]*\s*~~/gi, '')
    .replace(/[₹$€£]?\s*\d+[\d,]*\s*-\s*[₹$€£]?\s*\d+[\d,]*/gi, '')
    .replace(/(<br\s*\/?>){3,}/gi, '<br><br>')
    .replace(/(<br\s*\/?>\s*){2,}/gi, '<br><br>')
    .trim();
};

/** Course detail HTML: format line breaks and strip stray price text. */
export const formatCourseContentHtml = (text?: string | null): string => {
  return formatDescriptionForHtml(removePricesFromHtml(text));
};

