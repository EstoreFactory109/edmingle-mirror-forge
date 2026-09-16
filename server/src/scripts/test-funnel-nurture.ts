/**
 * Manual test / diagnostic for the funnel nurture sequence.
 *
 * Default is READ-ONLY: it shows every lead currently in the sequence, which
 * stage each is due for, and why any of them are being skipped. Nothing is sent
 * unless you ask for it.
 *
 * Usage (from project root):
 *   pnpm diag:funnel-nurture              # show what the next run would do
 *   pnpm diag:funnel-nurture -- --send    # actually run one pass (sends real WhatsApps)
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { env } from '@/config/configurations';
import FunnelLead from '@/models/Funnel/funnelLead.model';
import Funnel from '@/models/Funnel/funnel.model';
import Profile from '@/models/Profile/profile.model';
import { dueStage, isWithinSendWindow, templateForStage } from '@/services/Funnel/funnelNurture';
import { FunnelNurtureAutomationService } from '@/services/BackgroundAutomation/funnelNurtureAutomation.service';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';

async function main() {
    const send = process.argv.includes('--send');
    await mongoose.connect(env.mongoUri as string, { dbName: env.mongoDbName });

    const now = new Date();
    console.log('\n  configuration');
    console.log('  -------------');
    console.log('  automation enabled :', await isAutomationEnabled('funnel_nurture'));
    console.log('  stage templates    :',
        `1=${env.msg91WaFunnelNurture1Template || 'MISSING'}`,
        `2=${env.msg91WaFunnelNurture2Template || 'MISSING'}`,
        `3=${env.msg91WaFunnelNurture3Template || 'MISSING'}`);
    console.log('  stage-1 video      : per funnel (demo_video_url), sent as an expiring link');
    console.log('  stages at          :', `+${env.funnelNurtureStage1Hours}h / +${env.funnelNurtureStage2Hours}h / +${env.funnelNurtureStage3Hours}h`);
    console.log('  discounts          :', `${env.funnelNurtureStage2DiscountPercent}% then ${env.funnelNurtureStage3DiscountPercent}%`);
    console.log('  send window (IST)  :', `${env.funnelNurtureSendFromHourIst}:00-${env.funnelNurtureSendToHourIst}:00`,
        isWithinSendWindow(now) ? '(open now)' : '(CLOSED now — nothing will send)');
    console.log('  link base          :', env.funnelPublicBaseUrl);

    const oldest = new Date(now.getTime() - (env.funnelNurtureStage3Hours + 24) * 60 * 60 * 1000);
    const leads: any[] = await FunnelLead.find({ createdAt: { $gte: oldest }, converted_at: null })
        .sort({ createdAt: 1 })
        .lean();

    console.log(`\n  leads currently inside the sequence window: ${leads.length}`);
    console.log('  ------------------------------------------');

    for (const lead of leads) {
        const profile: any = await Profile.findById(lead.profile_id).select('first_name phone').lean();
        const funnel: any = await Funnel.findOne({ slug: lead.funnel_slug }).select('course_id demo_video_url').lean();
        const stage = dueStage(new Date(lead.createdAt), lead.nurture_sent || [], now, lead.nurture_last_sent_at);
        const hours = ((now.getTime() - new Date(lead.createdAt).getTime()) / 3600000).toFixed(1);

        const name = `${profile?.first_name || '?'}`.padEnd(18);
        const sentSoFar = (lead.nurture_sent || []).join(',') || 'none';

        let verdict: string;
        if (!stage && lead.nurture_last_sent_at) {
            const sinceLast = (now.getTime() - new Date(lead.nurture_last_sent_at).getTime()) / 3600000;
            const wait = (env.funnelNurtureMinGapHours - sinceLast);
            verdict = wait > 0
                ? `holding — ${wait.toFixed(1)}h left of the ${env.funnelNurtureMinGapHours}h gap since the last message`
                : 'nothing due';
        }
        else if (!stage) verdict = 'nothing due';
        else if (!templateForStage(stage.key)) verdict = `${stage.key} DUE but template not configured`;
        else if (!funnel?.course_id) verdict = `${stage.key} DUE but funnel/course unresolvable`;
        else if (!profile?.phone) verdict = `${stage.key} DUE but no phone`;
        else if (!lead.week) verdict = `${stage.key} DUE but no week on the lead`;
        else if (stage.key === 'stage1' && !funnel?.demo_video_url) verdict = `stage1 DUE but this funnel has no demo_video_url`;
        else verdict = `${stage.key} DUE -> would send now`;

        console.log(`  ${name} ${String(hours).padStart(6)}h old  sent=[${sentSoFar.padEnd(22)}]  ${verdict}`);
    }

    if (send) {
        console.log('\n  running one real pass (--send) ...\n');
        await FunnelNurtureAutomationService.getInstance().checkAndSend();
    } else {
        console.log('\n  (read-only. pass --send to actually run a pass and deliver messages)');
    }

    console.log('');
    await mongoose.disconnect();
    process.exit(0);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
