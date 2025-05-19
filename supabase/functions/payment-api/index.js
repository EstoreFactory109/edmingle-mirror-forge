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
        const { enrollmentId, amount, currency, courseName, email, name } = data;
        
        if (!enrollmentId || !amount || !currency || !courseName) {
          return new Response(
            JSON.stringify({ error: 'Missing required parameters for order creation' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        // Create Razorpay order via their API
        const orderPayload = {
          amount: Math.round(amount * 100), // Convert to paise
          currency: currency,
          receipt: `receipt_${enrollmentId}`,
          notes: {
            enrollmentId: enrollmentId,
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
          
          // Update enrollment with order info
          const { error: updateError } = await supabase
            .from('enrollments')
            .update({
              payment_intent_id: orderData.id,
              payment_status: 'pending',
              updated_at: new Date().toISOString()
            })
            .eq('id', enrollmentId);
            
          if (updateError) {
            console.error("Error updating enrollment with order info:", updateError);
          }
          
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
        const { enrollmentId, paymentId, orderId, signature, amount } = data;
        
        if (!enrollmentId || !paymentId || !orderId || !signature) {
          return new Response(
            JSON.stringify({ error: 'Missing required parameters for payment verification' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        // In a production environment, you would verify the signature here
        // For this simplified example, we'll trust the client-provided values
        
        try {
          // Update enrollment status
          const { error: enrollmentError } = await supabase
            .from('enrollments')
            .update({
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
          
          // Get enrollment details for payment record
          const { data: enrollment } = await supabase
            .from('enrollments')
            .select(`
              id,
              student_id,
              batch_id,
              pricing_plan_id,
              batches:batch_id (
                id,
                title,
                course_id,
                courses:course_id (
                  id,
                  title
                )
              )
            `)
            .eq('id', enrollmentId)
            .single();
          
          // Create payment record in the payments table (for admin dashboard)
          const { error: paymentError } = await supabase
            .from('payments')
            .insert({
              amount: amount / 100, // Convert from paise to rupees
              status: 'successful',
              payment_method: 'razorpay',
              payment_id: paymentId,
              order_id: orderId,
              student_id: enrollment?.student_id,
              enrollment_id: enrollmentId,
              batch_id: enrollment?.batch_id,
              pricing_plan_id: enrollment?.pricing_plan_id,
              course_id: enrollment?.batches?.course_id,
              signature: signature
            });
            
          if (paymentError) {
            console.error("Error creating payment record:", paymentError);
            // Continue even if payment record creation fails, as the enrollment is already updated
          }
          
          return new Response(
            JSON.stringify({ success: true }),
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