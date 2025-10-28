import { Request, Response, NextFunction } from "express";
import asyncError from "@/utils/asyncError";
import asyncResponse from "@/utils/asyncResponse";
import logger from "@/utils/logger";
import {AuthTokens} from "@/utils/tokens";
import User from "@/models/Profile/profile.model";


const authenticate = async(req:Request,res:Response,next:NextFunction)=>{
    console.log('=== AUTH MIDDLEWARE DEBUG ===');
    console.log(`Auth middleware called for ${req.method} ${req.url}`);
    console.log('Request cookies:', req.cookies);
    console.log('Request headers:', req.headers);
    
    // Check for token in cookies first (preferred method)
    let token = req.cookies?.accessToken;
    console.log('Token from cookies:', token);
    
    // If no cookie token, check Authorization header (Bearer token)
    if (!token) {
        const authHeader = req.headers.authorization;
        console.log('Authorization header:', authHeader);
        if (authHeader && authHeader.startsWith('Bearer ')) {
            token = authHeader.substring(7); // Remove 'Bearer ' prefix
            console.log('Token from Authorization header:', token);
        }
    }
    
    if(!token){
        console.log('No token found - authentication failed');
        logger.error(`Token not found for ${req.method} ${req.url} - checked cookies and Authorization header`);
        return res.status(401).json(new asyncError(401,"Authentication required - no token provided",[]));
    }

    console.log('Token found, verifying...');
    console.log('Token value:', token);
    
    try {
        const authTokens = new AuthTokens(undefined,token);
        const verifiedToken = authTokens.verifyAccessToken();
        console.log('Verified token:', verifiedToken);

        if(!verifiedToken){
            console.log('Token verification failed');
            console.log('Token verification error details:', verifiedToken);
            logger.error("Invalid or expired token");
            return res.status(401).json(new asyncError(401,"Invalid or expired token",[]));
        }

        // Fetch user role from database
        const user = await User.findById(verifiedToken.userId).select('role');
        if (!user) {
            console.log('User not found in database');
            logger.error("User not found in database");
            return res.status(401).json(new asyncError(401,"User not found",[]));
        }

        req.User = {
            userId: verifiedToken.userId,
            email: verifiedToken.email,
            role: user.role
        };
        console.log('Authentication successful, user:', req.User);
        console.log('=== AUTH MIDDLEWARE DEBUG END ===');
        next();
    } catch (error) {
        console.log('Token verification threw an exception:', error);
        logger.error("Token verification error: " + error);
        return res.status(401).json(new asyncError(401,"Invalid or expired token",[]));
    }
}

export default authenticate;