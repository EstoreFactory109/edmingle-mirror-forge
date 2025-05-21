
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export const useStorageSetup = () => {
  useEffect(() => {
    const setupStorage = async () => {
      try {
        // Check if the bucket exists
        const { data: buckets } = await supabase.storage.listBuckets();
        const bucketExists = buckets?.some(bucket => bucket.name === 'course-assets');
        
        if (!bucketExists) {
          console.log("Creating course-assets bucket");
          // Create the bucket
          await supabase.storage.createBucket('course-assets', {
            public: true
          });
          console.log("Created course-assets bucket successfully");
        } else {
          console.log("course-assets bucket already exists");
        }
      } catch (error) {
        console.error("Error setting up storage bucket:", error);
      }
    };
    
    setupStorage();
  }, []);
};
