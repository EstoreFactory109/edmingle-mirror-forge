import { env } from "@/config/configurations";
import axios from "axios";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";
import StudentRepository from "@/repository/Users/student.repository";

class SendOTPService {
    private repository: StudentRepository;
    private email: string;
    private phoneNumber: string;
    private otp: string;
    private otpExpiry: Date;
    constructor(email: string, phoneNumber: string, repository: StudentRepository) {
        // this.repository = repository;
        this.email = email;
        this.phoneNumber = phoneNumber;
        this.otp = Math.floor(100000 + Math.random() * 900000).toString();
        this.repository = repository;

        this.otpExpiry = new Date(Date.now() + 10 * 60 * 1000);
    }

    async sendOTP() {

        try {
            
            const otpResponse = await this.repository.updateOtp(this.email, this.phoneNumber, this.otp, this.otpExpiry);
            if (!otpResponse.success) {
                logger.error("Failed to update OTP");
                return new serviceResponse(false, 500, "Failed to update OTP", null);
            }

            const response = await axios.get(`${env.whatsappApiMessageBaseUri}`, {
                params: {
                    apiToken: env.whatsappApiMessageToken,
                    phone_number_id: env.whatsappApiMessagePhoneNumberId,
                    template_id: env.whatsappApiMessageOtpTemplateId,
                    "templateVariable-loginotp-1": this.otp,
                    phone_number: this.phoneNumber
                },
                headers: {
                    "Content-Type": "application/json"
                }
            }
            )
            if (response.status === 200) {
                logger.info("OTP sent successfully");
                return new serviceResponse(true, 200, "OTP sent successfully", { otp: this.otp });
            } else {
                logger.error("Failed to send OTP");
                return new serviceResponse(false, 500, "Failed to send OTP", null);
            }
        } catch (error) {
            logger.error("Failed to send OTP");
            return new serviceResponse(false, 500, "Failed to send OTP", null);
        }


    }
}

export default SendOTPService;