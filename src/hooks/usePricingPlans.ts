
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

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
      const { data: pricingData, error: pricingError } = await supabase
        .from('pricing_plans')
        .select('*')
        .eq('course_id', courseId);
        
      if (!pricingError && pricingData) {
        const formattedPricingPlans = pricingData.map(plan => ({
          id: plan.id,
          name: plan.name || "Standard Plan",
          type: plan.is_active ? "Active" : "Inactive",
          price: plan.price || 0,
          currency: plan.currency || "INR",
          expiry: plan.expiry_duration ? `${plan.expiry_duration} ${plan.expiry_unit}` : null,
          is_active: plan.is_active,
          course_id: plan.course_id
        }));
        
        setPricingPlans(formattedPricingPlans);
      } else {
        console.error("Error fetching pricing plans:", pricingError);
        setPricingPlans([]);
      }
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
