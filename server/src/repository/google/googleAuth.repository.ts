import Profile from "@/models/Profile/profile.model";
import serviceResponse from "@/utils/serviceResponse";
import { v4 as uuidv4 } from 'uuid';

class GoogleAuthRepository{
    createUser = async (payload:any) => {

        const existing = await Profile.findOne({ email: payload?.email });
        if (existing) {
            // An account already uses this email. Instead of locking the user
            // out, link/confirm the Google identity:
            //  - no googleId yet   -> this was an email/password account; attach
            //    googleId so the user can use Google going forward.
            //  - same googleId     -> returning Google user clicked "sign up";
            //    treat as success (idempotent).
            //  - different googleId -> genuine conflict, reject.
            if (existing.googleId && existing.googleId !== payload?.sub) {
                return new serviceResponse<null>(false, 409, "An account with this email already exists. Please log in instead.", null);
            }
            if (!existing.googleId) {
                existing.googleId = payload?.sub;
                if (!existing.verified) existing.verified = true;
                await existing.save();
            }
            return new serviceResponse<any>(true, 201, "User created successfully", existing);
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
        // Look up by email first so an account created via email/password (or any
        // account that hasn't linked Google yet) can still log in with Google.
        // We attach the googleId on first Google login.
        const profile = await Profile.findOne({ email: email });
        if(!profile){
            return new serviceResponse<null>(false, 404, "User not found. Please sign up first.", null);
        }
        if (profile.googleId && profile.googleId !== googleId) {
            return new serviceResponse<null>(false, 401, "This email is linked to a different Google account.", null);
        }
        if (!profile.googleId) {
            profile.googleId = googleId;
            if (!profile.verified) profile.verified = true;
            await profile.save();
        }
        return new serviceResponse<any>(true, 200, "User verified successfully", profile);
    }
}

export default new GoogleAuthRepository();