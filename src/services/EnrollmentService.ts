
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
      
      // Check if user is already enrolled in this batch
      const { data: existingEnrollment, error: checkError } = await supabase
        .from('enrollments')
        .select('id, status, payment_status')
        .eq('student_id', details.userId)
        .eq('batch_id', details.batchId)
        .maybeSingle();
        
      if (checkError) {
        console.error("Error checking existing enrollment:", checkError);
      } else if (existingEnrollment) {
        console.log("Found existing enrollment:", existingEnrollment);
        
        // If already fully enrolled, inform the user
        if (existingEnrollment.payment_status === 'paid' && existingEnrollment.status === 'active') {
          console.log("User already has an active, paid enrollment");
          toast.info("You are already enrolled in this course");
          return true;
        }
        
        // If there's a pending enrollment, process the payment
        if (existingEnrollment.payment_status === 'pending') {
          console.log("Found pending enrollment, processing payment");
          return await this.processPaymentForExistingEnrollment({
            enrollmentId: existingEnrollment.id,
            ...details
          });
        }
      }
      
      // Check if course is free
      if (details.price <= 0) {
        console.log("Course is free, creating enrollment directly");
        return await this.createEnrollment(details);
      }
      
      // Course requires payment - create pending enrollment first
      const { data: pendingEnrollment, error: pendingError } = await supabase
        .from('enrollments')
        .insert({
          student_id: details.userId,
          batch_id: details.batchId,
          pricing_plan_id: details.pricingPlanId,
          status: 'pending',
          payment_status: 'pending'
        })
        .select('id')
        .single();
        
      if (pendingError) {
        console.error("Error creating pending enrollment:", pendingError);
        toast.error("Could not initiate enrollment process. Please try again.");
        return false;
      }
      
      console.log("Created pending enrollment:", pendingEnrollment);
      
      // Course requires payment, process it with the new enrollment ID
      console.log("Course requires payment, processing payment");
      const paymentResult = await this.processPaymentForExistingEnrollment({
        enrollmentId: pendingEnrollment.id,
        ...details
      });
      
      if (!paymentResult) {
        console.log("Payment failed or was cancelled");
        toast.error("Payment was not completed. Please try again.");
        return false;
      }
      
      console.log("Payment successful, enrollment completed");
      return true;
    } catch (error) {
      console.error("Error in enrollInCourse:", error);
      toast.error("An unexpected error occurred during enrollment. Please try again.");
      return false;
    }
  }
  
  /**
   * Process payment for an existing enrollment
   * 
   * @param details Enrollment details with enrollment ID
   * @returns Success status of the payment
   */
  private static async processPaymentForExistingEnrollment(details: EnrollmentDetails & { enrollmentId: string }): Promise<boolean> {
    try {
      // Check if Razorpay is configured
      const razorpayConfig = await PaymentService.getRazorpayConfig();
      if (!razorpayConfig || !razorpayConfig.active) {
        console.error("Razorpay is not configured or not active");
        toast.error("Payment processing is not currently available. Please try again later.");
        return false;
      }
      
      // Create payment information
      const paymentDetails: PaymentDetails = {
        enrollmentId: details.enrollmentId,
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
      
      console.log("Processing payment with details:", paymentDetails);
      
      // Process payment through PaymentService
      const paymentResult = await PaymentService.processPayment(paymentDetails);
      if (paymentResult) {
        console.log("Payment successful");
        
        // Verify enrollment status after payment
        const { data: updatedEnrollment } = await supabase
          .from('enrollments')
          .select('status, payment_status')
          .eq('id', details.enrollmentId)
          .single();
          
        if (updatedEnrollment && updatedEnrollment.payment_status === 'paid') {
          console.log("Enrollment is now active and paid");
          toast.success("You've been successfully enrolled in the course!");
        } else {
          console.log("Payment successful but enrollment status not updated yet");
          toast.success("Payment successful! Your enrollment is being processed.");
          
          // Try once more to update enrollment status
          await supabase
            .from('enrollments')
            .update({
              status: 'active',
              payment_status: 'paid',
              updated_at: new Date().toISOString()
            })
            .eq('id', details.enrollmentId);
        }
        
        return true;
      }
      
      console.log("Payment was not successful");
      return false;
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
  
  /**
   * Check and clean up pending enrollments that might be stuck
   * Can be called periodically to ensure no dangling enrollments
   */
  static async cleanupPendingEnrollments(userId: string): Promise<void> {
    try {
      // Get all pending enrollments older than 1 hour
      const oneHourAgo = new Date();
      oneHourAgo.setHours(oneHourAgo.getHours() - 1);
      
      const { data: pendingEnrollments, error } = await supabase
        .from('enrollments')
        .select('id, batch_id, pricing_plan_id, created_at')
        .eq('student_id', userId)
        .eq('payment_status', 'pending')
        .lt('created_at', oneHourAgo.toISOString());
        
      if (error) {
        console.error("Error fetching pending enrollments:", error);
        return;
      }
      
      if (pendingEnrollments && pendingEnrollments.length > 0) {
        console.log(`Found ${pendingEnrollments.length} stale pending enrollments to clean up`);
        
        // Delete stale pending enrollments
        const { error: deleteError } = await supabase
          .from('enrollments')
          .delete()
          .in('id', pendingEnrollments.map(e => e.id));
          
        if (deleteError) {
          console.error("Error cleaning up pending enrollments:", deleteError);
        } else {
          console.log("Successfully cleaned up stale pending enrollments");
        }
      }
    } catch (error) {
      console.error("Error in cleanupPendingEnrollments:", error);
    }
  }
}
