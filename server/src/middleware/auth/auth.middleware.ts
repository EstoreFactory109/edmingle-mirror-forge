import { Request, Response, NextFunction } from "express";
import asyncError from "@/utils/asyncError";
import asyncResponse from "@/utils/asyncResponse";
import logger from "@/utils/logger";
import "@/Types/requests.d";
import {AuthTokens} from "@/utils/tokens";


const authenticate = async(req:Request,res:Response,next:NextFunction)=>{
    const token = req.cookies?.accessToken;
    if(!token){
        logger.error("Token not found");
        return res.status(401).json(new asyncError(401,"Token not found",[]));
    }

    const authTokens = new AuthTokens(undefined,token);

    const verifiedToken = authTokens.verifyAccessToken();

    if(!verifiedToken){
        logger.error("Invalid token");
        return res.status(401).json(new asyncError(401,"Invalid token",[]));
    }

    req.User = verifiedToken as {userId:string,email:string};
    next();
}

export default authenticate;