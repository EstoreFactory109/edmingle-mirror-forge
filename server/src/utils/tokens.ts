import jwt, { JwtPayload } from "jsonwebtoken";
import { env } from "@/config/configurations";
import logger from "@/utils/logger";

// Token payload interface
export interface TokenPayload extends JwtPayload {
    userId: string;
    email: string;
    // Present only on admin "login as user" (impersonation) tokens:
    imp?: boolean; // marks the token as an impersonation session
    act?: string;  // "actor": the admin userId who started the impersonation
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
        // Give tokens a finite lifetime so a leaked token can't be used forever.
        // 30 days is generous enough not to disrupt active users. Tokens issued
        // before this change have no expiry and remain valid until re-login.
        return jwt.sign(this.tokenCred,env.jwtSecret as string,{ expiresIn: '30d' })
    }

    // Mint a short-lived token that lets an admin act as another user for debugging.
    // It carries the same {userId,email} as a normal session (so the middleware grants
    // the target user's role from the DB), plus `imp`/`act` claims so the session is
    // identifiable and the "exit" path can restore the original admin. Intentionally
    // short-lived: impersonation is for support/debugging, not extended use.
    generateImpersonationToken = (actorAdminId: string)=>{
        if(!this.tokenCred.userId || !this.tokenCred.email){
            logger.error("Token credentials are required for impersonation");
            return false;
        }
        if(!actorAdminId){
            logger.error("Actor admin id is required for impersonation");
            return false;
        }
        return jwt.sign(
            { ...this.tokenCred, imp: true, act: actorAdminId },
            env.jwtSecret as string,
            { expiresIn: '30m' }
        )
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
