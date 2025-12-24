import jwt, { JwtPayload } from "jsonwebtoken";
import { env } from "@/config/configurations";
import logger from "@/utils/logger";

// Token payload interface
export interface TokenPayload extends JwtPayload {
    userId: string;
    email: string;
}

export class AuthTokens{
    private tokenCred: {
        userId?:string,
        email?:string
    };

    private token?:string;

    constructor(tokenCred?:{userId?:string,email?:string},token?:string){
        this.tokenCred = tokenCred || {};
        this.token = token;
    }

    generateAccessToken = ()=>{
        if(!this.tokenCred.userId && !this.tokenCred.email){
            logger.error("Token credentials are required");
            return false;
        }
        return jwt.sign(this.tokenCred,env.jwtSecret as string)
    }

    verifyAccessToken = (): TokenPayload | false =>{
        if(!this.token){
            logger.error("Token is required");
            return false;
        }
        try {
            const decoded = jwt.verify(this.token as string, env.jwtSecret as string) as TokenPayload;
            return decoded;
        } catch (error) {
            logger.error("Token verification failed");
            return false;
        }
    }
}

export class NextTokens{
   private indexId?:string;
   private token?:string;

   constructor(indexId?:string,token?:string){
        this.indexId = indexId || undefined;
        this.token = token || undefined;
   }

   generateNextToken = ()=>{
    if(!this.indexId){
        logger.error("Index is required");
        return false;
    }
    return jwt.sign({index:this.indexId},env.jwtNextTokenSecret as string)
   }

   verifyNextToken = ()=>{
    if(!this.token){
        logger.error("Token is required");
        return false;
    }
    return jwt.verify(this.token as string,env.jwtNextTokenSecret as string)
   }
}
