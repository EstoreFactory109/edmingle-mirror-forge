import { Router } from "express";

const router = Router();

import path from "path";
const repoRoot = process.cwd();
const clientDistPath = path.join(repoRoot, "client", "dist");

// Serve the main SPA for the root route
router.get("/", (req, res) => {
    res.sendFile(path.join(clientDistPath, "index.html"));
});

// Catch-all route for SPA - serves index.html for any route that doesn't match API routes
// This handles all client-side routes like /login, /dashboard, /student/profile, etc.
router.get("*", (req, res) => {
    res.sendFile(path.join(clientDistPath, "index.html"));
});

export default router;