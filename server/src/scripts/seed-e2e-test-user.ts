/**
 * Seeds a verified student account for the E2E login/purchase tests.
 *
 * Idempotent and safe:
 *   - If the account already exists (e.g. on a shared DB), it is left as-is
 *     (only `verified` is ensured true). The password is NOT overwritten.
 *   - If it is missing (e.g. a fresh ephemeral CI database), it is created with
 *     the given password (bcrypt-hashed, matching the app's signup hashing).
 *
 * Reads E2E_EMAIL / E2E_PASSWORD from env (falls back to the known test creds).
 *
 * Usage:
 *   pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/seed-e2e-test-user.ts
 */
import 'dotenv/config';
import { connect, disconnect } from 'mongoose';
import bcrypt from 'bcryptjs';
import { env } from '@/config/configurations';
import Profile from '@/models/Profile/profile.model';
import logger from '@/utils/logger';

const EMAIL = (process.env.E2E_EMAIL || 'estorefactory2025@gmail.com').toLowerCase();
const PASSWORD = process.env.E2E_PASSWORD || 'Estore@007';

async function main() {
    if (!env.mongoUri || !env.mongoDbName) {
        logger.error('Mongo URI / DB name not set');
        process.exit(1);
    }
    await connect(`${env.mongoUri}/${env.mongoDbName}`);

    const existing = await Profile.findOne({ email: EMAIL }).select('_id verified');
    if (existing) {
        if (existing.get('verified') !== true) {
            await Profile.updateOne({ _id: existing._id }, { $set: { verified: true } });
            logger.info(`E2E test user already existed — ensured verified:true (${existing._id}).`);
        } else {
            logger.info(`E2E test user already exists and is verified (${existing._id}). Left untouched.`);
        }
        await disconnect();
        return;
    }

    const hashed = await bcrypt.hash(PASSWORD, 10);
    const created = await Profile.create({
        first_name: 'E2E',
        last_name: 'Tester',
        email: EMAIL,
        phone: '9000000001',
        role: 'student',
        password: hashed,
        // 'After Birth' avoids the trimester/due_date requirements that 'Pregnant' adds.
        pregnancy_stage: 'After Birth',
        verified: true,
    });
    logger.info(`Created E2E test user ${created._id} (${EMAIL}).`);

    await disconnect();
}

main().catch(async (err) => {
    logger.error(`seed-e2e-test-user failed: ${err?.message || err}`);
    try { await disconnect(); } catch {}
    process.exit(1);
});
