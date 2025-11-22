import { env } from "@/config/configurations";
import axios from "axios";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";

class SendReminderService {
    private phoneNumber: string;
    private meetingLink: string;

    constructor(phoneNumber: string, meetingLink: string) {
        this.phoneNumber = phoneNumber;
        this.meetingLink = meetingLink;
    }

    async sendReminder() {
        try {
            logger.info(`Sending WhatsApp reminder to ${this.phoneNumber} with meeting link: ${this.meetingLink}`);

            // Build the URL according to the provided format
            const url = `${env.whatsappApiMessageBaseUri}`;
            
            const params = {
                apiToken: env.whatsappApiMessageToken,
                phone_number_id: env.whatsappApiMessagePhoneNumberId,
                template_id: env.whatsappApiMessageRemainderTemplateId,
                "templateVariable-meetinglink-1": this.meetingLink,
                phone_number: this.phoneNumber
            };

            const response = await axios.get(url, {
                params,
                headers: {
                    "Content-Type": "application/json"
                }
            });

            if (response.status === 200) {
                logger.info(`WhatsApp reminder sent successfully to ${this.phoneNumber}`);
                return new serviceResponse(true, 200, "Reminder sent successfully", { 
                    phoneNumber: this.phoneNumber,
                    meetingLink: this.meetingLink 
                });
            } else {
                logger.error(`Failed to send WhatsApp reminder to ${this.phoneNumber}, status: ${response.status}`);
                return new serviceResponse(false, 500, "Failed to send reminder", null);
            }
        } catch (error: any) {
            logger.error(`Error sending WhatsApp reminder to ${this.phoneNumber}: ${error.message}`);
            if (error.response) {
                logger.error(`WhatsApp API error response: ${JSON.stringify(error.response.data)}`);
            }
            return new serviceResponse(false, 500, "Failed to send reminder", null);
        }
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
