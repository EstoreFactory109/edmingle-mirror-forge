import app from "@/api/server"
import logger from "@/utils/logger"
import {env} from "@/config/configurations"
import { ZoomAutomationService } from "@/services/BackgroundAutomation/zoomAutomations.service"
import { MaterialAutomationCleanupService } from "@/services/BackgroundAutomation/materialAutomationCleanup.service"
import { EnrollmentExpirationAutomationService } from "@/services/BackgroundAutomation/enrollmentExpirationAutomation.service"
import { SubBatchReminderAutomationService } from "@/services/BackgroundAutomation/subBatchReminderAutomation.service"
import { ExtraClassZoomAutomationService } from "@/services/BackgroundAutomation/extraClassZoomAutomation.service"
import { DemoClassReminderAutomationService } from "@/services/BackgroundAutomation/demoClassReminderAutomation.service"
import { BatchReminderAutomationService } from "@/services/BackgroundAutomation/batchReminderAutomation.service"
import { WhatsappLogCleanupService } from "@/services/BackgroundAutomation/whatsappLogCleanup.service"
import { PregnancyRoutineAutomationService } from "@/services/BackgroundAutomation/pregnancyRoutineAutomation.service"
import { PostDueEnrollAutomationService } from "@/services/BackgroundAutomation/postDueEnrollAutomation.service"
import { TrialReminderAutomationService } from "@/services/BackgroundAutomation/trialReminderAutomation.service"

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

    // Start the Demo Class reminder automation service (Thursday 3 PM)
    try {
        const demoClassReminderService = DemoClassReminderAutomationService.getInstance();
        demoClassReminderService.startAutomation();
        logger.info('Demo Class reminder automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize Demo Class reminder automation service: ${error}`);
    }

    // Start the batch reminder automation service (30 & 15 min before each class)
    try {
        const batchReminderService = BatchReminderAutomationService.getInstance();
        batchReminderService.startAutomation();
        logger.info('Batch reminder automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize batch reminder automation service: ${error}`);
    }

    // Start the WhatsApp audit log cleanup service (wipes log every Sunday 11:59 AM IST)
    try {
        const whatsappLogCleanupService = WhatsappLogCleanupService.getInstance();
        whatsappLogCleanupService.startAutomation();
        logger.info('WhatsApp log cleanup service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize WhatsApp log cleanup service: ${error}`);
    }

    // Start the pregnancy squats routine automation (EDD-based milestones, 9 AM IST)
    try {
        const pregnancyRoutineService = PregnancyRoutineAutomationService.getInstance();
        pregnancyRoutineService.startAutomation();
        logger.info('Pregnancy routine automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize pregnancy routine automation service: ${error}`);
    }

    // Start the post-due "Enroll Now" automation (EDD + 5 weeks, 9 AM IST)
    try {
        const postDueEnrollService = PostDueEnrollAutomationService.getInstance();
        postDueEnrollService.startAutomation();
        logger.info('Post-due enroll automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize post-due enroll automation service: ${error}`);
    }

    // Start the free-trial purchase reminder automation (day 4 / day 6 / 3h-before-end, hourly)
    try {
        const trialReminderService = TrialReminderAutomationService.getInstance();
        trialReminderService.startAutomation();
        logger.info('Trial reminder automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize trial reminder automation service: ${error}`);
    }
})
