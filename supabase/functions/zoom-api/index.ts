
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

    // Get Zoom integration settings
    const { data: zoomConfig, error: configError } = await supabase
      .from('zoom_integration')
      .select('*')
      .maybeSingle();

    if (configError || !zoomConfig) {
      return new Response(
        JSON.stringify({ error: 'Zoom integration not configured' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }

    // Check if token is expired and refresh if needed
    let accessToken = zoomConfig.access_token;
    
    if (!zoomConfig.access_token || new Date(zoomConfig.token_expires_at) <= new Date()) {
      // Get new token using client credentials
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
        const errorData = await tokenResponse.json();
        return new Response(
          JSON.stringify({ error: 'Failed to get Zoom access token', details: errorData }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: tokenResponse.status }
        );
      }

      const tokenData = await tokenResponse.json();
      accessToken = tokenData.access_token;
      
      // Update token in database
      await supabase
        .from('zoom_integration')
        .update({
          access_token: tokenData.access_token,
          token_expires_at: new Date(Date.now() + tokenData.expires_in * 1000).toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', zoomConfig.id);
    }

    // Process different actions
    switch (action) {
      case 'create_recurring_meeting': {
        const { batchId, title, startDate, schedule, duration } = data;
        
        // Create a recurring meeting
        const meetingResponse = await fetch(`${ZOOM_API_BASE_URL}/users/me/meetings`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            topic: title,
            type: 8, // 8 is for recurring meeting with fixed time
            start_time: startDate,
            duration: duration || 60, // Default to 60 minutes
            timezone: 'UTC',
            recurrence: {
              type: 2, // Weekly
              repeat_interval: 1, // Every week
              weekly_days: schedule.days.join(','), // e.g., "1,3,5" for Mon,Wed,Fri
              end_date_time: schedule.endDate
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
          }),
        });

        if (!meetingResponse.ok) {
          const errorData = await meetingResponse.json();
          return new Response(
            JSON.stringify({ error: 'Failed to create Zoom meeting', details: errorData }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: meetingResponse.status }
          );
        }

        const meetingData = await meetingResponse.json();
        
        // Update batch with recurring meeting info
        await supabase
          .from('batches')
          .update({
            zoom_recurring_meeting_id: meetingData.id,
            zoom_recurring_meeting_settings: meetingData,
            zoom_join_url: meetingData.join_url,
            zoom_start_url: meetingData.start_url,
            updated_at: new Date().toISOString()
          })
          .eq('id', batchId);
          
        // Store individual meetings from the series
        if (meetingData.occurrences && meetingData.occurrences.length > 0) {
          const meetings = meetingData.occurrences.map(occurrence => ({
            batch_id: batchId,
            meeting_id: occurrence.occurrence_id,
            recurring_meeting_id: meetingData.id,
            topic: title,
            start_time: occurrence.start_time,
            duration: meetingData.duration,
            join_url: meetingData.join_url,
            start_url: meetingData.start_url,
            password: meetingData.password
          }));
          
          await supabase.from('zoom_meetings').insert(meetings);
        }
          
        return new Response(
          JSON.stringify({ 
            success: true,
            meeting: meetingData
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      
      case 'get_meetings': {
        const { batchId } = data;
        
        const { data: meetings, error } = await supabase
          .from('zoom_meetings')
          .select('*')
          .eq('batch_id', batchId)
          .order('start_time', { ascending: true });
          
        if (error) {
          return new Response(
            JSON.stringify({ error: 'Failed to fetch meetings', details: error }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        return new Response(
          JSON.stringify({ meetings }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      
      default:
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
});
