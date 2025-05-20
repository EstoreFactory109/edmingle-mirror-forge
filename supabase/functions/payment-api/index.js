
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.23.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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

    const { action, data } = await req.json();
    console.log("Payment API action:", action, "Data:", JSON.stringify(data));

    // Get Razorpay configuration
    const { data: razorpayConfig, error: configError } = await supabase
      .from('razorpay_integration')
      .select('key_id, key_secret, active')
      .eq('active', true)
      .maybeSingle();

    if (configError || !razorpayConfig) {
      console.error("Razorpay integration error:", configError || "No active configuration found");
      return new Response(
        JSON.stringify({ error: 'Razorpay integration not configured or not active' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }

    if (!razorpayConfig.key_id || !razorpayConfig.key_secret) {
      return new Response(
        JSON.stringify({ error: 'Razorpay API keys not configured properly' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }

    // Process different actions
    switch (action) {
      case 'create_order': {
        // Handle both direct payment (userId, batchId) and enrollment payment (enrollmentId)
        let userId, batchId, pricingPlanId, amount, currency, courseName, email, name;
        
        if (data.enrollmentId) {
          // Get enrollment details if enrollmentId is provided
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
            console.error("Error fetching enrollment:", enrollmentError || "Enrollment not found");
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
        }
        
        if (!userId || !batchId || !pricingPlanId || !amount || !courseName) {
          return new Response(
            JSON.stringify({ error: 'Missing required parameters for order creation' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        // Create Razorpay order via their API
        const orderPayload = {
          amount: Math.round(amount * 100), // Convert to paise
          currency: currency,
          receipt: `receipt_${userId}_${batchId}`,
          notes: {
            userId: userId,
            batchId: batchId,
            pricingPlanId: pricingPlanId,
            enrollmentId: data.enrollmentId,
            courseName: courseName,
            customerEmail: email,
            customerName: name
          }
        };
        
        console.log("Creating Razorpay order with payload:", orderPayload);
        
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
          
          if (!razorpayResponse.ok) {
            const errorText = await razorpayResponse.text();
            console.error("Razorpay API error:", errorText);
            return new Response(
              JSON.stringify({ 
                error: 'Failed to create Razorpay order', 
                details: errorText 
              }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: razorpayResponse.status }
            );
          }
          
          const orderData = await razorpayResponse.json();
          console.log("Razorpay order created:", orderData);
          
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
          console.error("Error creating Razorpay order:", error);
          return new Response(
            JSON.stringify({ error: 'Error creating order', details: error.message }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
          );
        }
      }
      
      case 'verify_payment': {
        const { userId, batchId, pricingPlanId, enrollmentId, paymentId, orderId, signature, amount } = data;
        
        // Check if we're processing a payment for an existing enrollment or creating a new one
        if (enrollmentId) {
          // This is a payment for an existing enrollment
          console.log("Processing payment for existing enrollment:", enrollmentId);
          
          try {
            // Update the existing enrollment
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
              console.error("Error updating enrollment after payment:", enrollmentError);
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
                  batch_id: enrollmentData.batch_id,
                  pricing_plan_id: enrollmentData.pricing_plan_id,
                  signature: signature
                });
                
              if (paymentError) {
                console.error("Error creating payment record:", paymentError);
              }
            }
            
            return new Response(
              JSON.stringify({ success: true, enrollmentId: enrollmentId }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          } catch (error) {
            console.error("Error processing enrollment payment:", error);
            return new Response(
              JSON.stringify({ error: 'Error processing payment', details: error.message }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
            );
          }
        } else {
          // Create new enrollment after successful payment
          if (!userId || !batchId || !pricingPlanId || !paymentId || !orderId || !signature) {
            return new Response(
              JSON.stringify({ error: 'Missing required parameters for payment verification' }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
            );
          }
          
          try {
            // Create enrollment after successful payment
            const { data: enrollment, error: enrollmentError } = await supabase
              .from('enrollments')
              .insert({
                student_id: userId,
                batch_id: batchId,
                pricing_plan_id: pricingPlanId,
                status: 'active',
                payment_status: 'paid',
                payment_id: paymentId,
                updated_at: new Date().toISOString()
              })
              .select('id')
              .single();
              
            if (enrollmentError) {
              console.error("Error creating enrollment after payment:", enrollmentError);
              return new Response(
                JSON.stringify({ error: 'Failed to create enrollment', details: enrollmentError }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
              );
            }
            
            // Get batch and course details for payment record
            const { data: batchData, error: batchError } = await supabase
              .from('batches')
              .select(`
                id,
                title,
                course_id,
                courses:course_id (
                  id,
                  title
                )
              `)
              .eq('id', batchId)
              .single();
            
            if (batchError) {
              console.error("Error getting batch data:", batchError);
            }
            
            // Create payment record in the payments table (for admin dashboard)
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
                batch_id: batchId,
                pricing_plan_id: pricingPlanId,
                course_id: batchData?.courses?.id,
                signature: signature
              });
              
            if (paymentError) {
              console.error("Error creating payment record:", paymentError);
              // Continue even if payment record creation fails, as the enrollment is already created
            }
            
            return new Response(
              JSON.stringify({ success: true, enrollmentId: enrollment.id }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          } catch (error) {
            console.error("Error verifying payment:", error);
            return new Response(
              JSON.stringify({ error: 'Error verifying payment', details: error.message }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
            );
          }
        }
      }
      
      default:
        return new Response(
          JSON.stringify({ error: 'Invalid action' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
        );
    }
  } catch (error) {
    console.error('Error in payment-api function:', error);
    
    return new Response(
      JSON.stringify({ error: 'Internal server error', details: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
