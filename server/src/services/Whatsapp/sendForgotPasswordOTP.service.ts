import { env } from "@/config/configurations";
import axios from "axios";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";
import CommonRepository from "@/repository/common/common.repository";

class SendForgotPasswordOTPService {
    private repository: CommonRepository;
    private email: string;
    private phoneNumber: string;
    private otp: string;
    private otpExpiry: Date;

    constructor(email: string, phoneNumber: string, repository: CommonRepository) {
        this.email = email;
        this.phoneNumber = phoneNumber;
        this.otp = Math.floor(100000 + Math.random() * 900000).toString();
        this.repository = repository;
        // OTP expires in 5 minutes
        this.otpExpiry = new Date(Date.now() + 5 * 60 * 1000);
    }

    async sendOTP() {
        try {
            // Update OTP in database
            const otpResponse = await this.repository.updateForgotPasswordOtp(this.email, this.otp, this.otpExpiry);
            if (!otpResponse.success) {
                logger.error("Failed to update forgot password OTP");
                return new serviceResponse(false, 500, "Failed to update forgot password OTP", null);
            }

            // Send OTP via WhatsApp
            const response = await axios.get(`${env.whatsappApiMessageBaseUri}`, {
                params: {
                    apiToken: env.whatsappApiMessageToken,
                    phone_number_id: env.whatsappApiMessagePhoneNumberId,
                    template_id: env.whatsappApiMessageForgotPasswordTemplateId,
                    "templateVariable-forgototp-1": this.otp,
                    phone_number: this.phoneNumber
                },
                headers: {
                    "Content-Type": "application/json"
                }
            });

            if (response.status === 200) {
                logger.info("Forgot password OTP sent successfully");
                return new serviceResponse(true, 200, "Forgot password OTP sent successfully", { 
                    email: this.email,
                    phoneNumber: this.phoneNumber 
                });
            } else {
                logger.error("Failed to send forgot password OTP");
                return new serviceResponse(false, 500, "Failed to send forgot password OTP", null);
            }
        } catch (error: any) {
            logger.error("Failed to send forgot password OTP: " + (error.message || error));
            if (error.response) {
                logger.error(`WhatsApp API error response: ${JSON.stringify(error.response.data)}`);
            }
            return new serviceResponse(false, 500, "Failed to send forgot password OTP", null);
        }
    }
}

export default SendForgotPasswordOTPService;

