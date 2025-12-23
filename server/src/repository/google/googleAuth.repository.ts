import Profile from "@/models/Profile/profile.model";
import serviceResponse from "@/utils/serviceResponse";
import { v4 as uuidv4 } from 'uuid';

class GoogleAuthRepository{
    createUser = async (payload:any) => {
        
        const profile = await Profile.findOne({ email: payload?.email }).select("email");
        if(profile){
            return new serviceResponse<null>(false, 400, "User already exists", null);
        }
        
        const newProfile = await Profile.create({
            first_name: payload?.given_name,
            last_name: payload?.family_name,
            email: payload?.email,
            phone: uuidv4(),
            googleId: payload?.sub,
            role: "student",
            status: "Not-Enrolled",
            pregnancy_stage: "Trying to Conceive", // Default value for Google signup
            verified: true, // Google verified their email, so they are verified
        });
        return new serviceResponse<any>(true, 201, "User created successfully", newProfile);
    }

    verifyUser = async (email:string,googleId:string) => {
        const profile = await Profile.findOne({ email: email, googleId: googleId });
        if(!profile){
            return new serviceResponse<null>(false, 404, "User not found", null);
        }
        return new serviceResponse<any>(true, 200, "User verified successfully", profile);
    }
}

export default new GoogleAuthRepository();