import serviceResponse from "@/utils/serviceResponse";
import Payment from "@/models/Payments/payments.model";
import PaymentTransaction from "@/models/Payments/payment_transactions.model";
import Enrollment from "@/models/EnrollmentAndStudentManagement/enrollments.model";
import PricingPlan from "@/models/Payments/pricing_plans.model";
import Course from "@/models/Courses/course.model";
import { calculateExpireDate, calculateExpireDateFromPricing } from "@/repository/Enrollment/enrollment.repository";
import logger from "@/utils/logger";
import { razorpayConfig } from "@/config/configurations";
import razorpay from "razorpay";
import mongoose, { Types } from "mongoose";
// import { format } from "date-fns";

class PaymentsRepository{
    private razorpay = new razorpay(razorpayConfig);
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

        const txn = await PaymentTransaction.findOne({
            user_id: String(user_id),
            amount: payment.amount,
            status: 'pending',
            payment_method: 'razorpay'
          }).sort({ createdAt: -1 });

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
                logger.info(`Found enrollment ${existingEnrollment._id} for renewal payment ${payment._id}`);
                
                // Update existing enrollment for renewal
                existingEnrollment.status = 'active';
                existingEnrollment.payment_status = 'paid';
                existingEnrollment.payment_id = razorpay_payment_id;
                existingEnrollment.payment_intent_id = razorpay_order_id;
                
                // Calculate expire_date from pricing plan or course pricing
                let expireDate: Date | undefined;
                
                // Only update pricing_plan_id if it exists and is a valid ObjectId
                if (notes.pricing_plan_id && typeof notes.pricing_plan_id === 'string' && notes.pricing_plan_id.match(/^[0-9a-fA-F]{24}$/)) {
                  existingEnrollment.pricing_plan_id = notes.pricing_plan_id as any;
                  
                  // Calculate and update expire_date based on pricing plan
                  try {
                    const pricingPlan = await PricingPlan.findById(notes.pricing_plan_id);
                    if (pricingPlan) {
                      logger.info(`Pricing plan found for renewal enrollment: ${JSON.stringify({
                        id: pricingPlan._id,
                        expiry_duration: pricingPlan.expiry_duration,
                        expiry_unit: pricingPlan.expiry_unit
                      })}`);
                      
                      if (pricingPlan.expiry_duration && pricingPlan.expiry_unit) {
                        // For renewals, calculate from today's date
                        expireDate = calculateExpireDate(pricingPlan, new Date());
                        if (expireDate) {
                          existingEnrollment.expire_date = expireDate;
                          logger.info(`Calculated expire_date from pricing plan for renewal: ${expireDate}`);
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
                if (!expireDate) {
                  const courseIdToUse = existingEnrollment.course_id?.toString() || notes.course_id;
                  if (courseIdToUse) {
                    try {
                      const course = await Course.findById(courseIdToUse);
                      if (course && course.price && course.price.length > 0) {
                        logger.info(`Course pricing found for renewal enrollment: ${JSON.stringify(course.price)}`);
                        
                        // Use the first pricing option
                        const pricing = course.price[0];
                        expireDate = calculateExpireDateFromPricing(pricing, new Date());
                        
                        if (expireDate) {
                          existingEnrollment.expire_date = expireDate;
                          logger.info(`Calculated expire_date from course pricing for renewal: ${expireDate}`);
                        }
                      }
                    } catch (error) {
                      logger.error(`Error calculating expire_date from course pricing: ${error}`);
                    }
                  }
                }
                
                await existingEnrollment.save();
                enrollmentId = existingEnrollment._id;
                logger.info(`Successfully updated enrollment record ${enrollmentId} for renewal payment ${payment._id}`);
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
                logger.info(`Found existing enrollment ${existingEnrollment._id} for renewal/update`);
                
                // Update existing enrollment
                existingEnrollment.status = 'active';
                existingEnrollment.payment_status = 'paid';
                existingEnrollment.payment_id = razorpay_payment_id;
                existingEnrollment.payment_intent_id = razorpay_order_id;
                
                // Calculate expire_date from pricing plan or course pricing
                let expireDate: Date | undefined;
                
                // Only update pricing_plan_id if it exists and is a valid ObjectId
                if (notes.pricing_plan_id && typeof notes.pricing_plan_id === 'string' && notes.pricing_plan_id.match(/^[0-9a-fA-F]{24}$/)) {
                  existingEnrollment.pricing_plan_id = notes.pricing_plan_id as any;
                  
                  // Calculate and update expire_date based on pricing plan
                  try {
                    const pricingPlan = await PricingPlan.findById(notes.pricing_plan_id);
                    if (pricingPlan) {
                      logger.info(`Pricing plan found for existing enrollment: ${JSON.stringify({
                        id: pricingPlan._id,
                        expiry_duration: pricingPlan.expiry_duration,
                        expiry_unit: pricingPlan.expiry_unit
                      })}`);
                      
                      if (pricingPlan.expiry_duration && pricingPlan.expiry_unit) {
                        // For renewals, calculate from today's date
                        expireDate = calculateExpireDate(pricingPlan, new Date());
                        if (expireDate) {
                          existingEnrollment.expire_date = expireDate;
                          logger.info(`Calculated expire_date from pricing plan for existing enrollment (renewal): ${expireDate}`);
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
                if (!expireDate) {
                  const courseIdToUse = existingEnrollment.course_id?.toString() || notes.course_id;
                  if (courseIdToUse) {
                    try {
                      const course = await Course.findById(courseIdToUse);
                      if (course && course.price && course.price.length > 0) {
                        logger.info(`Course pricing found for existing enrollment: ${JSON.stringify(course.price)}`);
                        
                        // Use the first pricing option
                        const pricing = course.price[0];
                        expireDate = calculateExpireDateFromPricing(pricing, new Date());
                        
                        if (expireDate) {
                          existingEnrollment.expire_date = expireDate;
                          logger.info(`Calculated expire_date from course pricing for existing enrollment (renewal): ${expireDate}`);
                        }
                      }
                    } catch (error) {
                      logger.error(`Error calculating expire_date from course pricing: ${error}`);
                    }
                  }
                }
                
                await existingEnrollment.save();
                enrollmentId = existingEnrollment._id;
                logger.info(`Successfully updated existing enrollment record ${enrollmentId} for payment ${payment._id}`);
              } else if (notes.course_id && notes.course_id !== '' && notes.student_id && notes.student_id !== '') {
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
                      
                      // Use the first pricing option or find matching one based on payment amount
                      const pricing = course.price[0]; // You may need to match this with actual payment amount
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
            logger.error("Failed to create enrollment record: " + (enrollmentError instanceof Error ? enrollmentError.message : String(enrollmentError)));
            // Continue with payment completion even if enrollment creation fails
            // This ensures payment is still marked as successful
          }
          
          // mark successful
          await payment.markCompleted(razorpay_payment_id, razorpay_order_id);
          await txn.markCompleted(razorpay_payment_id);
          
          return new serviceResponse(true, 200, "Payment verified successfully", { 
            verified: true, 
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