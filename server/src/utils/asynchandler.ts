import {Request,Response,NextFunction} from "express"
import {TasyncHandler} from "@/Types/Utils.Types"

const asyncHandler=(reqHandler:TasyncHandler)=>{
    return (req:Request,res:Response,next:NextFunction)=>{
        Promise.resolve(reqHandler(req,res,next)).catch(error=>next(error))
    }
}

export default asyncHandler;