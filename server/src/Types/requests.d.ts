import { Request } from "express";

declare global {
  namespace Express {
    interface Request {
      User?: {
        userId: string;
        email: string;
        role: string;
      } | null;
      nextTokenForCourse?:{
        index:string;
      };
      nextTokenForCategory?:{
        index:string;
      };
      nextTokenForTrainer?:{
        index:string;
      };
      nextTokenForStudent?:{
        index:string;
      };
      nextTokenForUsers?:{
        index:string;
      };
    }
  }
}
