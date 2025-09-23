
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface Trainer {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
}

export const useTrainers = () => {
  const [trainers, setTrainers] = useState<Trainer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchTrainers();
  }, []);

  const fetchTrainers = async () => {
    try {
      setLoading(true);
      setError(null);
      
      console.log("useTrainers - Starting to fetch trainers");
      
      const { data, error } = await supabase
        .from('profiles')
        .select('id, first_name, last_name, email')
        .eq('role', 'trainer')
        .order('first_name');

      console.log("useTrainers - Query result:", { data, error });

      if (error) {
        console.error("useTrainers - Error fetching trainers:", error);
        setError(`Error fetching trainers: ${error.message}`);
        // Don't show toast error immediately, let the UI handle it gracefully
        setTrainers([]); // Set empty array as fallback
        return;
      }

      console.log("useTrainers - Successfully fetched trainers:", data?.length || 0);
      setTrainers(data || []);
    } catch (error) {
      console.error("useTrainers - Exception in fetchTrainers:", error);
      setError(`Unexpected error: ${error instanceof Error ? error.message : 'Unknown error'}`);
      setTrainers([]); // Set empty array as fallback
    } finally {
      setLoading(false);
    }
  };

  return { trainers, loading, error, refetch: fetchTrainers };
};
