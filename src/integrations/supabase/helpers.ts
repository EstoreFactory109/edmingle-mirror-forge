
import { supabase } from './client';

// Check if a table exists in the database
export const checkIfTableExists = async (tableName: string): Promise<boolean> => {
  try {
    // Try to query a single row from the table
    const { error } = await supabase
      .from(tableName)
      .select('id')
      .limit(1)
      .single();
    
    // If we don't get a 'relation does not exist' error, the table exists
    if (error && error.message.includes('relation "public.' + tableName + '" does not exist')) {
      return false;
    }
    
    return true;
  } catch (error) {
    console.error(`Error checking if table ${tableName} exists:`, error);
    return false;
  }
};

// Create a storage bucket if it doesn't exist
export const createBucketIfNotExists = async (bucketName: string): Promise<void> => {
  try {
    // Check if the bucket exists
    const { data: buckets } = await supabase.storage.listBuckets();
    if (!buckets?.some(bucket => bucket.name === bucketName)) {
      // Create the bucket if it doesn't exist
      await supabase.storage.createBucket(bucketName, {
        public: true,
      });
      console.log(`Created bucket: ${bucketName}`);
    }
  } catch (error) {
    console.error(`Error creating bucket ${bucketName}:`, error);
  }
};
