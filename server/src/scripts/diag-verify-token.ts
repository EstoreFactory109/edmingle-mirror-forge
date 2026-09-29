/**
 * READ-ONLY diagnostic: verifies a real browser access token exactly the way
 * optionalAuthenticate does (signature + expiry via jwt, then re-fetches role
 * from the DB by the decoded userId), and then runs the same course query the
 * /course/all-course endpoint would run for that token. Performs NO writes.
 *
 * Usage:
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/diag-verify-token.ts <path-to-token-file>
 */
import fs from "fs";
import mongoose from "mongoose";
import { env } from "@/config/configurations";
import { AuthTokens } from "@/utils/tokens";
import User from "@/models/Profile/profile.model";
import CourseRepository from "@/repository/Course/course.repository";

async function main() {
    const tokenPath = process.argv[2];
    if (!tokenPath) {
        console.error("Usage: tsx diag-verify-token.ts <path-to-token-file>");
        process.exit(1);
    }
    const token = fs.readFileSync(tokenPath, "utf-8").trim();

    await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);

    const verified = new AuthTokens(undefined, token).verifyAccessToken();
    if (!verified) {
        console.log("Token verification FAILED (bad signature or expired) — middleware would treat this as anonymous.");
        await mongoose.disconnect();
        process.exit(0);
    }
    console.log("Token verified OK. Decoded payload:", { userId: verified.userId, email: verified.email, exp: verified.exp, expDate: new Date((verified.exp || 0) * 1000).toISOString() });

    const user = await User.findById(verified.userId).select("email role").lean();
    if (!user) {
        console.log(`No DB user found for userId ${verified.userId} — middleware would treat this as anonymous.`);
        await mongoose.disconnect();
        process.exit(0);
    }
    console.log("DB user resolved by middleware:", user);

    const repo = new CourseRepository();
    const result = await repo.getAllCourses(undefined, verified.userId);
    console.log(`getAllCourses() with this exact token's identity returned: ${result?.data?.courses?.length ?? "N/A"} courses (first page)`);

    await mongoose.disconnect();
    process.exit(0);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
