import {Request,Response,NextFunction} from "express"
export type TasyncHandler = (req:Request,res:Response,next:NextFunction)=>Promise<Response>


