import { Request, Response, NextFunction } from "express";
import asyncError from "@/utils/asyncError";

import logger from "@/utils/logger";
import "@/Types/requests.d";
import { NextTokens } from "@/utils/tokens";

const nextTokenMiddlewareForCourse = async(req:Request,res:Response,next:NextFunction)=>{
    const token = req.cookies?.nextTokenForCourse;
    if(!token){
        req.nextTokenForCourse = undefined;
        next();
        return;
    }
    const nextTokens = new NextTokens(undefined,token);
    const verifiedToken = nextTokens.verifyNextToken();
    if(!verifiedToken){
        req.nextTokenForCourse = undefined;
        next();
        return;
    }
    req.nextTokenForCourse = verifiedToken as {index:string};
    next();
}

export default nextTokenMiddlewareForCourse;