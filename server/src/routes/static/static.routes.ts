import { Router } from "express";

const router = Router();

import path from "path";

// Handle path resolution for both local and Vercel environments
const __dirname = process.env.NODE_ENV === 'production' 
  ? path.resolve(process.cwd(), 'public')
  : path.resolve();

// Serve the main SPA for the root route
router.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

// Catch-all route for SPA - serves index.html for any route that doesn't match API routes
// This handles all client-side routes like /login, /dashboard, /student/profile, etc.
router.get("*", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

export default router;