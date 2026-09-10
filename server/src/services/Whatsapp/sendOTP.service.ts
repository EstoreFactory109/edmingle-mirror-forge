import { env } from "@/config/configurations";
import serviceResponse from "@/utils/serviceResponse";
import logger from "@/utils/logger";
import StudentRepository from "@/repository/Users/student.repository";
import sendMsg91Otp from "@/services/Msg91/sendMsg91Otp.service";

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
            
            // Purpose 'login' covers both signup verification and OTP login: both end
            // at verifyPhoneNumberService. The forgot-password flow writes its own
            // purpose, which is what stops one code working in the other flow.
            const otpResponse = await this.repository.updateOtp(this.email, this.phoneNumber, this.otp, this.otpExpiry, "login");
            if (!otpResponse.success) {
                logger.error("Failed to update OTP");
                return new serviceResponse(false, 500, "Failed to update OTP", null);
            }

            // Deliver the OTP over WhatsApp via MSG91 (login OTP template).
            // The OTP is already persisted above, so verification still happens against our DB.
            const msg91Response = await sendMsg91Otp(this.phoneNumber, this.otp, env.msg91WaOtpTemplate);
            if (msg91Response.success) {
                logger.info("OTP sent successfully");
                return new serviceResponse(true, 200, "OTP sent successfully", { otp: this.otp });
            }

            logger.error("Failed to send OTP");
            return new serviceResponse(false, 500, "Failed to send OTP", null);
        } catch (error) {
            logger.error("Failed to send OTP");
            return new serviceResponse(false, 500, "Failed to send OTP", null);
        }


    }
}

export default SendOTPService;