
import { useState, useEffect } from "react";
import { API_BASE_URL, API_ENDPOINTS } from "@/lib/api-config";
import { useAppSelector } from "@/store/hooks";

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
  const user = useAppSelector(state => state.user.user);

  useEffect(() => {
    fetchTrainers();
  }, []);

  const fetchTrainers = async () => {
    try {
      setLoading(true);
      setError(null);
      
      console.log("useTrainers - Starting to fetch trainers via server API");
      
      // Use the server API to fetch trainers
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.trainer.getAll}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user?.accessToken}`
        },
        credentials: 'include'
      });

      const responseData = await response.json();
      
      console.log("useTrainers - Server API response:", { responseData, status: response.status });

      if (!response.ok) {
        console.error("useTrainers - Server API error:", responseData);
        setError(`Server API error: ${responseData.message || 'Failed to fetch trainers'}`);
        setTrainers([]);
        return;
      }

      // Extract trainers from response
      const rawTrainersData = responseData.data?.trainers || responseData.trainers || [];
      
      // Map server response to client format
      const trainersData = rawTrainersData.map((trainer: any) => ({
        id: trainer._id || trainer.id, // Use _id from server or fallback to id
        first_name: trainer.first_name,
        last_name: trainer.last_name,
        email: trainer.email
      }));
      
      console.log("useTrainers - Successfully fetched trainers:", trainersData?.length || 0);
      console.log("useTrainers - Raw server data:", rawTrainersData);
      console.log("useTrainers - Mapped trainer data:", trainersData);
      setTrainers(trainersData);
    } catch (error) {
      console.error("useTrainers - Exception in fetchTrainers:", error);
      setError(`Unexpected error: ${error instanceof Error ? error.message : 'Unknown error'}`);
      setTrainers([]);
    } finally {
      setLoading(false);
    }
  };

  return { trainers, loading, error, refetch: fetchTrainers };
};
