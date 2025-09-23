import { Request } from "express";

declare global {
  namespace Express {
    interface Request {
      User?: {
        userId: string;
        email: string;
      };
    }
  }
}
