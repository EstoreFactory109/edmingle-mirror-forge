import serviceResponse from "@/utils/serviceResponse";
import Payment from "@/models/Payments/payments.model";
import PaymentTransaction from "@/models/Payments/payment_transactions.model";
import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
import PricingPlan from "@/models/Payments/pricing_plans.model";
import Course from "@/models/Courses/course.model";
import Profile from "@/models/Profile/profile.model";
import RenewalAudit from "@/models/Payments/renewal_audit.model";
import { calculateExpireDate, calculateExpireDateFromPricing } from "@/repository/Enrollment/enrollment.repository";
import { sendTextMessage } from "@/services/Whatsapp/sendWhatsAppMessage.service";
import { sendEmail } from "@/services/Email/email.service";
import logger from "@/utils/logger";
import { razorpayConfig } from "@/config/configurations";
import razorpay from "razorpay";
import mongoose, { Types } from "mongoose";
// import { format } from "date-fns";

class PaymentsRepository{
    private razorpay = new razorpay(razorpayConfig);

    // If the user explicitly selected a pricing option on the renewal page, the
    // chosen duration/durationType come through Razorpay order notes. Use that
    // to compute expire_date instead of guessing course.price[0].
    // Returns null if no selection was made (caller falls back to course pricing).
    private buildPricingFromNotes(notes: any): { duration: number; durationType: string } | null {
        if (!notes) return null;
        const rawDuration = notes.pricing_duration;
        const rawType = notes.pricing_duration_type;
        if (rawDuration === undefined || rawDuration === null || rawDuration === '') return null;
        const duration = typeof rawDuration === 'string' ? parseInt(rawDuration, 10) : Number(rawDuration);
        if (!Number.isFinite(duration) || duration <= 0) return null;
        const durationType = typeof rawType === 'string' && rawType.trim() ? rawType.trim() : 'monthly';
        return { duration, durationType };
    }

    // For renewals, extend FROM the current expire_date (if still in the future),
    // not from today. Otherwise users renewing early lose the remaining days.
    private getRenewalBaseDate(existingEnrollment: any): Date {
        const today = new Date();
        if (existingEnrollment?.expire_date) {
            const existing = new Date(existingEnrollment.expire_date);
            if (!isNaN(existing.getTime()) && existing.getTime() > today.getTime()) {
                return existing;
            }
        }
        return today;
    }

    // Fire-and-forget WhatsApp notification after a renewal verify attempt.
    // outcome 'extended'                  → success confirmation with new expire date
    // outcome 'expire_date_not_computed'  → "payment received, manual review" fallback
    // Never throws; never blocks payment success.
    private async notifyRenewalOutcome(
        enrollment: any,
        outcome: 'extended' | 'expire_date_not_computed'
    ): Promise<void> {
        try {
            const studentId = enrollment?.student_id;
            if (!studentId) return;
            const profile = await Profile.findById(studentId).select("phone first_name email").lean();
            const phone = (profile as any)?.phone;
            const email = (profile as any)?.email;
            const firstName = (profile as any)?.first_name || "";

            if (!phone && !email) {
                logger.warn(`Renewal notification skipped: no phone OR email on profile ${studentId}`);
                return;
            }

            const courseTitle = enrollment.course_id?.title
                || (await Course.findById(enrollment.course_id).select("title").lean())?.title
                || "your course";

            let body: string;
            let subject: string;
            if (outcome === 'extended') {
                const validUntil = enrollment.expire_date
                    ? new Date(enrollment.expire_date).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
                    : "the updated date in your dashboard";
                subject = `Renewal successful — "${courseTitle}"`;
                body = [
                    `Hi ${firstName}!`,
                    ``,
                    `Your renewal for "${courseTitle}" is successful. Your access is now valid until ${validUntil}.`,
                    ``,
                    `If you have questions, just reply to this message.`
                ].join("\n");
            } else {
                subject = `Renewal payment received — "${courseTitle}" (manual review)`;
                body = [
                    `Hi ${firstName}!`,
                    ``,
                    `We've received your renewal payment for "${courseTitle}", but our team needs to apply it manually. You'll hear from us within 24 hours.`,
                    ``,
                    `Sorry for the delay — reply to this message if it's urgent.`
                ].join("\n");
            }

            let whatsappOk = false;
            if (phone) {
                const result = await sendTextMessage(phone, body);
                whatsappOk = result.success;
                if (!whatsappOk) {
                    logger.warn(`Renewal WhatsApp send failed for ${phone}: ${result.error}`);
                }
            }

            // Email fallback: only when WhatsApp failed OR phone missing AND profile has email.
            // sendEmail is a no-op (returns success:false, transport:'noop') if RESEND_API_KEY
            // isn't configured, so this stays silent in environments without email enabled.
            if (!whatsappOk && email) {
                const emailResult = await sendEmail(email, subject, body);
                if (emailResult.success) {
                    logger.info(`Renewal notification delivered via email to ${email} (WhatsApp ${whatsappOk ? 'also succeeded' : 'unavailable'}).`);
                } else if (emailResult.transport !== 'noop') {
                    logger.warn(`Renewal email send failed for ${email}: ${emailResult.error}`);
                }
            }
        } catch (err: any) {
            logger.error(`notifyRenewalOutcome threw: ${err?.message ?? err}`);
        }
    }

    // Fire a Razorpay refund + write an audit row when an AUTHZ failure occurs
    // after the payment has been captured. All errors are swallowed: we still
    // owe the caller a 403, regardless of what Razorpay says.
    private async handleAuthzFailureCleanup(input: {
        razorpay_payment_id: string;
        razorpay_order_id: string;
        amount: number | null;
        attempted_enrollment_id?: any;
        attempted_student_id?: any;
        course_id?: any;
        authenticated_user_id: string;
        reason: string;
    }): Promise<void> {
        try {
            // Best-effort refund. If this fails, admin will see the audit row + log.
            await this.razorpay.payments.refund(input.razorpay_payment_id, {
                amount: input.amount && input.amount > 0 ? Math.round(input.amount * 100) : undefined,
                speed: 'normal',
                notes: { reason: 'authz_failure_auto_refund', detail: input.reason }
            } as any);
            logger.info(`Auto-refund issued for AUTHZ-failure payment ${input.razorpay_payment_id}`);
            // Mark internal payment as refunded if the model supports it
            try {
                const p = await Payment.findOne({ razorpay_order_id: input.razorpay_order_id });
                if (p && typeof (p as any).markRefunded === 'function') {
                    await (p as any).markRefunded();
                }
            } catch (err: any) {
                logger.warn(`Could not flag internal payment as refunded: ${err?.message ?? err}`);
            }
        } catch (err: any) {
            logger.error(`Auto-refund FAILED for payment ${input.razorpay_payment_id}: ${err?.message ?? err}. Manual refund required.`);
        }

        // Audit row — best-effort, must not throw.
        try {
            await RenewalAudit.create({
                enrollment_id: input.attempted_enrollment_id || new mongoose.Types.ObjectId(),
                student_id: input.attempted_student_id || new mongoose.Types.ObjectId(),
                authenticated_user_id: input.authenticated_user_id,
                course_id: input.course_id,
                payment_id: input.razorpay_payment_id,
                razorpay_order_id: input.razorpay_order_id,
                old_expire_date: null,
                new_expire_date: null,
                renewal_base_date: new Date(),
                amount: input.amount,
                computed_from: 'none',
                outcome: 'authz_failure',
                notes: input.reason
            });
        } catch (err: any) {
            logger.error(`AUTHZ-failure audit insert failed: ${err?.message ?? err}`);
        }
    }

    // Best-effort audit insert. Never throws to caller.
    private async recordRenewalAudit(input: {
        enrollment_id: any;
        student_id: any;
        authenticated_user_id: string;
        course_id?: any;
        payment_id: string;
        razorpay_order_id: string;
        old_expire_date: Date | null;
        new_expire_date: Date | null;
        renewal_base_date: Date;
        amount: number | null;
        pricing_plan_id?: any;
        computed_from: 'pricing_plan' | 'course_pricing' | 'none';
        outcome: 'extended' | 'expire_date_not_computed' | 'authz_failure';
        notes?: string | null;
    }): Promise<void> {
        try {
            await RenewalAudit.create(input);
        } catch (err: any) {
            logger.error(`RenewalAudit insert failed: ${err?.message ?? err}`);
        }
    }

    createPayment = async(enrollment_id:string, student_id:string, amount:number, currency:string, payment_method:string, status:string, razorpay_order_id:string, user_id:string)=>{

        const payment = await Payment.create({
            temporary_enrollment_id: enrollment_id, // Store as temporary ID
            student_id: student_id || null,
            amount: Number(amount),
            currency: 'INR',
            payment_method: 'razorpay',
            status: 'pending',
            razorpay_order_id: razorpay_order_id
          });

          if(!payment){
            logger.error("Failed to create payment");
            return new serviceResponse(false,500,"Failed to create payment",null);
          }

         const txn = await PaymentTransaction.create({
            user_id: String(user_id),
            amount: Number(amount),
            currency: 'INR',
            status: 'pending',
            payment_method: 'razorpay',
            razorpay_order_id: razorpay_order_id,
         });

         if(!txn){
            logger.error("Failed to create transaction");
            return new serviceResponse(false,500,"Failed to create transaction",null);
         }

         return new serviceResponse(true,200,"Payment and transaction created successfully",{payment,txn});
    }

    checkValidAndUpdate = async(razorpay_order_id:string, razorpay_payment_id:string, isValid:boolean, user_id:string)=>{
        const payment = await Payment.findOne({ razorpay_order_id: razorpay_order_id });
        if(!payment){
            logger.error("Payment not found");
            return new serviceResponse(false,404,"Payment not found",null);
        }

        // Idempotency: if this payment has already been verified (e.g. client retried, or
        // the Razorpay webhook ran first), return the same success response shape
        // instead of re-running the enrollment update twice.
        if ((payment as any).status === 'completed' || (typeof (payment as any).isSuccessful === 'function' && (payment as any).isSuccessful())) {
            logger.info(`verifyPayment called again for already-completed payment ${payment._id}; returning idempotent response.`);
            return new serviceResponse(true, 200, "Payment verified successfully (idempotent replay).", {
                verified: true,
                manualReview: false,
                enrollmentId: (payment as any).enrollment_id ? String((payment as any).enrollment_id) : null,
                paymentId: payment._id.toString()
            });
        }

        // Prefer the reliable lookup by Razorpay order id. Fall back to the
        // legacy (user_id, amount) match for transactions created before the
        // razorpay_order_id field existed.
        let txn = await PaymentTransaction.findOne({
            razorpay_order_id: razorpay_order_id,
            status: 'pending',
            payment_method: 'razorpay'
          }).sort({ createdAt: -1 });

          if(!txn){
            txn = await PaymentTransaction.findOne({
              user_id: String(user_id),
              amount: payment.amount,
              status: 'pending',
              payment_method: 'razorpay'
            }).sort({ createdAt: -1 });
          }

          if(!txn){
            logger.error("Transaction not found");
            return new serviceResponse(false,404,"Transaction not found",null);
          }

          if (!isValid) {
            // mark failed
            await payment.markFailed();
            if (txn) await txn.markFailed();
            return new serviceResponse(false, 400, "Payment verification failed", null);
          }
          
          // Payment is valid - create enrollment record if enrollment data exists
          let enrollmentId: any = null;
          let enrollmentFailed = false; // set if enrollment creation/update threw after capture
          try {
            // Get the order details from Razorpay to extract enrollment info from notes
            const order = await this.razorpay.orders.fetch(razorpay_order_id);
            const notes = order.notes || {};
            
            logger.info(`Razorpay order notes for payment ${payment._id}: ${JSON.stringify(notes, null, 2)}`);
            
            // Check if we have enrollment details in notes
            // First check if this is a renewal (enrollment_id in notes)
            let existingEnrollment = null;
            if (notes.enrollment_id && typeof notes.enrollment_id === 'string' && notes.enrollment_id.match(/^[0-9a-fA-F]{24}$/)) {
              // This is a renewal - find the enrollment by ID
              existingEnrollment = await Enrollment.findById(notes.enrollment_id);
              if (existingEnrollment) {
                // Authorization: the authenticated user must own this enrollment.
                // Prevents URL-tampering renewals (paying to extend someone else's enrollment).
                if (existingEnrollment.student_id?.toString() !== String(user_id)) {
                    logger.error(`AUTHZ FAILURE: user ${user_id} attempted to renew enrollment ${existingEnrollment._id} owned by student ${existingEnrollment.student_id}.`);
                    await payment.markCompleted(razorpay_payment_id, razorpay_order_id);
                    await txn.markCompleted(razorpay_payment_id);
                    await this.handleAuthzFailureCleanup({
                        razorpay_payment_id,
                        razorpay_order_id,
                        amount: typeof payment.amount === 'number' ? payment.amount : null,
                        attempted_enrollment_id: existingEnrollment._id,
                        attempted_student_id: existingEnrollment.student_id,
                        course_id: existingEnrollment.course_id,
                        authenticated_user_id: String(user_id),
                        reason: `User ${user_id} tried to renew enrollment owned by ${existingEnrollment.student_id} (enrollment_id path).`
                    });
                    return new serviceResponse(false, 403, "You are not authorized to renew this enrollment. Payment is being refunded automatically; contact support if you don't see it within 5-7 days.", null);
                }

                logger.info(`Found enrollment ${existingEnrollment._id} for renewal payment ${payment._id}`);

                // Update existing enrollment for renewal
                existingEnrollment.status = 'active';
                existingEnrollment.payment_status = 'paid';
                existingEnrollment.payment_id = razorpay_payment_id;
                existingEnrollment.payment_intent_id = razorpay_order_id;
                // Purchasing converts a free trial into a normal paid enrollment.
                const wasTrial = existingEnrollment.is_trial === true;
                existingEnrollment.is_trial = false;

                // For renewals, extend FROM the later of (today, current expire_date)
                // so early renewals don't lose remaining days.
                // Trial -> purchase: start the paid period from the purchase date (today),
                // not stacked on the remaining trial days. Genuine renewals still extend
                // from the later of (today, current expiry) so paid days aren't lost.
                const renewalBase = wasTrial ? new Date() : this.getRenewalBaseDate(existingEnrollment);
                const oldExpireDate: Date | null = existingEnrollment.expire_date
                    ? new Date(existingEnrollment.expire_date)
                    : null;
                let expireDate: Date | undefined;
                let computedFrom: 'pricing_plan' | 'course_pricing' | 'none' = 'none';

                // 1st choice: the option the user actually selected on the renewal page.
                // Comes through Razorpay order notes (pricing_duration + pricing_duration_type).
                const selectedPricing = this.buildPricingFromNotes(notes);
                if (selectedPricing) {
                    expireDate = calculateExpireDateFromPricing(selectedPricing, renewalBase);
                    if (expireDate) {
                        existingEnrollment.expire_date = expireDate;
                        computedFrom = 'course_pricing';
                        logger.info(`Calculated expire_date from user-selected pricing (${selectedPricing.duration} ${selectedPricing.durationType}, base ${renewalBase.toISOString()}): ${expireDate.toISOString()}`);
                    }
                }

                // Only update pricing_plan_id if it exists and is a valid ObjectId
                if (!expireDate && notes.pricing_plan_id && typeof notes.pricing_plan_id === 'string' && notes.pricing_plan_id.match(/^[0-9a-fA-F]{24}$/)) {
                  existingEnrollment.pricing_plan_id = notes.pricing_plan_id as any;

                  try {
                    const pricingPlan = await PricingPlan.findById(notes.pricing_plan_id);
                    if (pricingPlan) {
                      logger.info(`Pricing plan found for renewal enrollment: ${JSON.stringify({
                        id: pricingPlan._id,
                        expiry_duration: pricingPlan.expiry_duration,
                        expiry_unit: pricingPlan.expiry_unit
                      })}`);

                      if (pricingPlan.expiry_duration && pricingPlan.expiry_unit) {
                        expireDate = calculateExpireDate(pricingPlan, renewalBase);
                        if (expireDate) {
                          existingEnrollment.expire_date = expireDate;
                          computedFrom = 'pricing_plan';
                          logger.info(`Calculated expire_date from pricing plan for renewal (base ${renewalBase.toISOString()}): ${expireDate.toISOString()}`);
                        }
                      }
                    } else {
                      logger.warn(`Pricing plan not found for ID: ${notes.pricing_plan_id}`);
                    }
                  } catch (error) {
                    logger.error(`Error calculating expire_date from pricing plan: ${error}`);
                  }
                }

                if (!expireDate) {
                  const courseIdToUse = existingEnrollment.course_id?.toString() || notes.course_id;
                  if (courseIdToUse) {
                    try {
                      const course = await Course.findById(courseIdToUse);
                      if (course && course.price && course.price.length > 0) {
                        logger.info(`Course pricing found for renewal enrollment: ${JSON.stringify(course.price)}`);

                        let pricing = course.price[0];
                        const paidAmount = typeof payment.amount === 'number' ? payment.amount : 0;

                        if (notes.pricing_plan_id && typeof notes.pricing_plan_id === 'string') {
                          const matchById = course.price.find((p: any) => p._id?.toString() === notes.pricing_plan_id);
                          if (matchById) {
                            pricing = matchById;
                            logger.info(`Matched course pricing by subdocument _id for renewal: ${notes.pricing_plan_id}`);
                          }
                        }

                        if (pricing === course.price[0] && paidAmount > 0) {
                          const matchByAmount = course.price.find((p: any) => p.amount === paidAmount);
                          if (matchByAmount) {
                            pricing = matchByAmount;
                            logger.info(`Matched course pricing by amount for renewal: ${paidAmount}`);
                          }
                        }

                        logger.info(`Using course pricing for renewal: duration=${pricing.duration}, durationType=${pricing.durationType}, amount=${pricing.amount}`);
                        expireDate = calculateExpireDateFromPricing(pricing, renewalBase);

                        if (expireDate) {
                          existingEnrollment.expire_date = expireDate;
                          computedFrom = 'course_pricing';
                          logger.info(`Calculated expire_date from course pricing for renewal (base ${renewalBase.toISOString()}): ${expireDate.toISOString()}`);
                        }
                      }
                    } catch (error) {
                      logger.error(`Error calculating expire_date from course pricing: ${error}`);
                    }
                  }
                }

                if (!expireDate) {
                  logger.error(`CRITICAL: renewal payment ${razorpay_payment_id} verified for enrollment ${existingEnrollment._id} but NO expire_date was computed (pricing_plan=${notes.pricing_plan_id}, course=${existingEnrollment.course_id}). expire_date unchanged. MANUAL REVIEW REQUIRED.`);
                }

                await existingEnrollment.save();
                enrollmentId = existingEnrollment._id;
                logger.info(`Successfully updated enrollment record ${enrollmentId} for renewal payment ${payment._id}`);

                // Notify + audit. Both fire-and-forget; never block payment success.
                const outcome: 'extended' | 'expire_date_not_computed' = expireDate ? 'extended' : 'expire_date_not_computed';
                this.notifyRenewalOutcome(existingEnrollment, outcome).catch((err) => {
                    logger.error(`Renewal notification threw: ${err?.message ?? err}`);
                });
                this.recordRenewalAudit({
                    enrollment_id: existingEnrollment._id,
                    student_id: existingEnrollment.student_id,
                    authenticated_user_id: String(user_id),
                    course_id: existingEnrollment.course_id,
                    payment_id: razorpay_payment_id,
                    razorpay_order_id: razorpay_order_id,
                    old_expire_date: oldExpireDate,
                    new_expire_date: expireDate || null,
                    renewal_base_date: renewalBase,
                    amount: typeof payment.amount === 'number' ? payment.amount : null,
                    pricing_plan_id: existingEnrollment.pricing_plan_id || null,
                    computed_from: computedFrom,
                    outcome,
                    notes: outcome === 'expire_date_not_computed' ? 'No expire_date could be derived from pricing plan or course price.' : null
                });
              }
            }
            
            // If not found by enrollment_id, check by student_id and course_id
            // Check if we have the required data (course_id and student_id) as strings or valid ObjectIds
            const hasCourseId = notes.course_id && (typeof notes.course_id === 'string') && notes.course_id.trim() !== '';
            const hasStudentId = notes.student_id && (typeof notes.student_id === 'string') && notes.student_id.trim() !== '';
            
            if (!existingEnrollment && hasCourseId && hasStudentId) {
              const studentIdStr = notes.student_id as string;
              const courseIdStr = notes.course_id as string;
              logger.info(`Processing enrollment record for payment ${payment._id} with course_id: ${courseIdStr}, student_id: ${studentIdStr}`);
              
              // Check if enrollment already exists
              try {
                existingEnrollment = await Enrollment.findOne({
                  student_id: new mongoose.Types.ObjectId(studentIdStr),
                  course_id: new mongoose.Types.ObjectId(courseIdStr)
                });
              } catch (error) {
                logger.error(`Error finding enrollment by student_id and course_id: ${error}`);
                existingEnrollment = null;
              }
              
              if (existingEnrollment) {
                // Authorization (Bug #6) for this branch too.
                if (existingEnrollment.student_id?.toString() !== String(user_id)) {
                    logger.error(`AUTHZ FAILURE: user ${user_id} attempted to renew enrollment ${existingEnrollment._id} owned by student ${existingEnrollment.student_id} (student+course lookup path).`);
                    await payment.markCompleted(razorpay_payment_id, razorpay_order_id);
                    await txn.markCompleted(razorpay_payment_id);
                    await this.handleAuthzFailureCleanup({
                        razorpay_payment_id,
                        razorpay_order_id,
                        amount: typeof payment.amount === 'number' ? payment.amount : null,
                        attempted_enrollment_id: existingEnrollment._id,
                        attempted_student_id: existingEnrollment.student_id,
                        course_id: existingEnrollment.course_id,
                        authenticated_user_id: String(user_id),
                        reason: `User ${user_id} tried to renew enrollment owned by ${existingEnrollment.student_id} (student+course path).`
                    });
                    return new serviceResponse(false, 403, "You are not authorized to renew this enrollment. Payment is being refunded automatically; contact support if you don't see it within 5-7 days.", null);
                }

                logger.info(`Found existing enrollment ${existingEnrollment._id} for renewal/update`);

                // Update existing enrollment
                existingEnrollment.status = 'active';
                existingEnrollment.payment_status = 'paid';
                existingEnrollment.payment_id = razorpay_payment_id;
                existingEnrollment.payment_intent_id = razorpay_order_id;
                // Purchasing converts a free trial into a normal paid enrollment.
                const wasTrial = existingEnrollment.is_trial === true;
                existingEnrollment.is_trial = false;

                // For renewals, extend FROM the later of (today, current expire_date).
                // Trial -> purchase: start the paid period from the purchase date (today),
                // not stacked on the remaining trial days. Genuine renewals still extend
                // from the later of (today, current expiry) so paid days aren't lost.
                const renewalBase = wasTrial ? new Date() : this.getRenewalBaseDate(existingEnrollment);
                const oldExpireDate: Date | null = existingEnrollment.expire_date
                    ? new Date(existingEnrollment.expire_date)
                    : null;
                let expireDate: Date | undefined;
                let computedFrom: 'pricing_plan' | 'course_pricing' | 'none' = 'none';

                // 1st choice: user-selected pricing option from notes (same as above).
                const selectedPricing = this.buildPricingFromNotes(notes);
                if (selectedPricing) {
                    expireDate = calculateExpireDateFromPricing(selectedPricing, renewalBase);
                    if (expireDate) {
                        existingEnrollment.expire_date = expireDate;
                        computedFrom = 'course_pricing';
                        logger.info(`Calculated expire_date from user-selected pricing (${selectedPricing.duration} ${selectedPricing.durationType}, base ${renewalBase.toISOString()}): ${expireDate.toISOString()}`);
                    }
                }

                if (!expireDate && notes.pricing_plan_id && typeof notes.pricing_plan_id === 'string' && notes.pricing_plan_id.match(/^[0-9a-fA-F]{24}$/)) {
                  existingEnrollment.pricing_plan_id = notes.pricing_plan_id as any;

                  try {
                    const pricingPlan = await PricingPlan.findById(notes.pricing_plan_id);
                    if (pricingPlan) {
                      logger.info(`Pricing plan found for existing enrollment: ${JSON.stringify({
                        id: pricingPlan._id,
                        expiry_duration: pricingPlan.expiry_duration,
                        expiry_unit: pricingPlan.expiry_unit
                      })}`);

                      if (pricingPlan.expiry_duration && pricingPlan.expiry_unit) {
                        expireDate = calculateExpireDate(pricingPlan, renewalBase);
                        if (expireDate) {
                          existingEnrollment.expire_date = expireDate;
                          computedFrom = 'pricing_plan';
                          logger.info(`Calculated expire_date from pricing plan for existing enrollment (renewal base ${renewalBase.toISOString()}): ${expireDate.toISOString()}`);
                        }
                      }
                    } else {
                      logger.warn(`Pricing plan not found for ID: ${notes.pricing_plan_id}`);
                    }
                  } catch (error) {
                    logger.error(`Error calculating expire_date from pricing plan: ${error}`);
                  }
                }
                
                if (!expireDate) {
                  const courseIdToUse = existingEnrollment.course_id?.toString() || notes.course_id;
                  if (courseIdToUse) {
                    try {
                      const course = await Course.findById(courseIdToUse);
                      if (course && course.price && course.price.length > 0) {
                        logger.info(`Course pricing found for existing enrollment: ${JSON.stringify(course.price)}`);

                        let pricing = course.price[0];
                        const paidAmount = typeof payment.amount === 'number' ? payment.amount : 0;

                        if (notes.pricing_plan_id && typeof notes.pricing_plan_id === 'string') {
                          const matchById = course.price.find((p: any) => p._id?.toString() === notes.pricing_plan_id);
                          if (matchById) {
                            pricing = matchById;
                            logger.info(`Matched course pricing by subdocument _id for existing enrollment: ${notes.pricing_plan_id}`);
                          }
                        }

                        if (pricing === course.price[0] && paidAmount > 0) {
                          const matchByAmount = course.price.find((p: any) => p.amount === paidAmount);
                          if (matchByAmount) {
                            pricing = matchByAmount;
                            logger.info(`Matched course pricing by amount for existing enrollment: ${paidAmount}`);
                          }
                        }

                        logger.info(`Using course pricing for existing enrollment: duration=${pricing.duration}, durationType=${pricing.durationType}, amount=${pricing.amount}`);
                        expireDate = calculateExpireDateFromPricing(pricing, renewalBase);

                        if (expireDate) {
                          existingEnrollment.expire_date = expireDate;
                          computedFrom = 'course_pricing';
                          logger.info(`Calculated expire_date from course pricing for existing enrollment (renewal base ${renewalBase.toISOString()}): ${expireDate.toISOString()}`);
                        }
                      }
                    } catch (error) {
                      logger.error(`Error calculating expire_date from course pricing: ${error}`);
                    }
                  }
                }

                if (!expireDate) {
                  logger.error(`CRITICAL: renewal payment ${razorpay_payment_id} verified for enrollment ${existingEnrollment._id} but NO expire_date was computed (student+course path). expire_date unchanged. MANUAL REVIEW REQUIRED.`);
                }

                await existingEnrollment.save();
                enrollmentId = existingEnrollment._id;
                logger.info(`Successfully updated existing enrollment record ${enrollmentId} for payment ${payment._id}`);

                const outcome2: 'extended' | 'expire_date_not_computed' = expireDate ? 'extended' : 'expire_date_not_computed';
                this.notifyRenewalOutcome(existingEnrollment, outcome2).catch((err) => {
                    logger.error(`Renewal notification threw: ${err?.message ?? err}`);
                });
                this.recordRenewalAudit({
                    enrollment_id: existingEnrollment._id,
                    student_id: existingEnrollment.student_id,
                    authenticated_user_id: String(user_id),
                    course_id: existingEnrollment.course_id,
                    payment_id: razorpay_payment_id,
                    razorpay_order_id: razorpay_order_id,
                    old_expire_date: oldExpireDate,
                    new_expire_date: expireDate || null,
                    renewal_base_date: renewalBase,
                    amount: typeof payment.amount === 'number' ? payment.amount : null,
                    pricing_plan_id: existingEnrollment.pricing_plan_id || null,
                    computed_from: computedFrom,
                    outcome: outcome2,
                    notes: outcome2 === 'expire_date_not_computed' ? 'No expire_date could be derived from pricing plan or course price.' : null
                });
              } else if (notes.course_id && notes.course_id !== '' && notes.student_id && notes.student_id !== '') {
                // Authorization (Bug #6, third branch): authenticated user must match
                // the student_id used to create the new enrollment. Prevents an attacker
                // from paying to create an enrollment for someone else.
                if (String(notes.student_id) !== String(user_id)) {
                    logger.error(`AUTHZ FAILURE: user ${user_id} attempted to create new enrollment for student ${notes.student_id} (new-enrollment path).`);
                    await payment.markCompleted(razorpay_payment_id, razorpay_order_id);
                    await txn.markCompleted(razorpay_payment_id);
                    await this.handleAuthzFailureCleanup({
                        razorpay_payment_id,
                        razorpay_order_id,
                        amount: typeof payment.amount === 'number' ? payment.amount : null,
                        attempted_student_id: notes.student_id,
                        course_id: notes.course_id,
                        authenticated_user_id: String(user_id),
                        reason: `User ${user_id} tried to enroll student ${notes.student_id} (new-enrollment path).`
                    });
                    return new serviceResponse(false, 403, "You are not authorized to create an enrollment for another user. Payment is being refunded automatically; contact support if you don't see it within 5-7 days.", null);
                }

                logger.info(`No existing enrollment found for student ${notes.student_id} in course ${notes.course_id}`);
                // Create new enrollment record
                const enrollmentData: any = {
                  student_id: new mongoose.Types.ObjectId(notes.student_id),
                  course_id: new mongoose.Types.ObjectId(notes.course_id),
                  status: 'active',
                  payment_status: 'paid',
                  payment_id: razorpay_payment_id,
                  payment_intent_id: razorpay_order_id
                };

                // Calculate expire_date from pricing plan or course pricing
                let expireDate: Date | undefined;
                
                // Only add pricing_plan_id if it exists and is a valid ObjectId
                if (notes.pricing_plan_id && typeof notes.pricing_plan_id === 'string' && notes.pricing_plan_id.match(/^[0-9a-fA-F]{24}$/)) {
                  enrollmentData.pricing_plan_id = notes.pricing_plan_id as any;
                  
                  // Calculate expire_date based on pricing plan
                  try {
                    const pricingPlan = await PricingPlan.findById(notes.pricing_plan_id);
                    if (pricingPlan) {
                      logger.info(`Pricing plan found for enrollment: ${JSON.stringify({
                        id: pricingPlan._id,
                        expiry_duration: pricingPlan.expiry_duration,
                        expiry_unit: pricingPlan.expiry_unit
                      })}`);
                      
                      if (pricingPlan.expiry_duration && pricingPlan.expiry_unit) {
                        expireDate = calculateExpireDate(pricingPlan, new Date());
                        if (expireDate) {
                          enrollmentData.expire_date = expireDate;
                          logger.info(`Calculated expire_date from pricing plan for new enrollment: ${expireDate}`);
                        } else {
                          logger.warn(`Failed to calculate expire_date for pricing plan ${notes.pricing_plan_id}`);
                        }
                      }
                    } else {
                      logger.warn(`Pricing plan not found for ID: ${notes.pricing_plan_id}`);
                    }
                  } catch (error) {
                    logger.error(`Error calculating expire_date from pricing plan: ${error}`);
                  }
                }
                
                // If no expire_date from pricing plan, try course pricing
                if (!expireDate && notes.course_id) {
                  try {
                    const course = await Course.findById(notes.course_id);
                    if (course && course.price && course.price.length > 0) {
                      logger.info(`Course pricing found: ${JSON.stringify(course.price)}`);
                      
                      // Match the correct pricing entry:
                      // 1. By subdocument _id if pricing_plan_id was passed
                      // 2. By payment amount
                      // 3. Fallback to first entry
                      let pricing = course.price[0];
                      const paidAmount = typeof payment.amount === 'number' ? payment.amount : 0;

                      if (notes.pricing_plan_id && typeof notes.pricing_plan_id === 'string') {
                        const matchById = course.price.find((p: any) => p._id?.toString() === notes.pricing_plan_id);
                        if (matchById) {
                          pricing = matchById;
                          logger.info(`Matched course pricing by subdocument _id: ${notes.pricing_plan_id}`);
                        }
                      }

                      if (pricing === course.price[0] && paidAmount > 0) {
                        const matchByAmount = course.price.find((p: any) => p.amount === paidAmount);
                        if (matchByAmount) {
                          pricing = matchByAmount;
                          logger.info(`Matched course pricing by amount: ${paidAmount}`);
                        }
                      }

                      logger.info(`Using course pricing: duration=${pricing.duration}, durationType=${pricing.durationType}, amount=${pricing.amount}`);
                      expireDate = calculateExpireDateFromPricing(pricing, new Date());
                      
                      if (expireDate) {
                        enrollmentData.expire_date = expireDate;
                        logger.info(`Calculated expire_date from course pricing for new enrollment: ${expireDate}`);
                      }
                    } else {
                      logger.warn(`No course pricing found for course ID: ${notes.course_id}`);
                    }
                  } catch (error) {
                    logger.error(`Error calculating expire_date from course pricing: ${error}`);
                  }
                }
                
                if (!enrollmentData.expire_date) {
                  logger.warn(`Could not calculate expire_date for enrollment - no pricing information available`);
                }

                logger.info(`Attempting to create enrollment with data: ${JSON.stringify(enrollmentData, null, 2)}`);
                
                const enrollment = await Enrollment.create(enrollmentData);
                
                if (enrollment) {
                  enrollmentId = enrollment._id;
                  logger.info(`Successfully created new enrollment record ${enrollmentId} for payment ${payment._id}`);
                  
                  // Schedule materials for monthly_schedule sections (non-blocking)
                  try {
                    const { scheduleMonthlyMaterials } = await import('@/services/Enrollment/monthlyScheduleAutomation.service');
                    const enrollmentDate = enrollment.createdAt || new Date();
                    const studentId = notes.student_id as string;
                    const courseId = notes.course_id as string;
                    if (studentId && courseId) {
                      scheduleMonthlyMaterials(courseId, studentId, enrollmentDate).catch((error) => {
                        logger.error(`Failed to schedule monthly materials for enrollment ${enrollmentId}: ${error.message}`);
                      });
                    }
                  } catch (error: any) {
                    logger.error(`Error importing monthly schedule service: ${error.message}`);
                  }
                } else {
                  logger.error(`Failed to create enrollment - Enrollment.create returned null/undefined`);
                }
              }
            } else if (!existingEnrollment) {
              // Only log warning if we don't have the required data AND no enrollment was found/updated
              const hasCourseId = notes.course_id && (typeof notes.course_id === 'string') && notes.course_id.trim() !== '';
              const hasStudentId = notes.student_id && (typeof notes.student_id === 'string') && notes.student_id.trim() !== '';
              
              if (!hasCourseId || !hasStudentId) {
                logger.warn(`No enrollment data found in order notes for payment ${payment._id}`);
                logger.warn(`Missing data - course_id: ${notes.course_id} (type: ${typeof notes.course_id}), student_id: ${notes.student_id} (type: ${typeof notes.student_id})`);
                logger.warn(`Available notes keys: ${Object.keys(notes).join(', ')}`);
                logger.warn(`Full notes object: ${JSON.stringify(notes, null, 2)}`);
              } else {
                logger.warn(`Enrollment data present but enrollment not found/created for payment ${payment._id}`);
                logger.warn(`course_id: ${notes.course_id}, student_id: ${notes.student_id}, enrollment_id: ${notes.enrollment_id}`);
              }
            }
          } catch (enrollmentError) {
            enrollmentFailed = true;
            logger.error("Failed to create enrollment record: " + (enrollmentError instanceof Error ? enrollmentError.message : String(enrollmentError)));
            // We still mark the payment completed below (the money WAS captured), but
            // we flag manualReview so the client doesn't show a clean success and ops
            // can grant access manually.
          }

          // mark successful — the payment was captured by Razorpay regardless of
          // whether the enrollment side-effect succeeded.
          await payment.markCompleted(razorpay_payment_id, razorpay_order_id);
          await txn.markCompleted(razorpay_payment_id);

          // If enrollment creation threw, the customer paid but has no access yet.
          // Surface this so it isn't reported as a clean success.
          if (enrollmentFailed) {
            logger.error(`MANUAL REVIEW REQUIRED: payment ${razorpay_payment_id} (order ${razorpay_order_id}) captured but enrollment could not be created. Grant access manually.`);
            return new serviceResponse(true, 200, "Payment received, but your enrollment is still being set up. Please contact support if you don't get access shortly.", {
              verified: true,
              manualReview: true,
              enrollmentId: enrollmentId ? enrollmentId.toString() : null,
              paymentId: payment._id.toString()
            });
          }

          return new serviceResponse(true, 200, "Payment verified successfully", {
            verified: true,
            manualReview: false,
            enrollmentId: enrollmentId ? enrollmentId.toString() : null,
            paymentId: payment._id.toString()
          });
    }

    // Get all payments with pagination and filtering
    getAllPayments = async (page: number = 1, limit: number = 50, startDate?: string, endDate?: string, studentId?: string) => {
        try {
            console.log('getAllPayments repository called with:', { page, limit, startDate, endDate, studentId });
            const skip = (page - 1) * limit;
            let query: any = {};

            // Add student filtering if provided
            if (studentId) {
                query.student_id = studentId;
                console.log('Student filter applied:', { studentId });
            }

            // Add date filtering if provided
            if (startDate && endDate) {
                query.createdAt = {
                    $gte: new Date(startDate),
                    $lte: new Date(endDate)
                };
                console.log('Date filter applied:', { startDate, endDate });
            } else if (!studentId) {
                console.log('No date filter applied - showing all payments');
            }
            
            console.log('Query:', query);

            const payments = await Payment.find(query)
                .populate('student_id', 'first_name last_name email contact_number')
                .populate('enrollment_id')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit);

            const totalCount = await Payment.countDocuments(query);
            
            console.log('Found payments:', payments.length);
            console.log('Total count:', totalCount);
            console.log('Sample payment:', payments[0]);

            return new serviceResponse(true, 200, "Payments fetched successfully", {
                payments,
                totalCount,
                currentPage: page,
                totalPages: Math.ceil(totalCount / limit)
            });
        } catch (error) {
            logger.error("Error fetching payments: " + error);
            return new serviceResponse(false, 500, "Failed to fetch payments", null);
        }
    }

    // Get all payments without date filtering (for testing)
    getAllPaymentsNoFilter = async () => {
        try {
            console.log('getAllPaymentsNoFilter called');
            
            const payments = await Payment.find({})
                .populate('student_id', 'first_name last_name email contact_number')
                .populate('enrollment_id')
                .sort({ createdAt: -1 })
                .limit(10);

            const totalCount = await Payment.countDocuments({});
            
            console.log('All payments count:', totalCount);
            console.log('Sample payments:', payments);

            return new serviceResponse(true, 200, "All payments fetched successfully", {
                payments,
                totalCount
            });
        } catch (error) {
            logger.error("Error fetching all payments: " + error);
            return new serviceResponse(false, 500, "Failed to fetch all payments", null);
        }
    }

    // Get payment statistics
    getPaymentStats = async (startDate?: string, endDate?: string) => {
        try {
            let matchQuery: any = {};

            // Add date filtering if provided
            if (startDate && endDate) {
                matchQuery.createdAt = {
                    $gte: new Date(startDate),
                    $lte: new Date(endDate)
                };
                console.log('Stats date filter applied:', { startDate, endDate });
            } else {
                console.log('No date filter applied for stats - showing all payments');
            }

            const stats = await Payment.aggregate([
                { $match: matchQuery },
                {
                    $group: {
                        _id: null,
                        totalAmount: { $sum: "$amount" },
                        totalCount: { $sum: 1 },
                        completedAmount: {
                            $sum: {
                                $cond: [{ $eq: ["$status", "completed"] }, "$amount", 0]
                            }
                        },
                        completedCount: {
                            $sum: {
                                $cond: [{ $eq: ["$status", "completed"] }, 1, 0]
                            }
                        },
                        pendingAmount: {
                            $sum: {
                                $cond: [{ $eq: ["$status", "pending"] }, "$amount", 0]
                            }
                        },
                        pendingCount: {
                            $sum: {
                                $cond: [{ $eq: ["$status", "pending"] }, 1, 0]
                            }
                        },
                        failedAmount: {
                            $sum: {
                                $cond: [{ $eq: ["$status", "failed"] }, "$amount", 0]
                            }
                        },
                        failedCount: {
                            $sum: {
                                $cond: [{ $eq: ["$status", "failed"] }, 1, 0]
                            }
                        }
                    }
                }
            ]);

            const result = stats[0] || {
                totalAmount: 0,
                totalCount: 0,
                completedAmount: 0,
                completedCount: 0,
                pendingAmount: 0,
                pendingCount: 0,
                failedAmount: 0,
                failedCount: 0
            };

            console.log('Payment stats result:', result);
            return new serviceResponse(true, 200, "Payment statistics fetched successfully", result);
        } catch (error) {
            logger.error("Error fetching payment statistics: " + error);
            return new serviceResponse(false, 500, "Failed to fetch payment statistics", null);
        }
    }

    // Get payment chart data grouped by date
    getPaymentChartData = async (startDate: string, endDate: string, groupBy: string = 'day') => {
        try {
            let groupFormat: any;
            let dateFormat: string;

            switch (groupBy) {
                case 'day':
                    groupFormat = {
                        year: { $year: "$createdAt" },
                        month: { $month: "$createdAt" },
                        day: { $dayOfMonth: "$createdAt" }
                    };
                    dateFormat = "%Y-%m-%d";
                    break;
                case 'week':
                    groupFormat = {
                        year: { $year: "$createdAt" },
                        week: { $week: "$createdAt" }
                    };
                    dateFormat = "%Y-W%U";
                    break;
                case 'month':
                    groupFormat = {
                        year: { $year: "$createdAt" },
                        month: { $month: "$createdAt" }
                    };
                    dateFormat = "%Y-%m";
                    break;
                default:
                    groupFormat = {
                        year: { $year: "$createdAt" },
                        month: { $month: "$createdAt" },
                        day: { $dayOfMonth: "$createdAt" }
                    };
                    dateFormat = "%Y-%m-%d";
            }

            console.log('Chart data date range:', { startDate, endDate });
            
            const chartData = await Payment.aggregate([
                {
                    $match: {
                        createdAt: {
                            $gte: new Date(startDate),
                            $lte: new Date(endDate)
                        },
                        status: "completed"
                    }
                },
                {
                    $group: {
                        _id: groupFormat,
                        totalAmount: { $sum: "$amount" },
                        count: { $sum: 1 }
                    }
                },
                {
                    $sort: { "_id": 1 }
                }
            ]);

            console.log('Raw chart data from aggregation:', chartData);
            
            // Format the data for the frontend
            const formattedData = chartData.map(item => {
                const date = new Date(item._id.year, (item._id.month || 1) - 1, item._id.day || 1);
                return {
                    date: date.toISOString().split('T')[0], // Format as YYYY-MM-DD
                    value: item.totalAmount,
                    count: item.count
                };
            });

            console.log('Formatted chart data:', formattedData);
            return new serviceResponse(true, 200, "Payment chart data fetched successfully", formattedData);
        } catch (error) {
            logger.error("Error fetching payment chart data: " + error);
            return new serviceResponse(false, 500, "Failed to fetch payment chart data", null);
        }
    }
}

export default PaymentsRepository;