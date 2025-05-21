
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.23.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Helper function for logging
const logStep = (step, details = null) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[PAYMENT-API] ${step}${detailsStr}`);
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Create Supabase client
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization')! },
        },
      }
    );

    let requestData;
    try {
      requestData = await req.json();
      const { action, data } = requestData;
      logStep("Request received", { action, data });
    } catch (parseError) {
      logStep("Error parsing request JSON", { error: parseError.message });
      return new Response(
        JSON.stringify({ error: 'Invalid JSON in request body' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }

    const { action, data } = requestData;

    // Get Razorpay configuration
    const { data: razorpayConfig, error: configError } = await supabase
      .from('razorpay_integration')
      .select('key_id, key_secret, active')
      .eq('active', true)
      .maybeSingle();

    if (configError || !razorpayConfig) {
      logStep("Razorpay integration error", configError || "No active configuration found");
      return new Response(
        JSON.stringify({ error: 'Razorpay integration not configured or not active' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }

    if (!razorpayConfig.key_id || !razorpayConfig.key_secret) {
      logStep("Missing Razorpay API keys");
      return new Response(
        JSON.stringify({ error: 'Razorpay API keys not configured properly' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }

    // Process different actions
    switch (action) {
      case 'create_order': {
        logStep("Creating order", data);
        // Handle both direct payment (userId, batchId) and enrollment payment (enrollmentId)
        let userId, batchId, pricingPlanId, amount, currency, courseName, email, name;
        
        if (data.enrollmentId) {
          // Get enrollment details if enrollmentId is provided
          logStep("Fetching enrollment details", { enrollmentId: data.enrollmentId });
          
          const { data: enrollment, error: enrollmentError } = await supabase
            .from('enrollments')
            .select(`
              student_id,
              batch_id,
              pricing_plan_id,
              batches!inner(
                courses!inner(title)
              ),
              pricing_plans!inner(
                price,
                currency
              ),
              profiles!inner(
                email,
                first_name,
                last_name
              )
            `)
            .eq('id', data.enrollmentId)
            .maybeSingle();
            
          if (enrollmentError || !enrollment) {
            logStep("Error fetching enrollment", enrollmentError || "Enrollment not found");
            return new Response(
              JSON.stringify({ error: 'Could not find enrollment details' }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
            );
          }
          
          userId = enrollment.student_id;
          batchId = enrollment.batch_id;
          pricingPlanId = enrollment.pricing_plan_id;
          amount = enrollment.pricing_plans.price;
          currency = enrollment.pricing_plans.currency || 'INR';
          courseName = enrollment.batches.courses.title;
          email = enrollment.profiles.email;
          name = `${enrollment.profiles.first_name} ${enrollment.profiles.last_name}`;
          
          logStep("Found enrollment details", { 
            userId, 
            batchId, 
            pricingPlanId, 
            amount, 
            currency, 
            courseName 
          });
        } else {
          // Use directly provided data
          userId = data.userId;
          batchId = data.batchId;
          pricingPlanId = data.pricingPlanId;
          amount = data.amount;
          currency = data.currency || 'INR';
          courseName = data.courseName;
          email = data.email;
          name = data.name;
          
          logStep("Using provided data", { 
            userId, 
            batchId, 
            pricingPlanId, 
            amount, 
            currency, 
            courseName 
          });
        }
        
        if (!userId || !pricingPlanId || !amount || !courseName) {
          logStep("Missing required parameters for order creation");
          return new Response(
            JSON.stringify({ error: 'Missing required parameters for order creation' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        // Create Razorpay order via their API
        const orderPayload = {
          amount: Math.round(amount * 100), // Convert to paise
          currency: currency,
          receipt: `receipt_${userId}_${batchId || 'direct'}`,
          notes: {
            userId: userId,
            batchId: batchId || '',
            pricingPlanId: pricingPlanId,
            enrollmentId: data.enrollmentId || '',
            courseName: courseName,
            customerEmail: email,
            customerName: name
          }
        };
        
        logStep("Creating Razorpay order with payload", orderPayload);
        
        try {
          // Razorpay API request to create order
          const razorpayResponse = await fetch('https://api.razorpay.com/v1/orders', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Basic ${btoa(`${razorpayConfig.key_id}:${razorpayConfig.key_secret}`)}`
            },
            body: JSON.stringify(orderPayload)
          });
          
          const responseText = await razorpayResponse.text();
          logStep("Razorpay API response", { 
            status: razorpayResponse.status, 
            body: responseText.substring(0, 200) // Log truncated response for clarity
          });
          
          if (!razorpayResponse.ok) {
            return new Response(
              JSON.stringify({ 
                error: 'Failed to create Razorpay order', 
                details: responseText 
              }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: razorpayResponse.status }
            );
          }
          
          const orderData = JSON.parse(responseText);
          logStep("Razorpay order created successfully", { 
            orderId: orderData.id, 
            amount: orderData.amount,
            currency: orderData.currency
          });
          
          // Return order details to client
          return new Response(
            JSON.stringify({
              order_id: orderData.id,
              key_id: razorpayConfig.key_id,
              amount: orderData.amount,
              currency: orderData.currency
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        } catch (error) {
          logStep("Error creating Razorpay order", { message: error.message });
          return new Response(
            JSON.stringify({ error: 'Error creating order', details: error.message }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
          );
        }
      }
      
      case 'verify_payment': {
        const { userId, batchId, pricingPlanId, enrollmentId, paymentId, orderId, signature, amount } = data;
        logStep("Verifying payment", { enrollmentId, paymentId, orderId });
        
        // Check if we're processing a payment for an existing enrollment or creating a new one
        if (enrollmentId) {
          // This is a payment for an existing enrollment
          logStep("Processing payment for existing enrollment", { enrollmentId });
          
          try {
            // Check if enrollment exists and is in pending state
            const { data: existingEnrollment, error: enrollmentCheckError } = await supabase
              .from('enrollments')
              .select('id, status, payment_status')
              .eq('id', enrollmentId)
              .maybeSingle();
              
            if (enrollmentCheckError) {
              logStep("Error checking enrollment", enrollmentCheckError);
              return new Response(
                JSON.stringify({ error: 'Could not verify enrollment', details: enrollmentCheckError }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
              );
            }
            
            if (!existingEnrollment) {
              logStep("Enrollment not found", { enrollmentId });
              return new Response(
                JSON.stringify({ error: 'Enrollment not found' }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 404 }
              );
            }
            
            // Update the existing enrollment
            logStep("Updating enrollment status", { enrollmentId });
            const { error: enrollmentError } = await supabase
              .from('enrollments')
              .update({
                status: 'active',
                payment_status: 'paid',
                payment_id: paymentId,
                updated_at: new Date().toISOString()
              })
              .eq('id', enrollmentId);
              
            if (enrollmentError) {
              logStep("Error updating enrollment after payment", enrollmentError);
              return new Response(
                JSON.stringify({ error: 'Failed to update enrollment', details: enrollmentError }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
              );
            }
            
            // Get enrollment data for payment record
            const { data: enrollmentData } = await supabase
              .from('enrollments')
              .select('student_id, batch_id, pricing_plan_id')
              .eq('id', enrollmentId)
              .single();
            
            if (enrollmentData) {
              // Create payment record
              logStep("Creating payment record", { enrollmentId, paymentId });
              const { error: paymentError } = await supabase
                .from('payments')
                .insert({
                  amount: amount / 100, // Convert from paise to rupees
                  status: 'successful',
                  payment_method: 'razorpay',
                  razorpay_payment_id: paymentId,
                  razorpay_order_id: orderId,
                  student_id: enrollmentData.student_id,
                  enrollment_id: enrollmentId,
                  signature: signature
                });
                
              if (paymentError) {
                logStep("Error creating payment record", paymentError);
                // Continue even if payment record creation fails, as the enrollment is already updated
              }
            }
            
            return new Response(
              JSON.stringify({ success: true, enrollmentId: enrollmentId }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          } catch (error) {
            logStep("Error processing enrollment payment", { message: error.message });
            return new Response(
              JSON.stringify({ error: 'Error processing payment', details: error.message }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
            );
          }
        } else {
          // Create new enrollment after successful payment
          logStep("Creating new enrollment after payment", { userId, batchId, pricingPlanId });
          
          if (!userId || !pricingPlanId || !paymentId || !orderId || !signature) {
            logStep("Missing required parameters for payment verification");
            return new Response(
              JSON.stringify({ error: 'Missing required parameters for payment verification' }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
            );
          }
          
          try {
            // Create enrollment after successful payment
            logStep("Creating enrollment", { userId, batchId, pricingPlanId });
            const { data: enrollment, error: enrollmentError } = await supabase
              .from('enrollments')
              .insert({
                student_id: userId,
                batch_id: batchId,
                pricing_plan_id: pricingPlanId,
                status: 'active',
                payment_status: 'paid',
                payment_id: paymentId,
                payment_intent_id: orderId,
                updated_at: new Date().toISOString()
              })
              .select('id')
              .single();
              
            if (enrollmentError) {
              logStep("Error creating enrollment after payment", enrollmentError);
              return new Response(
                JSON.stringify({ error: 'Failed to create enrollment', details: enrollmentError }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
              );
            }
            
            // Get course details for payment record
            let courseId = null;
            
            if (batchId) {
              const { data: batchData, error: batchError } = await supabase
                .from('batches')
                .select('course_id')
                .eq('id', batchId)
                .single();
                
              if (!batchError && batchData) {
                courseId = batchData.course_id;
              }
            }
            
            // Create payment record
            logStep("Creating payment record", { enrollmentId: enrollment.id, paymentId });
            const { error: paymentError } = await supabase
              .from('payments')
              .insert({
                amount: amount / 100, // Convert from paise to rupees
                status: 'successful',
                payment_method: 'razorpay',
                razorpay_payment_id: paymentId,
                razorpay_order_id: orderId,
                student_id: userId,
                enrollment_id: enrollment.id,
                signature: signature
              });
              
            if (paymentError) {
              logStep("Error creating payment record", paymentError);
              // Continue even if payment record creation fails, as the enrollment is already created
            }
            
            return new Response(
              JSON.stringify({ success: true, enrollmentId: enrollment.id }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          } catch (error) {
            logStep("Error verifying payment", { message: error.message });
            return new Response(
              JSON.stringify({ error: 'Error verifying payment', details: error.message }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
            );
          }
        }
      }
      
      case 'check_enrollment_status': {
        const { enrollmentId } = data;
        logStep("Checking enrollment status", { enrollmentId });
        
        if (!enrollmentId) {
          return new Response(
            JSON.stringify({ error: 'Missing enrollment ID' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        try {
          const { data: enrollment, error } = await supabase
            .from('enrollments')
            .select('status, payment_status, payment_id')
            .eq('id', enrollmentId)
            .maybeSingle();
            
          if (error) {
            logStep("Error fetching enrollment status", error);
            return new Response(
              JSON.stringify({ error: 'Failed to fetch enrollment status' }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
            );
          }
          
          if (!enrollment) {
            return new Response(
              JSON.stringify({ error: 'Enrollment not found' }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 404 }
            );
          }
          
          return new Response(
            JSON.stringify({ 
              status: enrollment.status,
              payment_status: enrollment.payment_status,
              has_payment: !!enrollment.payment_id
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        } catch (error) {
          logStep("Error checking enrollment status", { message: error.message });
          return new Response(
            JSON.stringify({ error: 'Error checking enrollment status' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
          );
        }
      }
      
      default:
        logStep("Invalid action", { action });
        return new Response(
          JSON.stringify({ error: 'Invalid action' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
        );
    }
  } catch (error) {
    logStep('Error in payment-api function', { message: error.message });
    
    return new Response(
      JSON.stringify({ error: 'Internal server error', details: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
