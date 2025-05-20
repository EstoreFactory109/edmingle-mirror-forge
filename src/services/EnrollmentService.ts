
import { supabase } from "@/integrations/supabase/client";
import { PaymentService, PaymentDetails } from "@/services/PaymentService";
import { toast } from "sonner";

export interface EnrollmentDetails {
  userId: string;
  courseId: string;
  batchId: string;
  pricingPlanId: string;
  price: number;
  courseName: string;
  userName: string;
  userEmail: string;
  userPhone?: string;
}

export class EnrollmentService {
  /**
   * Process enrollment with payment for a course
   * For paid courses, payment is processed first and enrollment happens only on successful payment
   * For free courses, enrollment happens immediately
   * 
   * @param details Enrollment details
   * @returns Success status of the enrollment process
   */
  static async enrollInCourse(details: EnrollmentDetails): Promise<boolean> {
    try {
      console.log("Enrolling user in course with details:", details);
      
      // Check if course is free
      if (details.price <= 0) {
        console.log("Course is free, creating enrollment directly");
        return await this.createEnrollment(details);
      }
      
      // Course requires payment
      console.log("Course requires payment, processing payment first");
      const paymentResult = await this.processPayment(details);
      if (!paymentResult) {
        console.log("Payment failed or was cancelled");
        toast.error("Payment was not completed. Please try again.");
        return false;
      }
      
      console.log("Payment successful, enrollment will be created automatically");
      return true;
    } catch (error) {
      console.error("Error in enrollInCourse:", error);
      toast.error("An unexpected error occurred during enrollment. Please try again.");
      return false;
    }
  }
  
  /**
   * Process payment for a course
   * If payment succeeds, enrollment is created automatically
   * 
   * @param details Enrollment details
   * @returns Success status of the payment
   */
  private static async processPayment(details: EnrollmentDetails): Promise<boolean> {
    try {
      // Check if Razorpay is configured
      const razorpayConfig = await PaymentService.getRazorpayConfig();
      if (!razorpayConfig || !razorpayConfig.active) {
        toast.error("Payment processing is not currently available. Please try again later.");
        return false;
      }
      
      // Create payment information
      const paymentDetails: PaymentDetails = {
        amount: details.price,
        currency: 'INR',
        courseId: details.courseId,
        courseName: details.courseName,
        name: details.userName,
        email: details.userEmail,
        contactNumber: details.userPhone,
        pricingPlanId: details.pricingPlanId,
        batchId: details.batchId,
        userId: details.userId
      };
      
      // Process payment through PaymentService
      return await PaymentService.processPayment(paymentDetails);
    } catch (error) {
      console.error("Error processing payment:", error);
      toast.error("An error occurred during payment processing. Please try again.");
      return false;
    }
  }
  
  /**
   * Create enrollment directly (for free courses)
   * 
   * @param details Enrollment details
   * @returns Success status of enrollment creation
   */
  private static async createEnrollment(details: EnrollmentDetails): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('enrollments')
        .insert([{
          student_id: details.userId,
          batch_id: details.batchId,
          pricing_plan_id: details.pricingPlanId,
          status: 'active',
          payment_status: 'paid'
        }]);
        
      if (error) {
        console.error("Error creating enrollment:", error);
        toast.error("Failed to complete enrollment. Please try again later.");
        return false;
      }
      
      toast.success("You've been successfully enrolled in the course!");
      return true;
    } catch (error) {
      console.error("Error creating enrollment:", error);
      toast.error("An error occurred during enrollment. Please try again.");
      return false;
    }
  }
}
