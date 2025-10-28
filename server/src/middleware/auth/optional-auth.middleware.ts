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
    console.log('=== OPTIONAL AUTH MIDDLEWARE DEBUG ===');
    console.log(`Optional auth middleware called for ${req.method} ${req.url}`);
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
        console.log('No token found - setting user to null and continuing');
        req.User = null;
        console.log('=== OPTIONAL AUTH MIDDLEWARE DEBUG END ===');
        next();
        return;
    }

    console.log('Token found, verifying...');
    const authTokens = new AuthTokens(undefined,token);
    const verifiedToken = authTokens.verifyAccessToken();
    console.log('Verified token:', verifiedToken);

    if(!verifiedToken){
        console.log('Token verification failed - setting user to null and continuing');
        req.User = null;
        console.log('=== OPTIONAL AUTH MIDDLEWARE DEBUG END ===');
        next();
        return;
    }

    // Fetch user role from database
    const user = await User.findById(verifiedToken.userId).select('role');
    if (!user) {
        console.log('User not found in database - setting user to null and continuing');
        req.User = null;
        console.log('=== OPTIONAL AUTH MIDDLEWARE DEBUG END ===');
        next();
        return;
    }

    req.User = {
        userId: verifiedToken.userId,
        email: verifiedToken.email,
        role: user.role
    };
    console.log('Authentication successful, user:', req.User);
    console.log('=== OPTIONAL AUTH MIDDLEWARE DEBUG END ===');
    next();
}

export default optionalAuthenticate;
