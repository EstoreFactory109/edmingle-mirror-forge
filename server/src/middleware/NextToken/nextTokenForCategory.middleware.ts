import { Request, Response, NextFunction } from "express";
import "@/Types/requests.d";
import { NextTokens } from "@/utils/tokens";

const nextTokenMiddlewareForCategory = async(req:Request,res:Response,next:NextFunction)=>{
    const token = req.cookies?.nextTokenForCategory;

    if(!token){
        req.nextTokenForCategory = undefined;
        next();
        return;
    }
    const nextTokens = new NextTokens(undefined,token);
    const verifiedToken = nextTokens.verifyNextToken();
    if(!verifiedToken){
        req.nextTokenForCategory = undefined;
        next();
        return;
    }
    req.nextTokenForCategory = verifiedToken as {index:string};
    next();
}

export default nextTokenMiddlewareForCategory;
