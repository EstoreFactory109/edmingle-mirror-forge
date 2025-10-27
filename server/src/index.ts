import app from "@/api/server"
import logger from "@/utils/logger"
import {env} from "@/config/configurations"
import ZoomAutomationService from "@/services/BackgroundAutomation/zoomAutomations.service"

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
})


//for vercel

/*import app from "@/api/server";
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
}*/

// Export the Express app as the default handler for Vercel
// export default app;
