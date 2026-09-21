/**
 * Manual test / diagnostic for the funnel win-back sequence.
 *
 * Default is READ-ONLY: it lists every mandate that was authorised and then
 * cancelled before the first recurring debit, which stage each is due for, and
 * why any of them are being skipped. Nothing is sent unless you ask for it.
 *
 * Usage (from project root):
 *   pnpm diag:funnel-cancel-nurture             # show what the next run would do
 *   pnpm diag:funnel-cancel-nurture -- --send   # actually run one pass (sends real WhatsApps)
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { env } from '@/config/configurations';
import FunnelLead from '@/models/Funnel/funnelLead.model';
import Funnel from '@/models/Funnel/funnel.model';
import Profile from '@/models/Profile/profile.model';
import Subscription from '@/models/Payments/subscription.model';
import { isWithinSendWindow, templateForStage } from '@/services/Funnel/funnelNurture';
import { asTemplateStage, dueCancelStage } from '@/services/Funnel/funnelCancelNurture';
import { FunnelCancelNurtureAutomationService } from '@/services/BackgroundAutomation/funnelCancelNurtureAutomation.service';
import { isAutomationEnabled } from '@/services/AutomationControl/automationControl.service';

const LIVE_MANDATE_STATES = ['created', 'authenticated', 'active', 'pending', 'paused'];

async function main() {
    const send = process.argv.includes('--send');
    await mongoose.connect(env.mongoUri as string, { dbName: env.mongoDbName });

    const now = new Date();
    console.log('\n  configuration');
    console.log('  -------------');
    console.log('  automation enabled :', await isAutomationEnabled('funnel_cancel_nurture'));
    console.log('  templates (reused) :',
        `2=${env.msg91WaFunnelNurture2Template || 'MISSING'}`,
        `3=${env.msg91WaFunnelNurture3Template || 'MISSING'}`);
    console.log('  stages at          :', `+${env.funnelCancelNurtureStage2Hours}h / +${env.funnelCancelNurtureStage3Hours}h after cancelling`);
    console.log('  discounts          :', `${env.funnelNurtureStage2DiscountPercent}% then ${env.funnelNurtureStage3DiscountPercent}%`);
    console.log('  halted counts?     :', env.funnelCancelNurtureIncludeHalted);
    console.log('  send window (IST)  :', `${env.funnelNurtureSendFromHourIst}:00-${env.funnelNurtureSendToHourIst}:00`,
        isWithinSendWindow(now) ? '(open now)' : '(CLOSED now — nothing will send)');

    const oldest = new Date(now.getTime() - (env.funnelCancelNurtureStage3Hours + 24) * 60 * 60 * 1000);
    const leftStates = env.funnelCancelNurtureIncludeHalted ? ['cancelled', 'halted'] : ['cancelled'];

    const subs: any[] = await Subscription.find({
        cancel_requested_at: { $ne: null, $gte: oldest },
        authenticated_at: { $ne: null },
        last_charge_at: null,
        paid_count: { $lte: 0 },
        state: { $in: leftStates }
    }).sort({ cancel_requested_at: 1 }).lean();

    console.log(`\n  ${subs.length} cancelled-before-first-debit mandate(s) in window\n`);

    for (const sub of subs) {
        const profile: any = await Profile.findById(sub.student_id).select('first_name phone').lean();
        const funnel: any = sub.funnel_id ? await Funnel.findById(sub.funnel_id).select('slug').lean() : null;
        const lead: any = funnel?.slug
            ? await FunnelLead.findOne({ profile_id: sub.student_id, funnel_slug: funnel.slug }).sort({ createdAt: -1 }).lean()
            : null;

        const hoursSince = ((now.getTime() - new Date(sub.cancel_requested_at).getTime()) / 3600000).toFixed(1);
        console.log(`  ${profile?.first_name || '(no name)'} — ${profile?.phone || 'NO PHONE'}`);
        console.log(`    state=${sub.state} cancelled ${hoursSince}h ago  funnel=${funnel?.slug || 'UNRESOLVED'}`);

        if (!funnel?.slug) { console.log('    -> SKIP: funnel not resolvable\n'); continue; }
        if (!lead) { console.log('    -> SKIP: no funnel lead (nothing to personalise with)\n'); continue; }

        const live = await Subscription.findOne({
            student_id: sub.student_id,
            course_id: sub.course_id,
            state: { $in: LIVE_MANDATE_STATES }
        }).select('state').lean() as any;

        const stage = dueCancelStage(
            new Date(sub.cancel_requested_at),
            lead.cancel_nurture_sent || [],
            now,
            lead.cancel_nurture_last_sent_at || lead.nurture_last_sent_at
        );

        console.log(`    sent=[${(lead.cancel_nurture_sent || []).join(', ') || 'none'}] week=${lead.week ?? 'MISSING'}`);
        if (live) {
            // Either the cancellation has not taken effect, or she is back.
            console.log(`    -> SKIP: a ${live.state} mandate is live, so checkout would 409\n`);
            continue;
        }
        if (!stage) { console.log('    -> nothing due\n'); continue; }
        if (!profile?.phone) { console.log('    -> SKIP: no phone\n'); continue; }
        if (!lead.week) { console.log('    -> SKIP: no week, template cannot be filled\n'); continue; }

        console.log(`    -> DUE: ${stage.key} (${stage.discountPercent}% off) via ${templateForStage(asTemplateStage(stage).key)}\n`);
    }

    if (send) {
        console.log('  --send given: running one real pass...\n');
        await FunnelCancelNurtureAutomationService.getInstance().checkAndSend();
        console.log('  done.');
    } else {
        console.log('  (read-only — pass --send to actually deliver)');
    }

    await mongoose.disconnect();
}

main().catch(async (error) => {
    console.error(error);
    await mongoose.disconnect();
    process.exit(1);
});
