import { env } from "@/config/configurations";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";
import { sendMsg91WaTemplate } from "@/services/Msg91/sendMsg91Otp.service";

class SendReminderService {
    private phoneNumber: string;
    private meetingLink: string;

    constructor(phoneNumber: string, meetingLink: string) {
        this.phoneNumber = phoneNumber;
        this.meetingLink = meetingLink;
    }

    async sendReminder() {
        logger.info(`Sending WhatsApp reminder to ${this.phoneNumber} with meeting link: ${this.meetingLink}`);

        // Deliver via MSG91 WhatsApp using the reminder template.
        // The Zoom/meeting link is the "Join Now" button's URL variable, not body text.
        const result = await sendMsg91WaTemplate(this.phoneNumber, env.msg91WaReminderTemplate, {
            buttonValue: this.meetingLink
        });

        if (result.success) {
            logger.info(`WhatsApp reminder sent successfully to ${this.phoneNumber}`);
            return new serviceResponse(true, 200, "Reminder sent successfully", {
                phoneNumber: this.phoneNumber,
                meetingLink: this.meetingLink
            });
        }

        logger.error(`Failed to send WhatsApp reminder to ${this.phoneNumber}`);
        return new serviceResponse(false, 500, "Failed to send reminder", null);
    }

    /**
     * Send bulk reminders to multiple phone numbers
     */
    static async sendBulkReminders(phoneNumbers: string[], meetingLink: string) {
        const results = [];
        
        for (const phoneNumber of phoneNumbers) {
            const reminderService = new SendReminderService(phoneNumber, meetingLink);
            const result = await reminderService.sendReminder();
            results.push({
                phoneNumber,
                success: result.success,
                message: result.message
            });
        }
        
        const successCount = results.filter(r => r.success).length;
        const failureCount = results.filter(r => !r.success).length;
        
        logger.info(`Bulk reminder results: ${successCount} successful, ${failureCount} failed`);
        
        return new serviceResponse(
            failureCount === 0,
            failureCount === 0 ? 200 : 207,
            `Reminders sent: ${successCount} successful, ${failureCount} failed`,
            results
        );
    }
}

export default SendReminderService;
