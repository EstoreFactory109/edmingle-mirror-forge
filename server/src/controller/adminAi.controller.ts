import { Request, Response } from "express";
import asyncHandler from "@/utils/asynchandler";
import asyncError from "@/utils/asyncError";
import asyncResponse from "@/utils/asyncResponse";
import adminAiService from "@/services/ai/adminAi.service";
import Course from "@/models/Courses/course.model";
import Profile from "@/models/Profile/profile.model";
import logger from "@/utils/logger";
import "@/Types/requests.d";

class AdminAIController {

    classifyQuestion = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userDetails = req.User;
        if (!userDetails || userDetails.role !== "admin") {
            return res.status(403).json(new asyncError(403, "Only admins can use the AI assistant.", []));
        }

        const { question } = req.body as { question?: string };
        if (!question || typeof question !== "string") {
            return res.status(400).json(new asyncError(400, "Question is required.", []));
        }

        const result = await adminAiService.classifyAdminQuestion(question);
        if (!result.success) {
            return res.status(result.status).json(new asyncError(result.status, result.message, []));
        }
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    ask = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userDetails = req.User;
        if (!userDetails || userDetails.role !== "admin") {
            return res.status(403).json(new asyncError(403, "Only admins can use the AI assistant.", []));
        }

        const { question } = req.body as { question?: string };
        if (!question || typeof question !== "string") {
            return res.status(400).json(new asyncError(400, "Question is required.", []));
        }

        const result = await adminAiService.askAdmin(question, userDetails.userId);
        if (!result.success) {
            return res.status(result.status).json(new asyncError(result.status, result.message, []));
        }
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    execute = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userDetails = req.User;
        if (!userDetails || userDetails.role !== "admin") {
            return res.status(403).json(new asyncError(403, "Only admins can use the AI assistant.", []));
        }

        const { actionId } = req.body as { actionId?: string };
        if (!actionId || typeof actionId !== "string") {
            return res.status(400).json(new asyncError(400, "actionId is required.", []));
        }

        const result = await adminAiService.executeAction(actionId, userDetails.userId);
        if (result.status === 300) {
            return res.status(200).json(new asyncResponse(200, result.message, result.data));
        }
        if (!result.success) {
            return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
        }
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    disambiguate = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userDetails = req.User;
        if (!userDetails || userDetails.role !== "admin") {
            return res.status(403).json(new asyncError(403, "Only admins can use the AI assistant.", []));
        }

        const { actionId, field, selectedId } = req.body as { actionId?: string; field?: string; selectedId?: string };
        if (!actionId || !field || !selectedId) {
            return res.status(400).json(new asyncError(400, "actionId, field, and selectedId are required.", []));
        }

        const result = await adminAiService.disambiguateAndExecute(actionId, userDetails.userId, field, selectedId);
        if (result.status === 300) {
            return res.status(200).json(new asyncResponse(200, result.message, result.data));
        }
        if (!result.success) {
            return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
        }
        return res.status(result.status).json(new asyncResponse(result.status, result.message, result.data));
    });

    search = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const userDetails = req.User;
        if (!userDetails || userDetails.role !== "admin") {
            return res.status(403).json(new asyncError(403, "Only admins can use the AI assistant.", []));
        }

        const entity = String(req.query.entity || "");
        const q = String(req.query.q || "").trim();

        if (entity === "course") {
            const filter: Record<string, unknown> = {};
            if (q) filter.title = { $regex: q, $options: "i" };
            const courses = await Course.find(filter)
                .select("title status duration")
                .sort({ createdAt: -1 })
                .limit(15)
                .lean();
            const results = courses.map((c: any) => ({
                id: c._id.toString(),
                label: c.title,
                meta: c.status || "",
            }));
            return res.status(200).json(new asyncResponse(200, "OK", { results }));
        }

        if (entity === "student") {
            const filter: Record<string, unknown> = { role: "student" };
            if (q) {
                filter.$or = [
                    { first_name: { $regex: q, $options: "i" } },
                    { last_name: { $regex: q, $options: "i" } },
                    { email: { $regex: q, $options: "i" } },
                ];
            }
            const students = await Profile.find(filter)
                .select("first_name last_name email")
                .sort({ createdAt: -1 })
                .limit(15)
                .lean();
            const results = students.map((s: any) => ({
                id: s._id.toString(),
                label: `${s.first_name} ${s.last_name}`,
                meta: s.email,
            }));
            return res.status(200).json(new asyncResponse(200, "OK", { results }));
        }

        return res.status(400).json(new asyncError(400, "Unsupported entity type. Use 'course' or 'student'.", []));
    });
}

export default new AdminAIController();
