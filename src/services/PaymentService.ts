
import { supabase } from "@/integrations/supabase/client";
import { PricingPlan } from "@/hooks/usePricingPlans";

export interface RazorpayConfig {
  key_id: string;
  key_secret?: string;
  active: boolean;
}

export interface PaymentDetails {
  enrollmentId: string;
  amount: number;
  currency: string;
  courseName: string;
  courseId: string;
  name: string;
  email: string;
  contactNumber?: string;
  pricingPlanId: string;
}

const RAZORPAY_CONFIG_KEY = 'razorpay_config';

export class PaymentService {
  static async loadRazorpayScript(): Promise<boolean> {
    return new Promise((resolve) => {
      // Check if already loaded
      if (window.Razorpay) {
        resolve(true);
        return;
      }

      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => {
        console.error("Failed to load Razorpay script");
        resolve(false);
      };
      document.body.appendChild(script);
    });
  }

  static async getRazorpayConfig(): Promise<RazorpayConfig | null> {
    try {
      // First check local storage cache for improved performance
      const cachedConfig = localStorage.getItem(RAZORPAY_CONFIG_KEY);
      if (cachedConfig) {
        try {
          const parsedConfig = JSON.parse(cachedConfig);
          // Only use cache if it has the required fields and is active
          if (parsedConfig.key_id && typeof parsedConfig.active === 'boolean') {
            console.log("Using cached Razorpay config");
            return parsedConfig;
          }
        } catch (e) {
          console.warn("Invalid cached Razorpay config, fetching from database");
          localStorage.removeItem(RAZORPAY_CONFIG_KEY);
        }
      }

      // Fetch from database if no valid cache
      const { data, error } = await supabase
        .from("razorpay_integration")
        .select("key_id, key_secret, active")
        .maybeSingle();

      if (error) {
        console.error("Error fetching Razorpay config:", error);
        return null;
      }

      if (data) {
        // Cache the config for future use (omit key_secret for security)
        const configToCache = {
          key_id: data.key_id,
          active: data.active
        };
        localStorage.setItem(RAZORPAY_CONFIG_KEY, JSON.stringify(configToCache));
        
        return data as RazorpayConfig;
      }
      
      return null;
    } catch (error) {
      console.error("Error in getRazorpayConfig:", error);
      return null;
    }
  }

  static async clearRazorpayConfigCache(): Promise<void> {
    localStorage.removeItem(RAZORPAY_CONFIG_KEY);
  }

  static async createPaymentIntent(details: PaymentDetails): Promise<string | null> {
    try {
      console.log("Creating payment intent with details:", details);
      
      // Generate a unique payment intent ID
      const paymentIntentId = `intent_${new Date().getTime()}`;
      
      // Update the enrollment with the payment intent ID
      const { data, error } = await supabase
        .from("enrollments")
        .update({
          payment_intent_id: paymentIntentId,
          payment_status: "pending"
        })
        .eq("id", details.enrollmentId)
        .select()
        .single();

      if (error) {
        console.error("Error creating payment intent:", error);
        return null;
      }

      return paymentIntentId;
    } catch (error) {
      console.error("Error in createPaymentIntent:", error);
      return null;
    }
  }

  static async processPayment(details: PaymentDetails): Promise<boolean> {
    try {
      const config = await this.getRazorpayConfig();
      if (!config || !config.active || !config.key_id) {
        console.error("Razorpay is not configured or not active");
        return false;
      }

      const scriptLoaded = await this.loadRazorpayScript();
      if (!scriptLoaded) {
        console.error("Could not load Razorpay script");
        return false;
      }

      // Create a payment intent (would typically be done server-side)
      const paymentIntentId = await this.createPaymentIntent(details);
      if (!paymentIntentId) {
        return false;
      }

      // Open Razorpay checkout
      return new Promise((resolve) => {
        const options = {
          key: config.key_id,
          amount: details.amount * 100, // Razorpay amount is in paise
          currency: details.currency,
          name: "Pregnancy 101",
          description: `Enrollment for ${details.courseName}`,
          order_id: paymentIntentId,
          handler: async (response: any) => {
            console.log("Payment successful:", response);
            
            // Update enrollment status
            const { error } = await supabase
              .from("enrollments")
              .update({
                payment_status: "paid",
                payment_id: response.razorpay_payment_id,
                updated_at: new Date().toISOString()
              })
              .eq("id", details.enrollmentId);
              
            if (error) {
              console.error("Error updating enrollment after payment:", error);
              resolve(false);
              return;
            }
            
            // Create payment transaction record
            const { error: txnError } = await supabase
              .from("payment_transactions")
              .insert({
                user_id: details.email,
                amount: details.amount,
                currency: details.currency,
                status: "completed",
                payment_method: "razorpay",
                transaction_id: response.razorpay_payment_id,
                payment_date: new Date().toISOString()
              });
              
            if (txnError) {
              console.error("Error creating payment transaction:", txnError);
              // Still consider payment successful even if transaction record fails
            }
            
            resolve(true);
          },
          prefill: {
            name: details.name,
            email: details.email,
            contact: details.contactNumber
          },
          theme: {
            color: "#E57598" // Pregnancy101 primary color
          },
          modal: {
            ondismiss: () => {
              console.log("Payment cancelled by user");
              resolve(false);
            }
          }
        };

        const razorpay = new window.Razorpay(options);
        razorpay.open();
      });
    } catch (error) {
      console.error("Error processing payment:", error);
      return false;
    }
  }
}

// Add the Razorpay type to the global Window interface
declare global {
  interface Window {
    Razorpay: any;
  }
}
