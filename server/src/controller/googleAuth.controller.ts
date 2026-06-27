import { Request, Response } from "express";
import {GoogleAuthService} from "@/services/Google/googleAuth.service";
import logger from "@/utils/logger";
import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";

class GoogleAuthController{
    private googleAuthService = new GoogleAuthService();

    signupWithGoogle = asyncHandler(async (req: Request, res: Response) => {
        
            const token = req.body.token;
            const response = await this.googleAuthService.signUpWithGoogle(token);
           
            if(!response?.success){
                logger.error(response?.message);
                return res.status(response.status).json(new asyncError(response.status,response.message,[]));
            }
            // HTTPS-only in production (same-origin deploy), plain on localhost.
            // sameSite 'lax' is correct for the same-origin frontend+API setup.
            const options = {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax' as const,
                // 30 days — match the JWT's 30d lifetime so this isn't a session
                // cookie that expires before the token does.
                maxAge: 30 * 24 * 60 * 60 * 1000
            }
            response.data.success = true;
            return res.status(response.status)
            .cookie("accessToken",response.data.accessToken,options)
            .json(new asyncResponse(response.status,response.message,response.data));

    });

    loginWithGoogle = asyncHandler(async (req: Request, res: Response) => {
        const token = req.body.token;
        const response = await this.googleAuthService.loginWithGoogle(token);
        if(!response?.success){
            logger.error(response?.message);
            return res.status(response.status).json(new asyncError(response.status,response.message,[]));
        }
        const options = {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax' as const,
            // 30 days — match the JWT's 30d lifetime so this isn't a session
            // cookie that expires before the token does.
            maxAge: 30 * 24 * 60 * 60 * 1000
        }
        response.data.success = true;
        return res.status(response.status)
        .cookie("accessToken",response.data.accessToken,options)
        .json(new asyncResponse(response.status,response.message,response.data));
    });
}

export default new GoogleAuthController();