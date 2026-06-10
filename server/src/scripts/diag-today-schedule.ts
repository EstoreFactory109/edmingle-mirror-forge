/**
 * READ-ONLY diagnostic: explains why a batch's schedule does/doesn't appear
 * on the "Today's Classes" page. Performs NO writes.
 *
 * Usage:
 *   pnpm diag:today -- "temp batch"
 */
import mongoose from "mongoose";
import { env } from "@/config/configurations";
import Batch from "@/models/Courses/batches.model";
import BatchSchedule from "@/models/Courses/batch_schedules";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function toDateOnly(d: any): Date {
    if (typeof d === "string") {
        const [y, m, day] = d.split("-").map(Number);
        return new Date(y, m - 1, day);
    }
    const dt = new Date(d);
    dt.setHours(0, 0, 0, 0);
    return dt;
}

async function main() {
    const title = process.argv.slice(2).filter((a) => a !== "--").join(" ").trim();
    if (!title) {
        console.error('❌ Pass a batch title, e.g.  pnpm diag:today -- "temp batch"');
        process.exit(1);
    }

    await mongoose.connect(`${env.mongoUri}/${env.mongoDbName}`);

    const now = new Date();
    const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const currentDayOfWeek = now.getDay();
    console.log(`\nServer now: ${now.toString()}`);
    console.log(`Server today (date only): ${todayDate.toDateString()}`);
    console.log(`Server weekday: ${currentDayOfWeek} (${DAYS[currentDayOfWeek]})\n`);

    const batches = await Batch.find({ title: new RegExp(`^${title}$`, "i") }).lean();
    if (!batches.length) {
        console.log(`No batch found with title "${title}". (Check exact spelling.)`);
        await mongoose.disconnect();
        process.exit(0);
    }

    for (const batch of batches) {
        console.log("============================================================");
        console.log(`Batch: ${batch.title}   _id=${batch._id}`);
        console.log(`  start_date: ${JSON.stringify(batch.start_date)}`);
        console.log(`  end_date:   ${JSON.stringify(batch.end_date)}`);

        const startD = toDateOnly(batch.start_date);
        const endD = toDateOnly(batch.end_date);
        const isActive = todayDate >= startD && todayDate <= endD;
        console.log(`  → active today? ${isActive}  (today ${todayDate.toDateString()} within ${startD.toDateString()} … ${endD.toDateString()})`);

        const schedules = await BatchSchedule.find({ batch_id: batch._id }).lean();
        console.log(`  schedules in DB: ${schedules.length}`);
        for (const s of schedules) {
            const dayMatch = s.day_of_week === currentDayOfWeek;
            console.log(
                `    • day_of_week=${s.day_of_week} (${DAYS[s.day_of_week]})  ${s.start_time}-${s.end_time}` +
                `   weekday-matches-today? ${dayMatch}` +
                `   → SHOWS TODAY? ${dayMatch && isActive}`
            );
        }
        if (!schedules.length) {
            console.log("    (no schedule rows — the schedule was not persisted)");
        }
    }
    console.log("============================================================\n");

    await mongoose.disconnect();
    process.exit(0);
}

main().catch(async (e) => {
    console.error("Diagnostic error:", e?.message || e);
    try { await mongoose.disconnect(); } catch {}
    process.exit(1);
});
