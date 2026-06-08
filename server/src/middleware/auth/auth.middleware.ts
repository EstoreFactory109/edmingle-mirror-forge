import { Request, Response, NextFunction } from "express";
import asyncError from "@/utils/asyncError";
import asyncResponse from "@/utils/asyncResponse";
import logger from "@/utils/logger";
import {AuthTokens, TokenPayload} from "@/utils/tokens";
import User from "@/models/Profile/profile.model";


const authenticate = async(req:Request,res:Response,next:NextFunction)=>{
    // Gather all candidate tokens. We accept both the cookie and the
    // Authorization header, then verify each one and use the first that is
    // valid. This prevents a stale/invalid `accessToken` cookie from
    // shadowing a valid Bearer token (the common cause of intermittent
    // "Invalid or expired token" errors during payment).
    const candidateTokens: string[] = [];

    if (req.cookies?.accessToken) {
        candidateTokens.push(req.cookies.accessToken);
    }

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
        candidateTokens.push(authHeader.substring(7)); // Remove 'Bearer ' prefix
    }

    if(candidateTokens.length === 0){
        logger.error(`Token not found for ${req.method} ${req.url} - checked cookies and Authorization header`);
        return res.status(401).json(new asyncError(401,"Authentication required - no token provided",[]));
    }

    try {
        let verifiedToken: TokenPayload | false = false;
        for (const candidate of candidateTokens) {
            const result = new AuthTokens(undefined, candidate).verifyAccessToken();
            if (result) {
                verifiedToken = result;
                break;
            }
        }

        if(!verifiedToken){
            logger.error("Invalid or expired token");
            return res.status(401).json(new asyncError(401,"Invalid or expired token",[]));
        }

        // Fetch user role from database
        const user = await User.findById(verifiedToken.userId).select('role');
        if (!user) {
            logger.error("User not found in database");
            return res.status(401).json(new asyncError(401,"User not found",[]));
        }

        req.User = {
            userId: verifiedToken.userId,
            email: verifiedToken.email,
            role: user.role
        };
        next();
    } catch (error) {
        logger.error("Token verification error: " + error);
        return res.status(401).json(new asyncError(401,"Invalid or expired token",[]));
    }
}

export default authenticate;