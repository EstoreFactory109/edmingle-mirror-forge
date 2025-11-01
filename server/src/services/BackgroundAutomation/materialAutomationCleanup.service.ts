import 'dotenv/config';
import cron from 'node-cron';
import CurriculumSection from '@/models/Curriculum/curriculum_sections.model';
import logger from '@/utils/logger';

export class MaterialAutomationCleanupService {
    private static instance: MaterialAutomationCleanupService;
    private isRunning = false;

    private constructor() {}

    public static getInstance(): MaterialAutomationCleanupService {
        if (!MaterialAutomationCleanupService.instance) {
            MaterialAutomationCleanupService.instance = new MaterialAutomationCleanupService();
        }
        return MaterialAutomationCleanupService.instance;
    }

    /**
     * Start the cleanup service with cron jobs
     */
    public startCleanup(): void {
        if (this.isRunning) {
            logger.warn('Material automation cleanup service is already running');
            return;
        }

        logger.info('Starting material automation cleanup service...');

        // Run daily at midnight to clean up expired materialSelected
        cron.schedule('0 0 * * *', async () => {
            logger.info('Running scheduled materialSelected cleanup...');
            await this.cleanupExpiredMaterialSelected();
        });
        logger.info('Material automation cleanup enabled - runs daily at midnight');

        this.isRunning = true;
        logger.info('Material automation cleanup service started successfully');
    }

    /**
     * Stop the cleanup service
     */
    public stopCleanup(): void {
        if (!this.isRunning) {
            logger.warn('Material automation cleanup service is not running');
            return;
        }

        this.isRunning = false;
        logger.info('Material automation cleanup service stopped');
    }

    /**
     * Clean up expired materialSelected for sections where automation end date has passed
     */
    private async cleanupExpiredMaterialSelected(): Promise<void> {
        try {
            const now = new Date();
            now.setHours(0, 0, 0, 0); // Reset time to start of day

            // Find sections with automation enabled, automation_type is automatic_suggestions,
            // period is months, and end date has passed
            const sectionsToCleanup = await CurriculumSection.find({
                automation: true,
                automation_type: 'automatic_suggestions',
                automation_period: 'months',
                automation_end_date: { $lte: now },
                materialSelected: { $exists: true, $ne: [] } // Has materialSelected that needs cleanup
            });

            if (sectionsToCleanup.length === 0) {
                logger.info('No sections found with expired automation dates');
                return;
            }

            logger.info(`Found ${sectionsToCleanup.length} sections with expired automation dates`);

            let cleanedCount = 0;
            for (const section of sectionsToCleanup) {
                try {
                    // Clear materialSelected array
                    await CurriculumSection.findByIdAndUpdate(
                        section._id,
                        { $set: { materialSelected: [] } },
                        { new: true }
                    );
                    cleanedCount++;
                    logger.info(`Cleaned up materialSelected for section: ${section._id} (${section.name})`);
                } catch (error: any) {
                    logger.error(`Error cleaning up section ${section._id}: ${error.message}`);
                }
            }

            logger.info(`Material automation cleanup completed. Cleaned ${cleanedCount} sections.`);
        } catch (error: any) {
            logger.error(`Error in cleanupExpiredMaterialSelected: ${error.message}`);
        }
    }
}

