/**
 * Inspect pricing options for the user's Pregnancy course.
 * Run: pnpm tsx server/src/scripts/inspect-course-pricing.ts
 */
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env'), override: true });

import Course from '@/models/Courses/course.model';
import PricingPlan from '@/models/Payments/pricing_plans.model';

async function main() {
    await mongoose.connect(process.env.MONGODB_URI!, { dbName: process.env.DB_NAME });

    const courses = await Course.find({}).select('title price').limit(10).lean();
    console.log('=== Courses and their embedded price arrays ===\n');
    for (const c of courses) {
        console.log(`Course: "${c.title}"  (id=${c._id})`);
        if (Array.isArray((c as any).price) && (c as any).price.length > 0) {
            for (const p of (c as any).price) {
                console.log(`  - duration=${p.duration} ${p.durationType}  amount=₹${p.amount}`);
            }
        } else {
            console.log('  (no embedded pricing)');
        }

        const plans = await PricingPlan.find({ course_id: c._id, is_active: true }).lean();
        if (plans.length > 0) {
            console.log(`  PricingPlan documents (active): ${plans.length}`);
            for (const p of plans as any[]) {
                console.log(`    - name="${p.name}"  price=₹${p.price}  ${p.expiry_duration} ${p.expiry_unit}  type=${p.type || 'n/a'}`);
            }
        } else {
            console.log('  No active PricingPlan documents');
        }
        console.log();
    }
    await mongoose.disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });
