/**
 * Live DB check: ensure getStudentRecordings returns Ankan's Tuesday recording
 * and that the webhook lookup logic matches it.
 * Run: pnpm tsx server/src/scripts/test-recording-lookup-live.ts
 */
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env'), override: true });

import aiRepository from '@/repository/ai/ai.repository';
import '@/models/Courses/course.model';
import '@/models/Courses/batches.model';
import '@/models/Courses/batch_schedules';
import '@/models/Profile/profile.model';
import RecordingRepository from '@/repository/Recording/recording.repository';

function toISTDateKey(d: Date): string {
    const ms = d.getTime() + 5.5 * 60 * 60 * 1000;
    return new Date(ms).toISOString().slice(0, 10);
}
function toISTDow(d: Date): number {
    const ms = d.getTime() + 5.5 * 60 * 60 * 1000;
    return new Date(ms).getUTCDay();
}

async function main() {
    await mongoose.connect(process.env.MONGODB_URI!, { dbName: process.env.DB_NAME });

    const lookup = await aiRepository.findStudentByAnyPhone('917047718419');
    if (!lookup.success || !lookup.data) {
        console.log('No student found.');
        await mongoose.disconnect();
        return;
    }
    console.log(`Student: ${lookup.data.first_name} (${lookup.data.studentId})`);

    const repo = new RecordingRepository();
    const result = await repo.getStudentRecordings(lookup.data.studentId, 1, 200);
    const recordings: any[] = (result.data as any)?.recordings || [];
    console.log(`\nFound ${recordings.length} non-expired recordings:`);
    for (const r of recordings) {
        const recordedAt = new Date(r.recordedAt);
        console.log(`  • "${r.courseName}" — recorded ${toISTDateKey(recordedAt)} (dow=${toISTDow(recordedAt)})  timing="${r.batchTiming}"  expiresAt=${r.expiresAt}`);
    }

    // Simulate "Tuesday's 11:00 AM class" with TODAY = May 30 2026 (Saturday)
    const today = new Date(Date.UTC(2026, 4, 30));
    const dow = today.getUTCDay();   // 6 = Saturday
    let diff = dow - 2;              // 2 = Tuesday
    if (diff < 0) diff += 7;
    const targetTuesday = new Date(today.getTime() - diff * 24 * 60 * 60 * 1000);
    console.log(`\nResolved "Tuesday" → ${toISTDateKey(targetTuesday)} (diff=${diff} days)`);

    const exact = recordings.filter(r => toISTDateKey(new Date(r.recordedAt)) === toISTDateKey(targetTuesday));
    console.log(`Exact-date matches: ${exact.length}`);

    // Batch-weekday matching — what the new webhook actually does
    const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const parseBatchDow = (s: string | null | undefined): number | null => {
        if (!s) return null;
        const m = String(s).toLowerCase().match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
        return m ? names.indexOf(m[1]) : null;
    };
    const targetDow = toISTDow(targetTuesday);
    const byBatchDow = recordings.filter(r => parseBatchDow(r.batchTiming) === targetDow);
    console.log(`Batch-weekday matches (NEW): ${byBatchDow.length}`);
    for (const r of byBatchDow) {
        console.log(`  ✓ "${r.courseName}" — ${r.batchTiming}  link=${r.recordingLink ? 'present' : 'MISSING'}`);
    }
    await mongoose.disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });
