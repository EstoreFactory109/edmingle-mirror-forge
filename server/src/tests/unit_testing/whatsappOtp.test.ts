import SendOTPService from "@/services/Whatsapp/sendOTP.service";
import StudentRepository from "@/repository/Users/student.repository";

async function sendOTPTest(){
    const sendOTP = new SendOTPService("ankanmandal2001@gmail.com","7047718419",new StudentRepository());
    const response = await sendOTP.sendOTP();
    console.log(response);
}

sendOTPTest();