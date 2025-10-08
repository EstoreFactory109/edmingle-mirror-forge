import { Router } from "express";

const router = Router();

import path from "path";

const __dirname = path.resolve();

// Serve the main SPA for the root route
router.get("/", (req, res) => {
    res.sendFile(path.join(__dirname,"public","index.html"));
});

// Catch-all route for SPA - serves index.html for any route that doesn't match API routes
// This handles all client-side routes like /login, /dashboard, /student/profile, etc.
router.get("*", (req, res) => {
    res.sendFile(path.join(__dirname,"public","index.html"));
});

export default router;