import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';

// Use memory storage for serverless environments like Vercel
const storage = multer.memoryStorage();

// File filter to accept only image formats
const fileFilter = (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  // Check if file is an image
  if (file.mimetype.startsWith('image/')) {
    // Accept jpg, jpeg, png formats
    const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, JPEG, and PNG image formats are allowed'));
    }
  } else {
    cb(new Error('Only image files are allowed'));
  }
};
  
const upload = multer({ 
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  }
});

  export default upload;