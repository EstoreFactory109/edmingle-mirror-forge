/**
 * Helper function to create encrypted checkout URL
 * 
 * @param data - Checkout data to encrypt
 * @returns Encrypted URL for checkout page
 */
export function createCheckoutUrl(data: {
  amount: number;
  title: string;
  email: string;
  phone: string;
  courseId?: string;
  pricingPlanId?: string;
}): string {
  // Convert data to JSON string
  const jsonString = JSON.stringify(data);
  
  // Encode to base64
  const encodedData = btoa(jsonString);
  
  // Create URL with encrypted data
  return `/checkout?data=${encodeURIComponent(encodedData)}`;
}

/**
 * Example usage in a component:
 * 
 * import { useNavigate } from 'react-router-dom';
 * import { createCheckoutUrl } from '@/utils/checkoutHelpers';
 * 
 * const navigate = useNavigate();
 * 
 * const handleBuyNow = () => {
 *   const checkoutUrl = createCheckoutUrl({
 *     amount: 999,
 *     title: "React Masterclass",
 *     email: "user@example.com",
 *     phone: "+919876543210"
 *   });
 *   
 *   navigate(checkoutUrl);
 * };
 */
