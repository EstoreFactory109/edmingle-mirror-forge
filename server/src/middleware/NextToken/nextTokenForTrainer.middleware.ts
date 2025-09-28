import { Request, Response, NextFunction } from "express";
import logger from "@/utils/logger";
import "@/Types/requests.d";
import { NextTokens } from "@/utils/tokens";

const nextTokenMiddlewareForTrainer = async(req:Request,res:Response,next:NextFunction)=>{
    const token = req.query.nextToken as string;
    if(!token){
        req.nextTokenForTrainer = undefined;
        next();
        return;
    }
    const nextTokens = new NextTokens(undefined,token);
    const verifiedToken = nextTokens.verifyNextToken();
    if(!verifiedToken){
        req.nextTokenForTrainer = undefined;
        next();
        return;
    }
    req.nextTokenForTrainer = verifiedToken as {index:string};
    next();
}

export default nextTokenMiddlewareForTrainer;
