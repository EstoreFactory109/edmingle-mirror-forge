import { Request, Response } from "express";
import asyncHandler from "@/utils/asynchandler";
import asyncError from "@/utils/asyncError";
import asyncResponse from "@/utils/asyncResponse";
import AIService from "@/services/ai/ai.service";
import logger from "@/utils/logger";

class AIController {
    private service = new AIService();

    classifyService = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { question } = req.body as { question?: string };

        if (!question || typeof question !== "string") {
            logger.error("Question is required for service classification");
            return res.status(400).json(new asyncError(400, "Question is required.", []));
        }

        const classifyResponse = await this.service.classifyStudentQuestion(question);
        if (!classifyResponse.success) {
            logger.error("Service classification failed");
            return res
                .status(classifyResponse.status)
                .json(new asyncError(classifyResponse.status, classifyResponse.message, []));
        }

        return res
            .status(classifyResponse.status)
            .json(new asyncResponse(classifyResponse.status, classifyResponse.message, classifyResponse.data));
    });

    askStudent = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const { phone, question } = req.body as { phone?: string; question?: string };

        if (!phone || typeof phone !== "string") {
            logger.error("Phone number is required");
            return res.status(400).json(new asyncError(400, "Phone number is required.", []));
        }

        if (!question || typeof question !== "string") {
            logger.error("Question is required");
            return res.status(400).json(new asyncError(400, "Question is required.", []));
        }

        const askResponse = await this.service.askStudent(phone, question);
        if (!askResponse.success) {
            return res
                .status(askResponse.status)
                .json(new asyncError(askResponse.status, askResponse.message, []));
        }

        return res
            .status(askResponse.status)
            .json(new asyncResponse(askResponse.status, askResponse.message, askResponse.data));
    });
}

export default new AIController();
