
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
            public: true,
            fileSizeLimit: 50 * 1024 * 1024 // 50MB limit
          });
          console.log("Created course-assets bucket successfully");
        } else {
          console.log("course-assets bucket already exists");
          
          // Make sure public access is enabled
          await supabase.storage.updateBucket('course-assets', {
            public: true,
            fileSizeLimit: 50 * 1024 * 1024 // 50MB limit
          });
        }
        
        // Setup course-materials bucket
        const courseMaterialsBucketExists = buckets?.some(bucket => bucket.name === 'course-materials');
        if (!courseMaterialsBucketExists) {
          console.log("Creating course-materials bucket");
          // Create the bucket
          await supabase.storage.createBucket('course-materials', {
            public: true,
            fileSizeLimit: 100 * 1024 * 1024 // 100MB limit for larger files like videos/audio
          });
          console.log("Created course-materials bucket successfully");
        } else {
          console.log("course-materials bucket already exists");
          
          // Make sure public access is enabled
          await supabase.storage.updateBucket('course-materials', {
            public: true,
            fileSizeLimit: 100 * 1024 * 1024 // 100MB limit
          });
        }
      } catch (error) {
        console.error("Error setting up storage buckets:", error);
      }
    };
    
    setupStorage();
  }, []);
};
