import { Request, Response, NextFunction } from "express";
import asyncError from "@/utils/asyncError";
import logger from "@/utils/logger";

// Gate a route to one or more roles. Must run AFTER `authenticate`, which
// populates req.User.role from the database.
const requireRole = (...allowedRoles: string[]) => {
    return (req: Request, res: Response, next: NextFunction) => {
        const role = req.User?.role;
        if (!role || !allowedRoles.includes(role)) {
            logger.error(`Access denied: role '${role ?? 'none'}' not permitted for ${req.method} ${req.url} (requires ${allowedRoles.join(', ')})`);
            return res.status(403).json(new asyncError(403, "You do not have permission to perform this action", []));
        }
        next();
    };
};

export default requireRole;
