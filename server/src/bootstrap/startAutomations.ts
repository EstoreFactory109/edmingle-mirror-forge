import logger from "@/utils/logger"
import { ZoomAutomationService } from "@/services/BackgroundAutomation/zoomAutomations.service"
import { MaterialAutomationCleanupService } from "@/services/BackgroundAutomation/materialAutomationCleanup.service"
import { EnrollmentExpirationAutomationService } from "@/services/BackgroundAutomation/enrollmentExpirationAutomation.service"
import { SubBatchReminderAutomationService } from "@/services/BackgroundAutomation/subBatchReminderAutomation.service"
import { ExtraClassZoomAutomationService } from "@/services/BackgroundAutomation/extraClassZoomAutomation.service"
import { DemoClassReminderAutomationService } from "@/services/BackgroundAutomation/demoClassReminderAutomation.service"
import { BatchReminderAutomationService } from "@/services/BackgroundAutomation/batchReminderAutomation.service"
import { WhatsappLogCleanupService } from "@/services/BackgroundAutomation/whatsappLogCleanup.service"
import { PregnancyRoutineAutomationService } from "@/services/BackgroundAutomation/pregnancyRoutineAutomation.service"
import { PostDueEnrollAutomationService } from "@/services/BackgroundAutomation/postDueEnrollAutomation.service"
import { TrialReminderAutomationService } from "@/services/BackgroundAutomation/trialReminderAutomation.service"
import { FunnelNurtureAutomationService } from "@/services/BackgroundAutomation/funnelNurtureAutomation.service"
import { FunnelCancelNurtureAutomationService } from "@/services/BackgroundAutomation/funnelCancelNurtureAutomation.service"
import { WhatsappFunnelAutomationService } from "@/services/BackgroundAutomation/whatsappFunnelAutomation.service"
import { FunnelBonusAutomationService } from "@/services/BackgroundAutomation/funnelBonusAutomation.service"
import { PartnerYogaAutomationService } from "@/services/BackgroundAutomation/partnerYogaAutomation.service"
import { GmailWatchRenewalService } from "@/services/BackgroundAutomation/gmailWatchRenewal.service"
import { ImapLeadPollService } from "@/services/BackgroundAutomation/imapLeadPoll.service"
import { RenewalExpiredReminderAutomationService } from "@/services/BackgroundAutomation/renewalExpiredReminderAutomation.service"
import { VideoSelectionReminderAutomationService } from "@/services/BackgroundAutomation/videoSelectionReminderAutomation.service"
import { DailyVideoReminderAutomationService } from "@/services/BackgroundAutomation/dailyVideoReminderAutomation.service"
import { ExtraClassOccurrenceGeneratorService } from "@/services/BackgroundAutomation/extraClassOccurrenceGenerator.service"
import { ExtraClassQaReminderAutomationService } from "@/services/BackgroundAutomation/extraClassQaReminderAutomation.service"
import { WebinarScheduleAutomationService } from "@/services/BackgroundAutomation/webinarScheduleAutomation.service"
import { ClassLinkFailureAutomationService } from "@/services/BackgroundAutomation/classLinkFailureAutomation.service"
import { WebhookEventRetryAutomationService } from "@/services/BackgroundAutomation/webhookEventRetry.service"
import { ConversionRetryAutomationService } from "@/services/BackgroundAutomation/conversionRetry.service"
import { checkMetaCapiAccess } from "@/services/Tracking/metaCapi.service"
import { FunnelDemoWeekAutomationService } from "@/services/BackgroundAutomation/funnelDemoWeekAutomation.service"
import { SubscriptionReconciliationAutomationService } from "@/services/BackgroundAutomation/subscriptionReconciliation.service"
import { MandatePreDebitReminderAutomationService } from "@/services/BackgroundAutomation/mandatePreDebitReminder.service"

/**
 * Registers every scheduled background automation (node-cron jobs).
 *
 * This is the single place that boots the cron-driven automations. It is called
 * from `index.ts` either in-process (legacy `APP_ROLE=all`) or in a dedicated
 * worker process (`APP_ROLE=worker`). Each service is started inside its own
 * try/catch so that one failing automation never prevents the others — behaviour
 * preserved verbatim from the original inline startup in `index.ts`.
 *
 * Idempotent: every service is a singleton guarded by an internal `isRunning`
 * flag, so calling this twice in one process is a no-op for already-started
 * services.
 */
export function startAllAutomations(): void {
    // ---- recurring billing (UPI Autopay) --------------------------------
    // These three are what make webhook loss survivable, so they start first.
    try {
        WebhookEventRetryAutomationService.getInstance().startAutomation();
        logger.info('Webhook event retry service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize webhook event retry service: ${error}`);
    }

    // Meta conversions that did not get through the first time. The access
    // check first, so a token that cannot write to the pixel is a loud boot
    // log rather than months of silent retries.
    void checkMetaCapiAccess();
    try {
        ConversionRetryAutomationService.getInstance().startAutomation();
        logger.info('Conversion retry service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize conversion retry service: ${error}`);
    }

    try {
        SubscriptionReconciliationAutomationService.getInstance().startAutomation();
        logger.info('Subscription reconciliation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize subscription reconciliation service: ${error}`);
    }

    try {
        MandatePreDebitReminderAutomationService.getInstance().startAutomation();
        logger.info('Mandate pre-debit reminder service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize mandate pre-debit reminder service: ${error}`);
    }

    // Start the Zoom automation service
    try {
        const zoomAutomationService = ZoomAutomationService.getInstance();
        zoomAutomationService.startAutomation();
        logger.info('Zoom automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize Zoom automation service: ${error}`);
    }

    // Start the material automation cleanup service
    try {
        const materialCleanupService = MaterialAutomationCleanupService.getInstance();
        materialCleanupService.startCleanup();
        logger.info('Material automation cleanup service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize material automation cleanup service: ${error}`);
    }

    // Start the enrollment expiration automation service
    try {
        const enrollmentExpirationService = EnrollmentExpirationAutomationService.getInstance();
        enrollmentExpirationService.startAutomation();
        logger.info('Enrollment expiration automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize enrollment expiration automation service: ${error}`);
    }

    // Start the subBatch reminder automation service
    try {
        const subBatchReminderService = SubBatchReminderAutomationService.getInstance();
        subBatchReminderService.startAutomation();
        logger.info('SubBatch reminder automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize SubBatch reminder automation service: ${error}`);
    }

    // Start the Extra Class Zoom automation service
    try {
        const extraClassZoomService = ExtraClassZoomAutomationService.getInstance();
        extraClassZoomService.startAutomation();
        logger.info('Extra Class Zoom automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize Extra Class Zoom automation service: ${error}`);
    }

    // Start the Demo Class reminder automation service (Thursday 3 PM)
    try {
        const demoClassReminderService = DemoClassReminderAutomationService.getInstance();
        demoClassReminderService.startAutomation();
        logger.info('Demo Class reminder automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize Demo Class reminder automation service: ${error}`);
    }

    // Start the batch reminder automation service (30 & 15 min before each class)
    try {
        const batchReminderService = BatchReminderAutomationService.getInstance();
        batchReminderService.startAutomation();
        logger.info('Batch reminder automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize batch reminder automation service: ${error}`);
    }

    // Start the WhatsApp audit log cleanup service (wipes log every Sunday 11:59 AM IST)
    try {
        const whatsappLogCleanupService = WhatsappLogCleanupService.getInstance();
        whatsappLogCleanupService.startAutomation();
        logger.info('WhatsApp log cleanup service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize WhatsApp log cleanup service: ${error}`);
    }

    // Start the pregnancy squats routine automation (EDD-based milestones, 9 AM IST)
    try {
        const pregnancyRoutineService = PregnancyRoutineAutomationService.getInstance();
        pregnancyRoutineService.startAutomation();
        logger.info('Pregnancy routine automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize pregnancy routine automation service: ${error}`);
    }

    // Start the post-due "Enroll Now" automation (EDD + 5 weeks, 9 AM IST)
    try {
        const postDueEnrollService = PostDueEnrollAutomationService.getInstance();
        postDueEnrollService.startAutomation();
        logger.info('Post-due enroll automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize post-due enroll automation service: ${error}`);
    }

    // Start the free-trial purchase reminder automation (day 4 / day 6 / 3h-before-end, hourly)
    try {
        const trialReminderService = TrialReminderAutomationService.getInstance();
        trialReminderService.startAutomation();
        logger.info('Trial reminder automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize trial reminder automation service: ${error}`);
    }

    // Funnel follow-ups for quiz finishers who never paid (A1 +45 min, A2, A3)
    try {
        const funnelNurtureService = FunnelNurtureAutomationService.getInstance();
        funnelNurtureService.startAutomation();
        logger.info('Funnel nurture automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize funnel nurture automation service: ${error}`);
    }

    // Funnel win-back for mandates cancelled before the first renewal (C1 +2h, C2)
    try {
        const funnelCancelNurtureService = FunnelCancelNurtureAutomationService.getInstance();
        funnelCancelNurtureService.startAutomation();
        logger.info('Funnel cancel-nurture automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize funnel cancel-nurture automation service: ${error}`);
    }

    // WhatsApp funnel short flow: payment link 5 minutes after the plan
    try {
        WhatsappFunnelAutomationService.getInstance().startAutomation();
        logger.info('WhatsApp funnel automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize WhatsApp funnel automation service: ${error}`);
    }

    // Funnel day-2 free bonus (B3, 6 PM) — sent regardless of later cancellation
    try {
        const funnelBonusService = FunnelBonusAutomationService.getInstance();
        funnelBonusService.startAutomation();
        logger.info('Funnel bonus automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize funnel bonus automation service: ${error}`);
    }

    // Funnel demo week — welcome, Friday, Saturday live, day 5, day 6
    try {
        FunnelDemoWeekAutomationService.getInstance().startAutomation();
        logger.info('Funnel demo-week automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize funnel demo-week automation service: ${error}`);
    }

    // Sunday Partner Yoga bonus — alternating routines at each batch's class time
    try {
        PartnerYogaAutomationService.getInstance().startAutomation();
        logger.info('Partner yoga automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize partner yoga automation service: ${error}`);
    }

    // Keeps the Gmail push watch alive (it lapses after 7 days, silently)
    try {
        GmailWatchRenewalService.getInstance().startAutomation();
        logger.info('Gmail watch renewal service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize Gmail watch renewal service: ${error}`);
    }

    // Inbound leads over IMAP. Self-disables unless IMAP_USER /
    // IMAP_APP_PASSWORD are set, so it ships safely alongside the push path.
    try {
        ImapLeadPollService.getInstance().startAutomation();
    } catch (error) {
        logger.error(`Failed to initialize IMAP lead poll service: ${error}`);
    }

    // Start the post-expiry renewal reminder automation (1 / 3 / 7 days after expiry, daily 10 AM IST)
    try {
        const renewalExpiredReminderService = RenewalExpiredReminderAutomationService.getInstance();
        renewalExpiredReminderService.startAutomation();
        logger.info('Renewal expired reminder automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize renewal expired reminder automation service: ${error}`);
    }

    // Start the video-selection reminder automation (7 AM IST, morning of each automatic_suggestions start day)
    try {
        const videoSelectionReminderService = VideoSelectionReminderAutomationService.getInstance();
        videoSelectionReminderService.startAutomation();
        logger.info('Video selection reminder automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize video selection reminder automation service: ${error}`);
    }

    // "Today's video is live" reminder for courses with daily_video_reminder_enabled
    try {
        DailyVideoReminderAutomationService.getInstance().startAutomation();
        logger.info('Daily video reminder automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize daily video reminder automation service: ${error}`);
    }

    // Start the permanent extra-class occurrence generator (materializes recurring templates, 00:05 IST daily)
    try {
        const occurrenceGenerator = ExtraClassOccurrenceGeneratorService.getInstance();
        occurrenceGenerator.startAutomation();
        logger.info('Extra class occurrence generator initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize extra class occurrence generator: ${error}`);
    }

    // Start the permanent extra-class Q&A question-form reminder (9 AM IST, 2 days before each session)
    try {
        const qaReminder = ExtraClassQaReminderAutomationService.getInstance();
        qaReminder.startAutomation();
        logger.info('Extra class Q&A reminder automation initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize extra class Q&A reminder automation: ${error}`);
    }

    // Start the webinar link schedule automation (every 15 min, sends from 8 AM IST on each scheduled date/weekday)
    try {
        const webinarScheduleService = WebinarScheduleAutomationService.getInstance();
        webinarScheduleService.startAutomation();
        logger.info('Webinar schedule automation service initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize webinar schedule automation service: ${error}`);
    }

    // Retries failed class-link WhatsApps and alerts support (every minute)
    try {
        ClassLinkFailureAutomationService.getInstance().startAutomation();
        logger.info('Class-link failure automation initialized successfully');
    } catch (error) {
        logger.error(`Failed to initialize class-link failure automation: ${error}`);
    }
}

export default startAllAutomations;
