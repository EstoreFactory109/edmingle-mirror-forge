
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

    // Parse request body
    let requestBody;
    try {
      requestBody = await req.json();
      console.log("Request body received:", JSON.stringify(requestBody, null, 2));
    } catch (parseError) {
      console.error("Error parsing request body:", parseError);
      return new Response(
        JSON.stringify({ error: 'Invalid request format', details: 'Could not parse JSON body' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }

    // Extract action and data
    const { action, ...data } = requestBody;
    
    if (!action) {
      console.error("Missing action parameter");
      return new Response(
        JSON.stringify({ error: 'Missing required parameter: action' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }
    
    console.log("Action:", action, "Data:", JSON.stringify(data, null, 2));

    // Get Zoom integration settings
    const { data: zoomConfig, error: configError } = await supabase
      .from('zoom_integration')
      .select('*')
      .eq('active', true)
      .maybeSingle();

    if (configError) {
      console.error("Error fetching Zoom configuration:", configError);
      return new Response(
        JSON.stringify({ error: 'Failed to fetch Zoom configuration', details: configError.message }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
      );
    }

    if (!zoomConfig) {
      console.error("No active Zoom configuration found");
      return new Response(
        JSON.stringify({ 
          error: 'Zoom integration not configured or not active',
          hint: 'Please configure your Zoom integration in the admin panel and ensure it is set to active.'
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }

    // Check if required credentials are present
    if (!zoomConfig.client_id || !zoomConfig.client_secret || !zoomConfig.account_id) {
      console.error("Incomplete Zoom configuration", {
        hasClientId: Boolean(zoomConfig.client_id),
        hasClientSecret: Boolean(zoomConfig.client_secret),
        hasAccountId: Boolean(zoomConfig.account_id)
      });
      
      return new Response(
        JSON.stringify({ 
          error: 'Incomplete Zoom configuration',
          details: 'Client ID, Client Secret, and Account ID are all required.',
          hint: 'Please update your Zoom integration in the admin panel with all required credentials.'
        }),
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
            'grant_type': 'account_credentials',
            'account_id': zoomConfig.account_id || '',
          }),
        });

        // Log full token response for debugging
        const tokenResponseText = await tokenResponse.text();
        console.log("Token response status:", tokenResponse.status);
        console.log("Token response body:", tokenResponseText);
        
        if (!tokenResponse.ok) {
          // Check if the error is about client credentials
          if (tokenResponseText.includes("This API does not support client credentials")) {
            return new Response(
              JSON.stringify({ 
                error: 'Zoom OAuth configuration error',
                message: 'This API does not support client credentials for authorization.',
                details: tokenResponseText,
                hint: 'Make sure your Zoom app is configured as Server-to-Server OAuth with the correct scopes (meeting:write and user:read at minimum).'
              }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 }
            );
          }
          
          return new Response(
            JSON.stringify({ 
              error: 'Failed to get Zoom access token',
              status: tokenResponse.status,
              details: tokenResponseText
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: tokenResponse.status }
          );
        }

        try {
          const tokenData = JSON.parse(tokenResponseText);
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
        } catch (parseError) {
          console.error("Error parsing token response:", parseError);
          return new Response(
            JSON.stringify({ error: 'Invalid token response format', details: tokenResponseText }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
          );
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
      case 'test_auth': {
        try {
          console.log("Testing Zoom API authentication with token");
          const testResponse = await fetch(`${ZOOM_API_BASE_URL}/users/me`, {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
          });
          
          const responseText = await testResponse.text();
          console.log("Zoom API auth test response status:", testResponse.status);
          console.log("Zoom API auth test response body:", responseText);
          
          if (!testResponse.ok) {
            let parsedResponse;
            try {
              parsedResponse = JSON.parse(responseText);
            } catch (e) {
              parsedResponse = { message: responseText };
            }
            
            return new Response(
              JSON.stringify({ 
                success: false,
                status: testResponse.status,
                error: parsedResponse?.message || 'API authentication failed',
                body: responseText,
                hint: 'Check that your Zoom app has the correct scopes (meeting:write and user:read at minimum)'
              }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          }
          
          // Try parsing the response
          let userData;
          try {
            userData = JSON.parse(responseText);
          } catch (e) {
            userData = { raw: responseText };
          }
          
          return new Response(
            JSON.stringify({ 
              success: true,
              status: testResponse.status,
              user: userData,
              message: 'Authentication successful. Your Zoom integration is working properly.'
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        } catch (error) {
          console.error("Error testing Zoom API auth:", error);
          return new Response(
            JSON.stringify({ success: false, error: 'Error testing Zoom API authentication', details: error.message }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
          );
        }
      }
      
      case 'create_recurring_meeting': {
        // Validate required fields
        if (!data.batchId) {
          console.error("Missing batchId in request");
          return new Response(
            JSON.stringify({ error: 'Missing required parameter: batchId' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        if (!data.title) {
          console.error("Missing title in request");
          return new Response(
            JSON.stringify({ error: 'Missing required parameter: title' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        if (!data.startDate) {
          console.error("Missing startDate in request");
          return new Response(
            JSON.stringify({ error: 'Missing required parameter: startDate' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        if (!data.schedule) {
          console.error("Missing schedule in request");
          return new Response(
            JSON.stringify({ error: 'Missing required parameter: schedule' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        const { batchId, title, startDate, schedule, duration } = data;
        
        // More detailed logging to debug the incoming data
        console.log("Received data for recurring meeting:", JSON.stringify(data, null, 2));
        
        // Handle case where schedule.days might be missing or empty
        if (!schedule.days || schedule.days.length === 0) {
          console.error("Missing days in schedule:", schedule);
          return new Response(
            JSON.stringify({ error: 'Schedule must include at least one day of the week' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        if (!schedule.endDate) {
          console.error("Missing end date in schedule:", schedule);
          return new Response(
            JSON.stringify({ error: 'Schedule must include an end date' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        console.log("Creating recurring meeting with params:", { batchId, title, startDate, schedule, duration });
        
        try {
          // Parse dates and convert to proper format
          const startDateTime = new Date(startDate);
          const endDateTime = new Date(schedule.endDate);
          
          // Check if end date is after start date and by at least 7 days for weekly recurrence
          const daysDiff = Math.ceil((endDateTime.getTime() - startDateTime.getTime()) / (1000 * 60 * 60 * 24));
          if (daysDiff < 7) {
            console.log("Warning: End date is less than 7 days from start date. Zoom may not create occurrences for weekly meetings.");
            // Adjust the end date to be at least 14 days later to ensure we get occurrences
            endDateTime.setDate(startDateTime.getDate() + 14);
            console.log("Adjusted end date to:", endDateTime.toISOString());
          }
          
          // Format in standard ISO format
          const formattedStartDate = startDateTime.toISOString();
          const formattedEndDate = endDateTime.toISOString();
          
          console.log("Original days:", schedule.days);
          
          // Convert days from Monday=1 format to Zoom's Sunday=1 format
          const convertedDays = [];
          for (const day of schedule.days) {
            // First make sure it's a number
            const dayNum = typeof day === 'string' ? parseInt(day, 10) : day;
            
            // Handle day 7 (Sunday in your system) to day 1 (Sunday in Zoom's system)
            if (dayNum === 7) {
              convertedDays.push(1);
            } else {
              // Other days are just offset by 1 (Monday=1 in your system becomes Monday=2 in Zoom)
              convertedDays.push(dayNum + 1);
            }
          }
          
          console.log("Converted days for Zoom:", convertedDays);
          
          // Create meeting payload with proper defaults
          const meetingPayload = {
            topic: title,
            type: 8, // 8 for recurring meeting with fixed time
            start_time: formattedStartDate,
            timezone: "Asia/Kolkata", // Indian Standard Time
            duration: duration || 60, // Default to 60 minutes if not provided
            recurrence: {
              type: 2, // Weekly recurrence
              repeat_interval: 1, // Every week
              weekly_days: convertedDays.join(','), // Days of week
              end_date_time: formattedEndDate
            },
            settings: {
              host_video: true,
              participant_video: true,
              join_before_host: true,
              mute_upon_entry: true,
              waiting_room: false
            }
          };
          
          console.log("Meeting payload:", JSON.stringify(meetingPayload, null, 2));
          
          // Make the request to Zoom API
          const meetingResponse = await fetch(`${ZOOM_API_BASE_URL}/users/me/meetings`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(meetingPayload),
          });
          
          // Capture full response for detailed error information
          const responseText = await meetingResponse.text();
          console.log("Zoom API response status:", meetingResponse.status);
          console.log("Zoom API response body:", responseText);
          
          if (!meetingResponse.ok) {
            return new Response(
              JSON.stringify({ 
                error: 'Failed to create Zoom meeting', 
                status: meetingResponse.status,
                details: responseText
              }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: meetingResponse.status }
            );
          }

          let meetingData;
          try {
            meetingData = JSON.parse(responseText);
            console.log("Meeting created successfully:", meetingData);
          } catch (e) {
            console.error("Error parsing meeting response:", e);
            return new Response(
              JSON.stringify({ error: 'Invalid meeting response format', details: responseText }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
            );
          }
          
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
          let meetingsStored = 0;
          
          if (meetingData.occurrences && meetingData.occurrences.length > 0) {
            console.log(`Storing ${meetingData.occurrences.length} meeting occurrences`);
            
            // Process each occurrence individually to handle potential failures
            for (const occurrence of meetingData.occurrences) {
              try {
                const meetingToInsert = {
                  batch_id: batchId,
                  meeting_id: occurrence.occurrence_id,
                  recurring_meeting_id: meetingData.id,
                  topic: title,
                  start_time: occurrence.start_time,
                  duration: occurrence.duration || meetingData.duration || 60, // Use default if missing
                  join_url: meetingData.join_url,
                  start_url: meetingData.start_url,
                  password: meetingData.password,
                  status: 'scheduled'
                };
                
                console.log("Inserting meeting occurrence:", JSON.stringify(meetingToInsert, null, 2));
                
                const { error: meetingInsertError } = await supabase
                  .from('zoom_meetings')
                  .insert(meetingToInsert);
                  
                if (meetingInsertError) {
                  console.error("Error storing meeting occurrence:", meetingInsertError, "for occurrence:", occurrence);
                } else {
                  meetingsStored++;
                  console.log(`Successfully stored meeting occurrence ${occurrence.occurrence_id}`);
                }
              } catch (occurrenceError) {
                console.error("Error processing occurrence:", occurrenceError, "for occurrence:", occurrence);
              }
            }
          } else {
            console.warn("No meeting occurrences found in the response, creating default meeting entry");
            // Create at least one meeting entry even without occurrences
            try {
              const defaultMeeting = {
                batch_id: batchId,
                meeting_id: meetingData.id,
                recurring_meeting_id: meetingData.id,
                topic: title,
                start_time: formattedStartDate,
                duration: duration || 60,
                join_url: meetingData.join_url,
                start_url: meetingData.start_url,
                password: meetingData.password,
                status: 'scheduled'
              };
              
              console.log("Inserting default meeting:", JSON.stringify(defaultMeeting, null, 2));
              
              const { error: meetingInsertError } = await supabase
                .from('zoom_meetings')
                .insert(defaultMeeting);
                
              if (meetingInsertError) {
                console.error("Error creating default meeting entry:", meetingInsertError);
              } else {
                meetingsStored++;
                console.log("Successfully stored default meeting entry");
              }
            } catch (defaultError) {
              console.error("Error creating default meeting entry:", defaultError);
            }
          }
          
          console.log(`Total meetings stored: ${meetingsStored}`);
          
          return new Response(
            JSON.stringify({ 
              success: true,
              meeting: meetingData,
              meetingsStored: meetingsStored,
              message: `Meeting created successfully. ${meetingsStored} occurrences stored.`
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
          
          console.log(`Found ${meetings?.length || 0} meetings for batch ${batchId}`);
          
          return new Response(
            JSON.stringify({ meetings: meetings || [] }),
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
      
      case 'create': {
        const { meetingData } = data;
        
        if (!meetingData || !meetingData.topic || !meetingData.start_time) {
          console.error("Missing required meeting data:", meetingData);
          return new Response(
            JSON.stringify({ error: 'Missing required parameters for meeting creation' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        // Extract batch ID from the request data
        const batchId = data.batchId || meetingData.batchId;
        if (!batchId) {
          console.error("Missing batch ID");
          return new Response(
            JSON.stringify({ error: 'Batch ID is required' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        console.log("Creating meeting with data:", JSON.stringify(meetingData));
        
        try {
          // Setup timeout handling
          let timeoutId: number | undefined;
          const timeoutPromise = new Promise((_, reject) => {
            timeoutId = setTimeout(() => {
              reject(new Error('Request to Zoom API timed out after 15 seconds'));
            }, 15000) as unknown as number; // 15 second timeout
          });
          
          try {
            // Make the request to Zoom API with timeout
            const meetingResponsePromise = fetch(`${ZOOM_API_BASE_URL}/users/me/meetings`, {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(meetingData),
            });
            
            const meetingResponse = await Promise.race([meetingResponsePromise, timeoutPromise]);
            clearTimeout(timeoutId); // Clear the timeout if the request completes
            
            // Capture full response for detailed error information
            const responseText = await meetingResponse.text();
            console.log("Zoom API response status:", meetingResponse.status);
            console.log("Zoom API response body:", responseText);
            
            if (!meetingResponse.ok) {
              return new Response(
                JSON.stringify({ 
                  error: 'Failed to create Zoom meeting', 
                  status: meetingResponse.status,
                  details: responseText
                }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: meetingResponse.status }
              );
            }

            let meetingData;
            try {
              meetingData = JSON.parse(responseText);
              console.log("Meeting created successfully:", meetingData);
            } catch (e) {
              console.error("Error parsing meeting response:", e);
              return new Response(
                JSON.stringify({ error: 'Invalid meeting response format', details: responseText }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
              );
            }
            
            // Update batch with meeting info if we have a recurring meeting
            if (meetingData.type === 8) {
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
            }
            
            // Store the meeting in the database
            const { error: dbError } = await supabase
              .from('zoom_meetings')
              .insert({
                meeting_id: meetingData.id,
                batch_id: batchId,
                topic: meetingData.topic,
                start_time: meetingData.start_time,
                duration: meetingData.duration,
                join_url: meetingData.join_url,
                start_url: meetingData.start_url,
                password: meetingData.password,
                created_at: new Date().toISOString(),
                status: 'scheduled'
              });
              
            if (dbError) {
              console.error("Error storing meeting in database:", dbError);
            }
            
            // If we have a recurring meeting with occurrences, store each occurrence
            if (meetingData.type === 8 && meetingData.occurrences && meetingData.occurrences.length > 0) {
              console.log(`Storing ${meetingData.occurrences.length} meeting occurrences`);
              
              const meetings = meetingData.occurrences.map(occurrence => ({
                batch_id: batchId,
                meeting_id: occurrence.occurrence_id,
                recurring_meeting_id: meetingData.id,
                topic: meetingData.topic,
                start_time: occurrence.start_time,
                duration: occurrence.duration || meetingData.duration,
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
            }
            
            return new Response(
              JSON.stringify({ 
                success: true,
                meeting: meetingData
              }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          } catch (timeoutError) {
            console.error("Timeout or fetch error:", timeoutError);
            return new Response(
              JSON.stringify({ error: 'Zoom API request failed or timed out', details: timeoutError.message }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
            );
          }
        } catch (meetingError) {
          console.error("Error in create action:", meetingError);
          return new Response(
            JSON.stringify({ error: 'Error creating meeting', details: meetingError.message }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
          );
        }
      }
      
      // Add a handler for the delete action
      case 'delete': {
        const { meetingId } = data;
        
        if (!meetingId) {
          console.error("Missing meeting ID for delete operation");
          return new Response(
            JSON.stringify({ error: 'Meeting ID is required for deletion' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
          );
        }
        
        console.log("Deleting Zoom meeting:", meetingId);
        
        try {
          // Make the request to Zoom API
          const deleteResponse = await fetch(`${ZOOM_API_BASE_URL}/meetings/${meetingId}`, {
            method: 'DELETE',
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
          });
          
          console.log("Zoom API delete response status:", deleteResponse.status);
          
          // For DELETE requests, 204 No Content is a success
          if (deleteResponse.status === 204 || deleteResponse.status === 200) {
            return new Response(
              JSON.stringify({ success: true }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          } else {
            const responseText = await deleteResponse.text();
            return new Response(
              JSON.stringify({ 
                error: 'Failed to delete Zoom meeting', 
                status: deleteResponse.status,
                details: responseText
              }),
              { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: deleteResponse.status }
            );
          }
        } catch (deleteError) {
          console.error("Error deleting meeting:", deleteError);
          return new Response(
            JSON.stringify({ error: 'Error deleting meeting', details: deleteError.message }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
          );
        }
      }
      
      default:
        console.error("Invalid action requested:", action);
        return new Response(
          JSON.stringify({ error: `Invalid action: ${action}` }),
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
