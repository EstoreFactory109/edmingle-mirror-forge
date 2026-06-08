import { Request, Response, NextFunction } from "express";
import asyncError from "@/utils/asyncError";
import asyncResponse from "@/utils/asyncResponse";
import logger from "@/utils/logger";
import {AuthTokens, TokenPayload} from "@/utils/tokens";
import User from "@/models/Profile/profile.model";

/**
 * Optional authentication middleware for course routes
 * - If token is provided and valid, sets req.User with user info
 * - If no token or invalid token, sets req.User to null
 * - Always calls next() to continue processing
 */
const optionalAuthenticate = async(req:Request,res:Response,next:NextFunction)=>{
    // Accept both the cookie and the Authorization header, then verify each
    // and use the first valid one. This keeps a stale/invalid cookie from
    // shadowing a valid Bearer token.
    const candidateTokens: string[] = [];

    if (req.cookies?.accessToken) {
        candidateTokens.push(req.cookies.accessToken);
    }

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
        candidateTokens.push(authHeader.substring(7)); // Remove 'Bearer ' prefix
    }

    if(candidateTokens.length === 0){
        req.User = null;
        next();
        return;
    }

    let verifiedToken: TokenPayload | false = false;
    for (const candidate of candidateTokens) {
        const result = new AuthTokens(undefined, candidate).verifyAccessToken();
        if (result) {
            verifiedToken = result;
            break;
        }
    }

    if(!verifiedToken){
        req.User = null;
        next();
        return;
    }

    // Fetch user role from database
    const user = await User.findById(verifiedToken.userId).select('role');
    if (!user) {
        req.User = null;
        next();
        return;
    }

    req.User = {
        userId: verifiedToken.userId,
        email: verifiedToken.email,
        role: user.role
    };
    next();
}

export default optionalAuthenticate;
