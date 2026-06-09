import { env } from "@/config/configurations";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";
import { sendMsg91WaTemplate } from "@/services/Msg91/sendMsg91Otp.service";

class SendExpirationReminderService {
    private phoneNumber: string;
    private paymentLink: string;
    private courseName: string;

    constructor(phoneNumber: string, paymentLink: string, courseName?: string) {
        this.phoneNumber = phoneNumber;
        this.paymentLink = paymentLink;
        // Falls back to a neutral label if the caller doesn't provide a course name.
        this.courseName = courseName?.trim() || "your course";
    }

    async sendReminder() {
        logger.info(`Sending expiration reminder to ${this.phoneNumber} for "${this.courseName}" with payment link: ${this.paymentLink}`);

        // Deliver via MSG91 WhatsApp using the expiry/renewal template.
        // Body variables: {{1}} = course name, {{2}} = payment link.
        const result = await sendMsg91WaTemplate(this.phoneNumber, env.msg91WaExpiryTemplate, {
            bodyValues: [this.courseName, this.paymentLink]
        });

        if (result.success) {
            logger.info(`Expiration reminder sent successfully to ${this.phoneNumber}`);
            return new serviceResponse(true, 200, "Reminder sent successfully", {
                phoneNumber: this.phoneNumber,
                courseName: this.courseName,
                paymentLink: this.paymentLink
            });
        }

        logger.error(`Failed to send expiration reminder to ${this.phoneNumber}`);
        return new serviceResponse(false, 500, "Failed to send reminder", null);
    }

    /**
     * Send bulk reminders to multiple phone numbers
     */
    static async sendBulkReminders(phoneNumbers: string[], paymentLink: string, courseName?: string) {
        const results = [];

        for (const phoneNumber of phoneNumbers) {
            const reminderService = new SendExpirationReminderService(phoneNumber, paymentLink, courseName);
            const result = await reminderService.sendReminder();
            results.push({
                phoneNumber,
                success: result.success,
                message: result.message
            });
        }
        
        const successCount = results.filter(r => r.success).length;
        const failureCount = results.filter(r => !r.success).length;
        
        logger.info(`Bulk expiration reminder results: ${successCount} successful, ${failureCount} failed`);
        
        return new serviceResponse(
            failureCount === 0,
            failureCount === 0 ? 200 : 207,
            `Reminders sent: ${successCount} successful, ${failureCount} failed`,
            results
        );
    }
}

export default SendExpirationReminderService;

