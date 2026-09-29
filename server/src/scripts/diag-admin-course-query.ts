/**
 * READ-ONLY diagnostic: calls the same repository method the /course/all-course
 * endpoint uses, with a given user's real _id, to check whether the server-side
 * admin bypass actually returns all courses for that account. Isolates a
 * backend logic bug from an auth-token/frontend-state bug. Performs NO writes.
 *
 * Usage:
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/diag-admin-course-query.ts <email>
 */
import mongoose from "mongoose";
import { env } from "@/config/configurations";
import User from "@/models/Profile/profile.model";
import CourseRepository from "@/repository/Course/course.repository";

async function main() {
    const email = process.argv[2];
    if (!email) {
        console.error("Usage: tsx diag-admin-course-query.ts <email>");
        process.exit(1);
    }

    await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);

    const user = await User.findOne({ email }).select("_id role").lean();
    if (!user) {
        console.log(`No user found with email: ${email}`);
        await mongoose.disconnect();
        process.exit(1);
    }
    console.log(`User: ${email}  _id=${user._id}  role=${user.role}`);

    const repo = new CourseRepository();
    const result = await repo.getAllCourses(undefined, user._id.toString());
    console.log(`getAllCourses() returned: ${result?.data?.courses?.length ?? "N/A"} courses`);
    console.log(`Response message: ${result?.message}`);

    await mongoose.disconnect();
    process.exit(0);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
