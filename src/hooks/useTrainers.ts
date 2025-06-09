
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
      
      const { data, error } = await supabase
        .from('profiles')
        .select('id, first_name, last_name, email')
        .eq('role', 'trainer')
        .order('first_name');

      if (error) {
        console.error("Error fetching trainers:", error);
        setError(`Error fetching trainers: ${error.message}`);
        toast.error("Failed to load trainers");
        return;
      }

      setTrainers(data || []);
    } catch (error) {
      console.error("Error in useTrainers:", error);
      setError(`Unexpected error: ${error instanceof Error ? error.message : 'Unknown error'}`);
      toast.error("An unexpected error occurred while loading trainers");
    } finally {
      setLoading(false);
    }
  };

  return { trainers, loading, error, refetch: fetchTrainers };
};
