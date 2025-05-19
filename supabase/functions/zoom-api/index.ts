import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.23.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const ZOOM_API_BASE_URL = 'https://api.zoom.us/v2';

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log("Zoom API function invoked");
    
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
    console.log("Action:", action, "Data:", JSON.stringify(data));

    // Get Zoom integration settings
    const { data: zoomConfig, error: configError } = await supabase
      .from('zoom_integration')
      .select('*')
      .eq('active', true)
      .maybeSingle();

    if (configError || !zoomConfig) {
      console.error("Zoom integration error:", configError || "No active configuration found");
      return new Response(
        JSON.stringify({ error: 'Zoom integration not configured or not active' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }

    console.log("Found active Zoom configuration");
    
    // Check if token is expired and refresh if needed
    let accessToken = zoomConfig.access_token;
    let needsNewToken = !zoomConfig.access_token || 
                        !zoomConfig.token_expires_at || 
                        new Date(zoomConfig.token_expires_at) <= new Date();
    
    console.log("Token needs refresh:", needsNewToken);
    
    if (needsNewToken) {
      // Get new token using client credentials
      console.log("Getting new access token using client credentials");
      
      try {
        const tokenResponse = await fetch('https://zoom.us/oauth/token', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Authorization': `Basic ${btoa(`${zoomConfig.client_id}:${zoomConfig.client_secret}`)}`,
          },
          body: new URLSearchParams({
            'grant_type': 'client_credentials',
            'account_id': zoomConfig.account_id || '',
          }),
        });

        if (!tokenResponse.ok) {
          let errorData;
          try {
            errorData = await tokenResponse.json();
          } catch (e) {
            errorData = await tokenResponse.text();
          }
          console.error("Token refresh failed:", errorData);
          return new Response(
            JSON.stringify({ error: 'Failed to get Zoom access token', details: errorData }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: tokenResponse.status }
          );
        }

        const tokenData = await tokenResponse.json();
        accessToken = tokenData.access_token;
        
        console.log("Successfully obtained new access token");
        
        // Update token in database
        const { error: updateError } = await supabase
          .from('zoom_integration')
          .update({
            access_token: tokenData.access_token,
            token_expires_at: new Date(Date.now() + tokenData.expires_in * 1000).toISOString(),
            updated_at: new Date().toISOString()
          })
          .eq('id', zoomConfig.id);
          
        if (updateError) {
          console.error("Error updating token in database:", updateError);
        }
      } catch (tokenError) {
        console.error("Token refresh error:", tokenError);
        return new Response(
          JSON.stringify({ error: 'Failed to refresh token', details: tokenError.message }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
        );
      }
    }

    // Process different actions
    switch (action) {
      case 'create_recurring_meeting': {
        const { batchId, title, startDate, schedule, duration } = data;
        
        if (!batchId || !title || !startDate || !schedule || !schedule.days || !schedule.endDate) {
          console.error("Missing required parameters:", { batchId, title, startDate, schedule });
          return new Response(
            JSON.stringify({ error: 'Missing required parameters for meeting creation' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        console.log("Creating recurring meeting with params:", { batchId, title, startDate, schedule, duration });
        
        try {
          // Ensure dates are properly formatted
          const formattedStartDate = new Date(startDate).toISOString();
          const formattedEndDate = new Date(schedule.endDate).toISOString();
          
          console.log("Formatted dates - Start:", formattedStartDate, "End:", formattedEndDate);
          console.log("Days before conversion:", schedule.days);
          
          // Convert day numbers from Monday=1 format to Zoom's Sunday=1 format
          const convertedDays = schedule.days.map(day => day === 7 ? 1 : day + 1);
          console.log("Days after conversion:", convertedDays);
          
          // Create a recurring meeting with properly formatted dates
          const meetingPayload = {
            topic: title,
            type: 8, // 8 is for recurring meeting with fixed time
            start_time: formattedStartDate,
            duration: duration || 60, // Default to 60 minutes
            timezone: "Asia/Kolkata", // Use Indian time zone explicitly
            recurrence: {
              type: 2, // Weekly
              repeat_interval: 1, // Every week
              weekly_days: convertedDays.join(','), // e.g., "2,4,6" for Mon,Wed,Fri in Zoom format
              end_date_time: formattedEndDate
            },
            settings: {
              host_video: true,
              participant_video: true,
              join_before_host: true,
              mute_upon_entry: false,
              watermark: false,
              audio: 'both',
              auto_recording: 'none',
              waiting_room: false
            }
          };
          
          // Log the complete payload for debugging
          console.log("Zoom API request payload:", JSON.stringify(meetingPayload));
          
          // Make the API call
          const meetingResponse = await fetch(`${ZOOM_API_BASE_URL}/users/me/meetings`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(meetingPayload),
          });
          
          // Enhanced error handling
          if (!meetingResponse.ok) {
            let errorData;
            try {
              errorData = await meetingResponse.json();
            } catch (e) {
              errorData = await meetingResponse.text();
            }
            console.error("Zoom API error creating meeting:", errorData);
            return new Response(
              JSON.stringify({ error: 'Failed to create Zoom meeting', details: errorData }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: meetingResponse.status }
            );
          }

          const meetingData = await meetingResponse.json();
          console.log("Meeting created successfully:", meetingData);
          
          // Update batch with recurring meeting info
          const { error: batchUpdateError } = await supabase
            .from('batches')
            .update({
              zoom_recurring_meeting_id: meetingData.id,
              zoom_recurring_meeting_settings: meetingData,
              zoom_join_url: meetingData.join_url,
              zoom_start_url: meetingData.start_url,
              zoom_meeting_password: meetingData.password,
              updated_at: new Date().toISOString()
            })
            .eq('id', batchId);
            
          if (batchUpdateError) {
            console.error("Error updating batch with meeting info:", batchUpdateError);
          }
            
          // Store individual meetings from the series
          if (meetingData.occurrences && meetingData.occurrences.length > 0) {
            console.log(`Storing ${meetingData.occurrences.length} meeting occurrences`);
            
            const meetings = meetingData.occurrences.map(occurrence => ({
              batch_id: batchId,
              meeting_id: occurrence.occurrence_id,
              recurring_meeting_id: meetingData.id,
              topic: title,
              start_time: occurrence.start_time,
              duration: meetingData.duration,
              join_url: meetingData.join_url,
              start_url: meetingData.start_url,
              password: meetingData.password,
              status: 'scheduled'
            }));
            
            const { error: meetingsInsertError } = await supabase
              .from('zoom_meetings')
              .insert(meetings);
              
            if (meetingsInsertError) {
              console.error("Error storing meeting occurrences:", meetingsInsertError);
            } else {
              console.log(`Successfully stored ${meetings.length} meeting occurrences`);
            }
          } else {
            console.warn("No meeting occurrences found in the response");
          }
            
          return new Response(
            JSON.stringify({ 
              success: true,
              meeting: meetingData
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        } catch (meetingError) {
          console.error("Error in create_recurring_meeting:", meetingError);
          return new Response(
            JSON.stringify({ error: 'Error creating meeting', details: meetingError.message }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
          );
        }
      }
      
      case 'get_meetings': {
        const { batchId } = data;
        
        if (!batchId) {
          return new Response(
            JSON.stringify({ error: 'Batch ID is required' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        try {
          const { data: meetings, error } = await supabase
            .from('zoom_meetings')
            .select('*')
            .eq('batch_id', batchId)
            .order('start_time', { ascending: true });
            
          if (error) {
            console.error("Database error fetching meetings:", error);
            return new Response(
              JSON.stringify({ error: 'Failed to fetch meetings', details: error }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
            );
          }
          
          return new Response(
            JSON.stringify({ meetings }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        } catch (error) {
          console.error("Error in get_meetings:", error);
          return new Response(
            JSON.stringify({ error: 'Error fetching meetings', details: error.message }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
          );
        }
      }
      
      default:
        console.error("Invalid action requested:", action);
        return new Response(
          JSON.stringify({ error: 'Invalid action' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
        );
    }
  } catch (error) {
    console.error('Error in zoom-api function:', error);
    
    return new Response(
      JSON.stringify({ error: 'Internal server error', details: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
}
);