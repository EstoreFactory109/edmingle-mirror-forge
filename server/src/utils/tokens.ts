import jwt from "jsonwebtoken";
import { env } from "@/config/configurations";

export class AuthTokens{
    private tokenCred: {
        userId:string,
        email:string
    };

    constructor(tokenCred:{userId:string,email:string}){
        this.tokenCred = tokenCred;
    }

    generateAccessToken = ()=>{
        return jwt.sign(this.tokenCred,env.jwtSecret as string)
    }

    verifyAccessToken = (token:string)=>{
        return jwt.verify(token,env.jwtSecret as string)
    }
}
