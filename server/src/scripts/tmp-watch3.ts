import 'dotenv/config';
import mongoose from 'mongoose';
import { env } from '@/config/configurations';
import ShortLink from '@/models/ShortLink/shortLink.model';

const TOKEN = 'pLJo1fi1';
let lastCount = 0;

async function main() {
    await mongoose.connect(env.mongoUri as string, { dbName: env.mongoDbName });
    console.log('watching token', TOKEN, '...');
    for (let i = 0; i < 60; i++) {
        const r: any = await ShortLink.findOne({ token: TOKEN }).lean();
        if (r.click_count !== lastCount) {
            console.log(`\n[${new Date().toISOString()}] click_count changed ${lastCount} -> ${r.click_count}`);
            console.log(`  last_clicked_at: ${new Date(r.last_clicked_at).toISOString()}`);
            lastCount = r.click_count;
        }
        if (r.click_count >= r.max_clicks) {
            console.log('\nEXHAUSTED. Final state:', JSON.stringify({ click_count: r.click_count, max_clicks: r.max_clicks }));
            break;
        }
        await new Promise((res) => setTimeout(res, 15000));
    }
    console.log('\nwatch finished, current count:', lastCount);
    await mongoose.disconnect();
    process.exit(0);
}
main().catch((e) => { console.error(e?.message || e); process.exit(1); });
