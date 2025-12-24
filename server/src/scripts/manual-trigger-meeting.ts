/**
 * Manual script to trigger Zoom meeting creation immediately
 * Run this with: npx ts-node server/src/scripts/manual-trigger-meeting.ts
 */

import ZoomAutomationService from '@/services/BackgroundAutomation/zoomAutomations.service';
import logger from '@/utils/logger';

async function triggerMeetingCreation() {
    try {
        logger.info('=== Manual Meeting Creation Trigger ===');
        logger.info(`Current time: ${new Date().toISOString()}`);
        
        // Get status first
        const status = ZoomAutomationService.getStatus();
        logger.info(`Automation Status: ${JSON.stringify(status, null, 2)}`);
        
        if (!status.isRunning) {
            logger.warn('Automation service is not running. Starting it...');
            ZoomAutomationService.startAutomation();
        }
        
        // Trigger meeting creation
        logger.info('Triggering meeting creation check...');
        await ZoomAutomationService.manualTriggerMeetingCreation();
        
        logger.info('=== Manual trigger completed ===');
        process.exit(0);
    } catch (error) {
        logger.error(`Error triggering meeting creation: ${error}`);
        process.exit(1);
    }
}

triggerMeetingCreation();
