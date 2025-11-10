import app from "@/api/server"
import logger from "@/utils/logger"
import {env} from "@/config/configurations"
import ZoomAutomationService from "@/services/BackgroundAutomation/zoomAutomations.service"
import { MaterialAutomationCleanupService } from "@/services/BackgroundAutomation/materialAutomationCleanup.service"
import { EnrollmentExpirationAutomationService } from "@/services/BackgroundAutomation/enrollmentExpirationAutomation.service"

const port = env.port || 4000;

app.listen(port,()=>{
    logger.info(`Server is running on port: ${port}`)
    
    // Start the Zoom automation service
    try {
        ZoomAutomationService.startAutomation();
        logger.info('Zoom automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize Zoom automation service: ${error}`);
    }
    
    // Start the material automation cleanup service
    try {
        const materialCleanupService = MaterialAutomationCleanupService.getInstance();
        materialCleanupService.startCleanup();
        logger.info('Material automation cleanup service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize material automation cleanup service: ${error}`);
    }
    
    // Start the enrollment expiration automation service
    try {
        const enrollmentExpirationService = EnrollmentExpirationAutomationService.getInstance();
        enrollmentExpirationService.startAutomation();
        logger.info('Enrollment expiration automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize enrollment expiration automation service: ${error}`);
    }
})



/*
import app from "@/api/server";
import logger from "@/utils/logger";
import ZoomAutomationService from "@/services/BackgroundAutomation/zoomAutomations.service";

// Initialize Zoom automation service once when the module loads
if (process.env.NODE_ENV === 'production') {
    try {
        ZoomAutomationService.startAutomation();
        logger.info('Zoom automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize Zoom automation service: ${error}`);
    }
}

// Export the Express app as the default handler for Vercel
export default app;*/
