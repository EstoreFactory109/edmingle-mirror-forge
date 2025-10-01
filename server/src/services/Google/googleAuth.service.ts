import { env } from '@/config/configurations';
import { OAuth2Client } from 'google-auth-library'; 
import serviceResponse from '@/utils/serviceResponse';
import {AuthTokens} from '@/utils/tokens';
import logger from '@/utils/logger';
import GoogleAuthRepository from '@/repository/google/googleAuth.repository';


export class GoogleAuthService{
    private client: OAuth2Client;

    constructor() {
        if (!env.googleClientID) {
            throw new Error('Google Client ID is not configured. Please set GOOGLE_CLIENT_ID environment variable.');
        }
        this.client = new OAuth2Client(env.googleClientID);
    }

    async verifyGoogleToken(token: string) {
        try {
            const ticket = await this.client.verifyIdToken({
                idToken: token,
                audience: env.googleClientID,
            });
            const payload = ticket.getPayload();
            return payload;
        } catch (error) {
            console.error('Error verifying Google token:', error);
            throw new Error('Invalid Google token');
        }
    }

    async signUpWithGoogle(token: string) {
        const payload = await this.verifyGoogleToken(token);
        const response = await GoogleAuthRepository.createUser(payload);
        if(!response?.success){
            logger.error(response?.message);
            return new serviceResponse<null>(false, 400, response?.message, null);
        }
        const accessToken = new AuthTokens({userId:response?.data?._id,email:response?.data?.email}).generateAccessToken();
        if(!accessToken){
            logger.error("Token could not be generated");
            return new serviceResponse<null>(false, 401, "Token could not be generated", null);
        }

        response.data.accessToken = accessToken;
        return new serviceResponse<any>(true, 201, "User created successfully", response.data);

    }

    async loginWithGoogle(token: string) {
        const payload = await this.verifyGoogleToken(token);
      
        if(!payload || !payload.email || !payload.sub){
            logger.error("Invalid Google token or missing required fields");
            return new serviceResponse<null>(false, 401, "Invalid Google token or missing required fields", null);
        }
        const response = await GoogleAuthRepository.verifyUser(payload.email, payload.sub);
        if(!response?.success){
            logger.error(response?.message);
            return new serviceResponse<null>(false, 400, response?.message, null);
        }
        const accessToken = new AuthTokens({userId:response?.data?._id,email:response?.data?.email}).generateAccessToken();
        if(!accessToken){
            logger.error("Token could not be generated");
            return new serviceResponse<null>(false, 401, "Token could not be generated", null);
        }

        response.data.accessToken = accessToken;
      
        return new serviceResponse<any>(true, 200, "User logged in successfully", response.data);


    }
}