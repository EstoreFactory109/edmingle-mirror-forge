import app from "@/api/server"
import logger from "@/utils/logger"
import {env} from "@/config/configurations"
import { ZoomAutomationService } from "@/services/BackgroundAutomation/zoomAutomations.service"
import { MaterialAutomationCleanupService } from "@/services/BackgroundAutomation/materialAutomationCleanup.service"
import { EnrollmentExpirationAutomationService } from "@/services/BackgroundAutomation/enrollmentExpirationAutomation.service"
import { SubBatchReminderAutomationService } from "@/services/BackgroundAutomation/subBatchReminderAutomation.service"
import { ExtraClassZoomAutomationService } from "@/services/BackgroundAutomation/extraClassZoomAutomation.service"
import { ExpiryNotificationCronService } from "@/modules/expiryNotification/cron/expiryNotification.cron"

const port = env.port || 4000;

app.listen(port,()=>{
    logger.info(`Server is running on port: ${port}`)
    
    // Start the Zoom automation service
    try {
        const zoomAutomationService = ZoomAutomationService.getInstance();
        zoomAutomationService.startAutomation();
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

    // Start the subBatch reminder automation service
    try {
        const subBatchReminderService = SubBatchReminderAutomationService.getInstance();
        subBatchReminderService.startAutomation();
        logger.info('SubBatch reminder automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize SubBatch reminder automation service: ${error}`);
    }

    // Start the Extra Class Zoom automation service
    try {
        const extraClassZoomService = ExtraClassZoomAutomationService.getInstance();
        extraClassZoomService.startAutomation();
        logger.info('Extra Class Zoom automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize Extra Class Zoom automation service: ${error}`);
    }

    // Start the subscription expiry WhatsApp reminder cron (3-day, 19:30 Asia/Kolkata)
    try {
        const expiryNotificationCron = ExpiryNotificationCronService.getInstance();
        expiryNotificationCron.startAutomation();
        logger.info('Subscription expiry notification cron initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize subscription expiry notification cron: ${error}`);
    }
})
