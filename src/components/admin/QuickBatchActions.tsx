
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import CreateMeetingsButton from './CreateMeetingsButton';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';

const QuickBatchActions = () => {
  const { data: batches, isLoading, refetch } = useQuery({
    queryKey: ['batches-without-meetings'],
    queryFn: async () => {
      // Get batches that don't have any meetings
      const { data: batchesData, error } = await supabase
        .from('batches')
        .select(`
          id,
          title,
          start_date,
          end_date,
          schedule,
          courses(title)
        `)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching batches:', error);
        return [];
      }

      // Check which batches have meetings
      const batchesWithMeetingStatus = await Promise.all(
        (batchesData || []).map(async (batch) => {
          const { data: meetings } = await supabase
            .from('zoom_meetings')
            .select('id')
            .eq('batch_id', batch.id)
            .limit(1);

          return {
            ...batch,
            hasMeetings: meetings && meetings.length > 0
          };
        })
      );

      return batchesWithMeetingStatus.filter(batch => !batch.hasMeetings);
    }
  });

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <p>Loading batches...</p>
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
