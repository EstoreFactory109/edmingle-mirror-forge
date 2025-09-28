import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs';
import logger from '@/utils/logger';
import { env } from '@/config/configurations';


const uploadToCloudinary=async(localPath:string)=>{
    cloudinary.config({ 
        cloud_name: env.cloud_name, 
        api_key: env.api_key, 
        api_secret: env.api_secret 
    });

    const uploadResult = await cloudinary.uploader
       .upload(
           localPath, {
               resource_type:'auto'
           }
       )
       .catch((error) => {
            fs.unlinkSync(localPath);
            logger.error(error);
           return null;
       });
    

       fs.unlinkSync(localPath);
       return uploadResult?.url as string;
}


export default uploadToCloudinary;