import { env } from "@/config/configurations";
import axios from "axios";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";

class SendExpirationReminderService {
    private phoneNumber: string;
    private paymentLink: string;

    constructor(phoneNumber: string, paymentLink: string) {
        this.phoneNumber = phoneNumber;
        this.paymentLink = paymentLink;
    }

    async sendReminder() {
        try {
            logger.info(`Sending expiration reminder to ${this.phoneNumber} with payment link: ${this.paymentLink}`);

            // Build the URL according to the provided format
            const url = `${env.whatsappApiMessageBaseUri}`;
            
            const params = {
                apiToken: env.whatsappApiMessageToken,
                phone_number_id: env.whatsappApiMessagePhoneNumberId,
                template_id: env.whatsappApiMessageCourseExpireRemainderTemplateId,
                "templateVariable-paymentlink-1": this.paymentLink,
                phone_number: this.phoneNumber
            };

            logger.info(`WhatsApp API request details: ${JSON.stringify({
                url,
                template_id: env.whatsappApiMessageCourseExpireRemainderTemplateId,
                phone_number: this.phoneNumber,
                payment_link: this.paymentLink
            }, null, 2)}`);

            const response = await axios.get(url, {
                params,
                headers: {
                    "Content-Type": "application/json"
                }
            });

            logger.info(`WhatsApp API response: ${JSON.stringify({
                status: response.status,
                statusText: response.statusText,
                data: response.data
            }, null, 2)}`);

            if (response.status === 200) {
                // Check if the response data indicates success
                const responseData = response.data;
                if (responseData && (responseData.success === false || responseData.error)) {
                    logger.error(`WhatsApp API returned error in response: ${JSON.stringify(responseData)}`);
                    return new serviceResponse(false, 500, responseData.message || "Failed to send reminder", null);
                }
                
                logger.info(`Expiration reminder sent successfully to ${this.phoneNumber}`);
                return new serviceResponse(true, 200, "Reminder sent successfully", { 
                    phoneNumber: this.phoneNumber,
                    paymentLink: this.paymentLink,
                    apiResponse: responseData
                });
            } else {
                logger.error(`Failed to send expiration reminder to ${this.phoneNumber}, status: ${response.status}`);
                return new serviceResponse(false, 500, "Failed to send reminder", null);
            }
        } catch (error: any) {
            logger.error(`Error sending expiration reminder to ${this.phoneNumber}: ${error.message}`);
            if (error.response) {
                logger.error(`WhatsApp API error response: ${JSON.stringify(error.response.data)}`);
            }
            return new serviceResponse(false, 500, "Failed to send reminder", null);
        }
    }

    /**
     * Send bulk reminders to multiple phone numbers
     */
    static async sendBulkReminders(phoneNumbers: string[], paymentLink: string) {
        const results = [];
        
        for (const phoneNumber of phoneNumbers) {
            const reminderService = new SendExpirationReminderService(phoneNumber, paymentLink);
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

