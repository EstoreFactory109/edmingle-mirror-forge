import { supabase } from "@/integrations/supabase/client";

export interface RazorpayConfig {
  key_id: string;
  active: boolean;
}

export interface PaymentDetails {
  amount: number;
  currency: string;
  courseName: string;
  courseId: string;
  name: string;
  email: string;
  contactNumber?: string;
  pricingPlanId: string;
  batchId?: string;
  userId?: string;
  enrollmentId?: string;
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
        .select("key_id, active")
        .eq("active", true)
        .maybeSingle();

      if (error) {
        console.error("Error fetching Razorpay config:", error);
        return null;
      }

      if (data) {
        // Cache the config for future use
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

  static async createOrder(details: PaymentDetails): Promise<any> {
    try {
      console.log("Creating Razorpay order with details:", details);
      
      // Call our secure edge function to create a Razorpay order
      const response = await supabase.functions.invoke('payment-api', {
        body: {
          action: 'create_order',
          data: {
            userId: details.userId,
            batchId: details.batchId,
            pricingPlanId: details.pricingPlanId,
            amount: details.amount,
            currency: details.currency,
            courseName: details.courseName,
            email: details.email,
            name: details.name,
            enrollmentId: details.enrollmentId
          }
        }
      });
      
      if (response.error) {
        console.error("Error creating Razorpay order:", response.error);
        return null;
      }
      
      return response.data;
    } catch (error) {
      console.error("Error in createOrder:", error);
      return null;
    }
  }

  static async verifyPayment(data: any): Promise<boolean> {
    try {
      const response = await supabase.functions.invoke('payment-api', {
        body: {
          action: 'verify_payment',
          data
        }
      });
      
      if (response.error) {
        console.error("Error verifying payment:", response.error);
        return false;
      }
      
      return response.data.success === true;
    } catch (error) {
      console.error("Error in verifyPayment:", error);
      return false;
    }
  }

  static async processPayment(details: PaymentDetails): Promise<boolean> {
    try {
      // Verify Razorpay is configured
      const config = await this.getRazorpayConfig();
      if (!config || !config.active || !config.key_id) {
        console.error("Razorpay is not configured or not active");
        return false;
      }

      // Load Razorpay script
      const scriptLoaded = await this.loadRazorpayScript();
      if (!scriptLoaded) {
        console.error("Could not load Razorpay script");
        return false;
      }

      // Create order through our server-side function
      const orderData = await this.createOrder(details);
      if (!orderData || !orderData.order_id) {
        console.error("Failed to create Razorpay order");
        return false;
      }

      // Open Razorpay checkout
      return new Promise((resolve) => {
        const options = {
          key: orderData.key_id,
          amount: orderData.amount, // Already in paise
          currency: orderData.currency,
          name: "Pregnancy 101",
          description: `Enrollment for ${details.courseName}`,
          order_id: orderData.order_id,
          handler: async function(response: any) {
            console.log("Payment successful:", response);
            
            // Verify payment
            const verified = await PaymentService.verifyPayment({
              userId: details.userId,
              batchId: details.batchId,
              pricingPlanId: details.pricingPlanId,
              enrollmentId: details.enrollmentId,
              paymentId: response.razorpay_payment_id,
              orderId: response.razorpay_order_id,
              signature: response.razorpay_signature,
              amount: orderData.amount
            });
            
            resolve(verified);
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
            ondismiss: function() {
              console.log("Payment cancelled by user");
              resolve(false);
            }
          }
        };

        const razorpay = new window.Razorpay(options);
        razorpay.on('payment.failed', function(response: any) {
          console.error('Payment failed:', response.error);
          resolve(false);
        });
        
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
