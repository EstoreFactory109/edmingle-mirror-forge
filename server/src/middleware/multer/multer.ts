import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';

// Use memory storage for serverless environments like Vercel
const storage = multer.memoryStorage();
  
const upload = multer({ 
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  }
});

  export default upload;