import asyncHandler from "@/utils/asynchandler";
import asyncResponse from "@/utils/asyncResponse";
import asyncError from "@/utils/asyncError";
import { Request, Response } from "express";
import logger from "@/utils/logger";
import "@/Types/requests.d";
import {
    getAllAutomationSettings,
    setAutomationEnabled,
    isValidAutomationKey
} from "@/services/AutomationControl/automationControl.service";

class AutomationControlController {
    // Admin-only: list every scheduled automation with its current on/off state.
    getAutomationSettings = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        if (req.User?.role !== "admin") {
            logger.error("Non-admin attempted to access automation settings");
            return res.status(403).json(new asyncError(403, "Admin access required", []));
        }

        const settings = await getAllAutomationSettings();
        return res
            .status(200)
            .json(new asyncResponse(200, "Automation settings fetched successfully", { settings }));
    });

    // Admin-only: turn a single automation on or off.
    updateAutomationSetting = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        if (req.User?.role !== "admin") {
            logger.error("Non-admin attempted to update automation settings");
            return res.status(403).json(new asyncError(403, "Admin access required", []));
        }

        const { key, enabled } = req.body || {};

        if (typeof key !== "string" || !isValidAutomationKey(key)) {
            return res.status(400).json(new asyncError(400, "Invalid or unknown automation key", []));
        }
        if (typeof enabled !== "boolean") {
            return res.status(400).json(new asyncError(400, "'enabled' must be a boolean", []));
        }

        await setAutomationEnabled(key, enabled, req.User?.email || null);

        const settings = await getAllAutomationSettings();
        return res
            .status(200)
            .json(new asyncResponse(200, "Automation setting updated successfully", { settings }));
    });
}

export default new AutomationControlController();
