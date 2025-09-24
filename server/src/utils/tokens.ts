import jwt from "jsonwebtoken";
import { env } from "@/config/configurations";
import logger from "@/utils/logger";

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

    verifyAccessToken = ()=>{
        if(!this.token){
            logger.error("Token is required");
            return false;
        }
        return jwt.verify(this.token as string,env.jwtSecret as string)
    }
}
