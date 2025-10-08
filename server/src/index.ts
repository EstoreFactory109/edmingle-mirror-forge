/*import app from "@/api/server"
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
*/

//for vercel

import app from "@/api/server";
import logger from "@/utils/logger";
import { Request, Response } from "express";
import ZoomAutomationService from "@/services/BackgroundAutomation/zoomAutomations.service";

// Vercel does not use `app.listen()`, instead export a handler function
export default (req: Request, res: Response) => {
    // Call the express app as a handler
    app(req, res);

    // Start the Zoom automation service once the handler is invoked
    if (process.env.NODE_ENV === 'production') {
        try {
            ZoomAutomationService.startAutomation();
            logger.info('Zoom automation service initialized successfully');
        } catch (error) {
            logger.error(`Failed to initialize Zoom automation service: ${error}`);
        }
    }

    // Log the port (though Vercel doesn't use this)
    logger.info(`Server is running (Vercel serverless function)`);
};
