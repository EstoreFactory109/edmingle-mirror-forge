import { v2 as cloudinary, UploadApiOptions } from 'cloudinary';
import fs from 'fs';
import logger from '@/utils/logger';
import { env } from '@/config/configurations';


const uploadToCloudinary=async(fileInput: string | Buffer)=>{
    cloudinary.config({ 
        cloud_name: env.cloud_name, 
        api_key: env.api_key, 
        api_secret: env.api_secret 
    });

    // Handle both file path (local) and buffer (serverless)
    const uploadOptions = typeof fileInput === 'string' 
        ? { resource_type: 'auto' }
        : { 
            resource_type: 'auto',
            folder: 'course-images' // Optional: organize uploads
          };

    const uploadResult = await cloudinary.uploader
       .upload(
           typeof fileInput === 'string' ? fileInput : `data:image/jpeg;base64,${fileInput.toString('base64')}`, 
           uploadOptions as UploadApiOptions
       )
       .catch((error) => {
            logger.error(`Cloudinary upload error: ${error}`);
            return null;
       });
    
    // Only delete file if it's a local path (not buffer)
    if (typeof fileInput === 'string' && fs.existsSync(fileInput)) {
        fs.unlinkSync(fileInput);
    }
    
    return uploadResult?.url as string;
}


export default uploadToCloudinary;