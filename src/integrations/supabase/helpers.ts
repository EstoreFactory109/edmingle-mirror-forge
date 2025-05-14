
import { supabase } from './client';

// Check if a table exists in the database
export const checkIfTableExists = async (tableName: string): Promise<boolean> => {
  try {
    // Use type assertion to tell TypeScript this is a valid table name
    // This is necessary because the tableName is dynamic and we can't restrict it at compile time
    const { error } = await supabase
      .from(tableName as any)
      .select('id')
      .limit(1);
    
    // If we don't get a 'relation does not exist' error, the table exists
    if (error && error.message.includes('relation does not exist')) {
      console.log(`Table ${tableName} does not exist:`, error);
      return false;
    }
    
    return true;
  } catch (error) {
    console.error(`Error checking if table ${tableName} exists:`, error);
    return false;
  }
};

// Create a bucket if it doesn't exist
export const createBucketIfNotExists = async (bucketName: string): Promise<boolean> => {
  try {
    // First check if the bucket exists
    const { data: buckets, error: listError } = await supabase.storage.listBuckets();
    
    if (listError) {
      console.error(`Error listing buckets:`, listError);
      return false;
    }
    
    // Check if the bucket exists
    const bucketExists = buckets.some(bucket => bucket.name === bucketName);
    
    if (!bucketExists) {
      console.log(`Bucket ${bucketName} does not exist, creating it...`);
      // Create the bucket
      const { error: createError } = await supabase.storage.createBucket(bucketName, {
        public: true
      });
      
      if (createError) {
        console.error(`Error creating bucket ${bucketName}:`, createError);
        return false;
      }
      
      console.log(`Bucket ${bucketName} created successfully`);
    } else {
      console.log(`Bucket ${bucketName} already exists`);
    }
    
    return true;
  } catch (error) {
    console.error(`Error creating bucket ${bucketName}:`, error);
    return false;
  }
};
