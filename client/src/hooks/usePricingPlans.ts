
import { useState, useEffect } from "react";

export interface PricingPlan {
  id: string;
  name: string;
  type: string;
  price: number;
  currency: string;
  expiry: string | null;
  is_active: boolean;
  course_id: string;
}

export const usePricingPlans = (courseId: string | undefined) => {
  const [pricingPlans, setPricingPlans] = useState<PricingPlan[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchPricingPlans = async () => {
    if (!courseId) {
      setLoading(false);
      return;
    }
    
    setLoading(true);
    try {
      // TODO: Implement MongoDB API pricing plans endpoint
      // For now, return empty array to prevent Supabase errors
      console.log("Pricing plans not yet implemented with MongoDB API");
      setPricingPlans([]);
    } catch (error) {
      console.error("Error fetching pricing plans:", error);
      setPricingPlans([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPricingPlans();
  }, [courseId]);

  return {
    pricingPlans,
    loading,
    refetchPricingPlans: fetchPricingPlans
  };
};
