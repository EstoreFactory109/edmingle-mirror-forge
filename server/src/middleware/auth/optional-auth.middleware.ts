import { Request, Response, NextFunction } from "express";
import asyncError from "@/utils/asyncError";
import asyncResponse from "@/utils/asyncResponse";
import logger from "@/utils/logger";
import {AuthTokens} from "@/utils/tokens";
import User from "@/models/Profile/profile.model";

/**
 * Optional authentication middleware for course routes
 * - If token is provided and valid, sets req.User with user info
 * - If no token or invalid token, sets req.User to null
 * - Always calls next() to continue processing
 */
const optionalAuthenticate = async(req:Request,res:Response,next:NextFunction)=>{
    // Check for token in cookies first (preferred method)
    let token = req.cookies?.accessToken;

    // If no cookie token, check Authorization header (Bearer token)
    if (!token) {
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            token = authHeader.substring(7); // Remove 'Bearer ' prefix
        }
    }

    if(!token){
        req.User = null;
        next();
        return;
    }

    const authTokens = new AuthTokens(undefined,token);
    const verifiedToken = authTokens.verifyAccessToken();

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
