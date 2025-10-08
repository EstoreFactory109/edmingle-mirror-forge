import { Request, Response, NextFunction } from "express";
import asyncError from "@/utils/asyncError";
import asyncResponse from "@/utils/asyncResponse";
import logger from "@/utils/logger";
import "@/Types/requests.d.ts";
import {AuthTokens} from "@/utils/tokens";


const authenticate = async(req:Request,res:Response,next:NextFunction)=>{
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
        logger.error(`Token not found for ${req.method} ${req.url} - checked cookies and Authorization header`);
        return res.status(401).json(new asyncError(401,"Authentication required - no token provided",[]));
    }

    const authTokens = new AuthTokens(undefined,token);
    const verifiedToken = authTokens.verifyAccessToken();

    if(!verifiedToken){
        logger.error("Invalid or expired token");
        return res.status(401).json(new asyncError(401,"Invalid or expired token",[]));
    }

    req.User = verifiedToken as {userId:string,email:string};
    next();
}

export default authenticate;