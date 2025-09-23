
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export const useStorageSetup = () => {
  useEffect(() => {
    const setupStorage = async () => {
      try {
        // Check if the buckets exist
        const { data: buckets } = await supabase.storage.listBuckets();
        
        // Setup course-assets bucket
        const courseAssetsBucketExists = buckets?.some(bucket => bucket.name === 'course-assets');
        if (!courseAssetsBucketExists) {
          console.log("Creating course-assets bucket");
          // Create the bucket
          await supabase.storage.createBucket('course-assets', {
            public: true
          });
          console.log("Created course-assets bucket successfully");
        } else {
          console.log("course-assets bucket already exists");
        }
        
        // Setup course-materials bucket
        const courseMaterialsBucketExists = buckets?.some(bucket => bucket.name === 'course-materials');
        if (!courseMaterialsBucketExists) {
          console.log("Creating course-materials bucket");
          // Create the bucket
          await supabase.storage.createBucket('course-materials', {
            public: true
          });
          console.log("Created course-materials bucket successfully");
        } else {
          console.log("course-materials bucket already exists");
        }
      } catch (error) {
        console.error("Error setting up storage buckets:", error);
      }
    };
    
    setupStorage();
  }, []);
};
