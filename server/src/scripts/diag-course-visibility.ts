/**
 * READ-ONLY diagnostic: lists every course with its publish/hidden flags,
 * so we can see which ones are excluded from the public /course/all-course
 * catalogue (which requires is_published: true AND hidden !== true).
 * Performs NO writes.
 *
 * Usage:
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/diag-course-visibility.ts
 */
import mongoose from "mongoose";
import { env } from "@/config/configurations";
import Course from "@/models/Courses/course.model";
import "@/models/Courses/categories.model";

async function main() {
    await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);

    const courses = await Course.find({})
        .select("title is_published hidden hidden_from category")
        .populate("category", "name")
        .sort({ _id: -1 })
        .lean();

    const visiblePublicly = (c: any) => c.is_published === true && c.hidden !== true;

    console.log(`\nTotal courses in DB: ${courses.length}\n`);

    for (const c of courses) {
        const status = visiblePublicly(c) ? "PUBLIC" : "HIDDEN FROM PUBLIC PAGE";
        const reason = visiblePublicly(c)
            ? ""
            : ` (is_published=${c.is_published ?? "unset"}, hidden=${c.hidden ?? "unset"}${c.hidden ? `, hidden_from=${c.hidden_from ?? "unset"}` : ""})`;
        const cat = (c as any).category?.name ? ` [${(c as any).category.name}]` : "";
        console.log(`- ${status.padEnd(24)} ${c.title}${cat}${reason}`);
    }

    const publicCount = courses.filter(visiblePublicly).length;
    console.log(`\nPublicly visible: ${publicCount} / ${courses.length}\n`);

    await mongoose.disconnect();
    process.exit(0);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
