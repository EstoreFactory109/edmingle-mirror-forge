/**
 * Seeds (or removes) a HIDDEN course used only by the E2E purchase test.
 *
 * The course is created with `hidden: true`, so the public/student course
 * listing (which filters `{ is_published: true, hidden: { $ne: true } }`) never
 * shows it, and `getCourseById` gates hidden courses to admins/enrolled users —
 * so real users can neither see nor open it. The purchase E2E targets it
 * directly by id via the API, which has no hidden/published gate.
 *
 * Usage (from project root):
 *   # Create (idempotent) and print the ids to put in e2e/.env.e2e / CI secrets
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/seed-e2e-test-course.ts
 *
 *   # Remove the test course + its pricing plans (+ test enrollments/payments)
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/seed-e2e-test-course.ts --teardown
 */
import 'dotenv/config';
import { appendFileSync } from 'fs';
import { connect, disconnect } from 'mongoose';
import { env } from '@/config/configurations';
import Course from '@/models/Courses/course.model';
import PricingPlan from '@/models/Payments/pricing_plans.model';
import Enrollment from '@/models/EnrollmentAndStudentManagement/enrollments.model';
import Payment from '@/models/Payments/payments.model';
import logger from '@/utils/logger';

// Stable marker so re-runs never create duplicates.
const MARKER_TITLE = 'E2E TEST COURSE — automated, hidden (do not use)';
const TEST_PRICE = 1; // ₹1, minimal
const teardown = process.argv.includes('--teardown');

async function main() {
    if (!env.mongoUri || !env.mongoDbName) {
        logger.error('Mongo URI / DB name not set');
        process.exit(1);
    }
    await connect(`${env.mongoUri}/${env.mongoDbName}`);

    const existing = await Course.findOne({ title: MARKER_TITLE });

    if (teardown) {
        if (!existing) {
            logger.info('No E2E test course found — nothing to remove.');
        } else {
            const courseId = existing._id;
            // Only the test course's own enrollments/payments — scoped, never a blanket delete.
            const enrollments = await Enrollment.find({ course_id: courseId }).select('_id');
            const enrollmentIds = enrollments.map((e: any) => e._id);
            const payRes = await Payment.deleteMany({ enrollment_id: { $in: enrollmentIds } });
            await Enrollment.deleteMany({ course_id: courseId });
            await PricingPlan.deleteMany({ course_id: courseId });
            await Course.deleteOne({ _id: courseId });
            logger.info(`Removed E2E test course ${courseId}, its pricing plans, ${enrollmentIds.length} enrollment(s), and ${payRes.deletedCount} payment(s).`);
        }
        await disconnect();
        return;
    }

    let course = existing;
    if (!course) {
        course = await Course.create({
            title: MARKER_TITLE,
            description: 'Automated end-to-end purchase test course. Hidden from all users.',
            duration_hours: 1,
            types: 'video',
            is_published: true,   // "purchasable", but...
            hidden: true,         // ...never listed and gated by getCourseById
            free_trial: false,
            price: [{ duration: 1, durationType: 'monthly', amount: TEST_PRICE }],
        });
        logger.info(`Created hidden E2E test course: ${course._id}`);
    } else {
        // Keep it correctly hidden in case it was toggled.
        if (existing!.hidden !== true) {
            await Course.updateOne({ _id: course._id }, { $set: { hidden: true } });
            logger.info('Re-hid existing E2E test course.');
        }
        logger.info(`Reusing existing E2E test course: ${course._id}`);
    }

    let plan = await PricingPlan.findOne({ course_id: course._id });
    if (!plan) {
        plan = await PricingPlan.create({
            course_id: course._id,
            name: 'E2E Test Plan',
            price: TEST_PRICE,
            currency: 'INR',
            is_active: true,
            expiry_duration: '1',
            expiry_unit: 'months',
            type: 'one-time',
        });
        logger.info(`Created pricing plan: ${plan._id}`);
    } else {
        logger.info(`Reusing pricing plan: ${plan._id}`);
    }

    console.log('\n================ E2E TEST COURSE ================');
    console.log(`E2E_TEST_COURSE_ID=${course._id}`);
    console.log(`E2E_PRICING_PLAN_ID=${plan._id}`);
    console.log(`E2E_TEST_AMOUNT=${TEST_PRICE}`);
    console.log('================================================\n');
    console.log('Add these to e2e/.env.e2e (local) and/or GitHub secrets, then set E2E_FULL=1.');

    // In GitHub Actions, export the ids so later steps (the Playwright run) pick them up.
    if (process.env.GITHUB_ENV) {
        appendFileSync(
            process.env.GITHUB_ENV,
            `E2E_TEST_COURSE_ID=${course._id}\nE2E_PRICING_PLAN_ID=${plan._id}\nE2E_TEST_AMOUNT=${TEST_PRICE}\n`
        );
        logger.info('Exported E2E course ids to GITHUB_ENV.');
    }

    await disconnect();
}

main().catch(async (err) => {
    logger.error(`seed-e2e-test-course failed: ${err?.message || err}`);
    try { await disconnect(); } catch {}
    process.exit(1);
});
