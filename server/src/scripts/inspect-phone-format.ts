/**
 * One-off script: sample a few Profile records to determine the phone storage format.
 * Run: pnpm tsx server/src/scripts/inspect-phone-format.ts
 */
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env'), override: true });

import Profile from '@/models/Profile/profile.model';

async function main() {
    const uri = process.env.MONGODB_URI!;
    const dbName = process.env.DB_NAME!;
    await mongoose.connect(uri, { dbName });

    const samples = await Profile.find({ role: 'student' })
        .select('first_name phone')
        .limit(10)
        .lean();

    console.log(`Fetched ${samples.length} sample student profiles:`);
    for (const s of samples) {
        const len = s.phone?.length ?? 0;
        console.log(`  name=${s.first_name}  phone="${s.phone}"  length=${len}`);
    }
    await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
