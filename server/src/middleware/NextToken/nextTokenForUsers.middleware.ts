import { Request, Response, NextFunction } from "express";
import asyncError from "@/utils/asyncError";
import logger from "@/utils/logger";
import "@/Types/requests.d";
import { NextTokens } from "@/utils/tokens";

const nextTokenMiddlewareForUsers = async(req:Request,res:Response,next:NextFunction)=>{
    const token = req.query.nextToken as string;
    if(!token){
        req.nextTokenForUsers = undefined;
        next();
        return;
    }
    const nextTokens = new NextTokens(undefined,token);
    const verifiedToken = nextTokens.verifyNextToken();
    if(!verifiedToken){
        req.nextTokenForUsers = undefined;
        next();
        return;
    }
    req.nextTokenForUsers = verifiedToken as {index:string};
    next();
}

export default nextTokenMiddlewareForUsers;
