
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import CreateMeetingsButton from './CreateMeetingsButton';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';

const QuickBatchActions = () => {
  const { data: batches, isLoading, error, refetch } = useQuery({
    queryKey: ['batches-without-meetings'],
    queryFn: async () => {
      console.log("QuickBatchActions - Fetching batches");
      try {
        // Check if Supabase is available
        const useSupabase = import.meta.env.VITE_USE_SUPABASE_STORAGE === 'true';
        if (!useSupabase) {
          console.log('Supabase disabled, returning empty batches data');
          return [];
        }

        // Get batches that don't have any meetings
        const { data: batchesData, error } = await supabase
          .from('batches')
          .select(`
            id,
            title,
            start_date,
            end_date,
            schedule,
            trainer_id,
            courses(title),
            trainer:trainer_id(first_name, last_name)
          `)
          .order('created_at', { ascending: false });

        if (error) {
          console.error('QuickBatchActions - Error fetching batches:', error);
          throw error;
        }

        console.log("QuickBatchActions - Fetched batches:", batchesData?.length);

        if (!batchesData || batchesData.length === 0) {
          console.log("QuickBatchActions - No batches found");
          return [];
        }

        // Check which batches have meetings and format trainer names
        const batchesWithMeetingStatus = await Promise.all(
          batchesData.map(async (batch) => {
            try {
              const { data: meetings, error: meetingsError } = await supabase
                .from('zoom_meetings')
                .select('id')
                .eq('batch_id', batch.id)
                .limit(1);

              if (meetingsError) {
                console.error(`QuickBatchActions - Error checking meetings for batch ${batch.id}:`, meetingsError);
                // Don't fail the entire query for one batch
                return {
                  ...batch,
                  hasMeetings: false,
                  trainerName: batch.trainer ? `${batch.trainer.first_name} ${batch.trainer.last_name}` : null
                };
              }

              return {
                ...batch,
                hasMeetings: meetings && meetings.length > 0,
                trainerName: batch.trainer ? `${batch.trainer.first_name} ${batch.trainer.last_name}` : null
              };
            } catch (err) {
              console.error(`QuickBatchActions - Exception checking meetings for batch ${batch.id}:`, err);
              return {
                ...batch,
                hasMeetings: false,
                trainerName: batch.trainer ? `${batch.trainer.first_name} ${batch.trainer.last_name}` : null
              };
            }
          })
        );

        const batchesWithoutMeetings = batchesWithMeetingStatus.filter(batch => !batch.hasMeetings);
        console.log("QuickBatchActions - Batches without meetings:", batchesWithoutMeetings.length);
        
        return batchesWithoutMeetings;
      } catch (err) {
        console.error("QuickBatchActions - Exception in queryFn:", err);
        // If it's a network error, return empty array instead of throwing
        if (err.message?.includes('ERR_NAME_NOT_RESOLVED') || err.message?.includes('Failed to fetch')) {
          console.log("QuickBatchActions - Network error, returning empty data");
          return [];
        }
        throw err;
      }
    },
    retry: 1,
    retryDelay: 1000,
  });

  console.log("QuickBatchActions - Render state:", { isLoading, error: !!error, batchesCount: batches?.length });

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center space-x-2">
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
            <p>Loading batches...</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    console.error("QuickBatchActions - Rendering error state:", error);
    return (
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center p-4">
            <p className="text-red-500 mb-2">Error loading batches</p>
            <p className="text-sm text-gray-500 mb-4">{error.message}</p>
            <button 
              onClick={() => refetch()} 
              className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
            >
              Retry
            </button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!batches || batches.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-gray-500">All batches have meetings created.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Batches Missing Meetings</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {batches.map((batch) => (
            <div key={batch.id} className="flex items-center justify-between p-3 border rounded-lg">
              <div>
                <h4 className="font-medium">{batch.title}</h4>
                <p className="text-sm text-gray-500">
                  {batch.courses?.title} • Schedule: {batch.schedule || 'Not set'}
                </p>
                {batch.trainerName && (
                  <p className="text-xs text-blue-600">
                    Trainer: {batch.trainerName}
                  </p>
                )}
              </div>
              <CreateMeetingsButton
                batchId={batch.id}
                batchTitle={batch.title}
                onSuccess={() => refetch()}
              />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};

export default QuickBatchActions;
