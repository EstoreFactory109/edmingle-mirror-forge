import cron from 'node-cron';
import ExtraClass from '@/models/Courses/extraClass.model';
import extraClassRepository from '@/repository/extraClass/extraClass.repository';
import { computeTimingsForDate, startOfDay } from '@/utils/extraClassRecurrence';
import { IExtraClass } from '@/Types/Models.Types';
import logger from '@/utils/logger';

/**
 * Materializes permanent (recurring) extra-class TEMPLATES into concrete, dated
 * OCCURRENCE documents. Those occurrences are ordinary extra classes (linked to the
 * template via parent_extra_class_id) and therefore ride the EXISTING extra-class
 * automation unchanged — Zoom meeting creation, reminders, recording fetch, and the
 * 3-day deletion all key on `date`, which templates (undated) never match.
 *
 * Runs daily just after IST midnight and also synchronously whenever a template is
 * created or edited, so same-day/near-term occurrences appear immediately.
 *
 * Date math uses local Date fields — consistent with the rest of the extra-class
 * automation, which assumes an IST host (only the delete-expired cron pins the tz).
 */

// How far ahead to materialize occurrences. Wide enough that MONTHLY_* templates
// (first chosen weekday of each month) always have a visible upcoming occurrence.
const LOOKAHEAD_DAYS = 45;

export class ExtraClassOccurrenceGeneratorService {
    private static instance: ExtraClassOccurrenceGeneratorService;
    private isRunning = false;
    private cronTask: ReturnType<typeof cron.schedule> | null = null;

    private constructor() {}

    public static getInstance(): ExtraClassOccurrenceGeneratorService {
        if (!ExtraClassOccurrenceGeneratorService.instance) {
            ExtraClassOccurrenceGeneratorService.instance = new ExtraClassOccurrenceGeneratorService();
        }
        return ExtraClassOccurrenceGeneratorService.instance;
    }

    public startAutomation(): void {
        if (this.isRunning) {
            logger.warn('Extra class occurrence generator is already running');
            return;
        }
        // 00:05 IST daily — materialize the day's (and look-ahead window's) occurrences.
        this.cronTask = cron.schedule('5 0 * * *', async () => {
            logger.info('Running daily extra-class occurrence generation...');
            await this.generateAll();
        }, { timezone: 'Asia/Kolkata' });

        this.isRunning = true;
        logger.info('Extra class occurrence generator enabled - runs daily at 00:05 IST');
    }

    public stopAutomation(): void {
        if (this.cronTask) {
            this.cronTask.stop();
            this.cronTask = null;
        }
        this.isRunning = false;
        logger.info('Extra class occurrence generator stopped');
    }

    /** Generate occurrences for every permanent template. */
    public async generateAll(): Promise<void> {
        try {
            const templates = await ExtraClass.find({
                class_type: 'permanent',
                parent_extra_class_id: null,
            });
            logger.info(`Occurrence generator: ${templates.length} permanent template(s) to materialize`);
            for (const template of templates) {
                await this.generateForTemplate(template as unknown as IExtraClass);
            }
        } catch (error: any) {
            logger.error(`Error in extra-class occurrence generateAll: ${error.message}`);
        }
    }

    /**
     * Materialize occurrences for a single template over the look-ahead window.
     * Idempotent: existing occurrences (by parent + date + start_time) are skipped.
     * Occurrences are created SEQUENTIALLY so that two timings on the same day pick
     * distinct Zoom host emails (the conflict check re-queries the DB).
     */
    public async generateForTemplate(template: IExtraClass): Promise<void> {
        try {
            if (!template?.recurrence) return;

            const today = startOfDay(new Date());
            for (let offset = 0; offset <= LOOKAHEAD_DAYS; offset++) {
                const date = new Date(today);
                date.setDate(today.getDate() + offset);

                const timings = computeTimingsForDate(template.recurrence, date);
                if (timings.length === 0) continue;

                for (const timing of timings) {
                    await this.upsertOccurrence(template, date, timing.start_time, timing.end_time);
                }
            }
        } catch (error: any) {
            logger.error(`Error generating occurrences for template ${template?._id}: ${error.message}`);
        }
    }

    private async upsertOccurrence(
        template: IExtraClass,
        date: Date,
        startTime: string,
        endTime: string,
    ): Promise<void> {
        // Skip if this occurrence already exists.
        const existing = await ExtraClass.findOne({
            parent_extra_class_id: template._id,
            date,
            start_time: startTime,
        });
        if (existing) return;

        // Assign a Zoom host email using the same conflict logic temporary classes use.
        const emailResp = await extraClassRepository.checkAvailableEmailForTheMeeting(date, startTime, endTime);
        if (!emailResp?.success || !emailResp.data?.availableEmail) {
            logger.warn(`Occurrence generator: no free Zoom email for template ${template._id} on ${date.toISOString().split('T')[0]} ${startTime}-${endTime}; will retry next run`);
            return;
        }

        try {
            await ExtraClass.create({
                class_type: 'permanent',
                parent_extra_class_id: template._id,
                date,
                start_time: startTime,
                end_time: endTime,
                trainer_id: template.trainer_id,
                student_id: template.student_id,
                batch_ids: template.batch_ids,
                emailForTheMeeting: emailResp.data.availableEmail,
                // Carry Q&A settings so the 2-day-before reminder can act on the occurrence.
                qa_form_enabled: !!template.qa_form_enabled,
                qa_form_link: template.qa_form_link,
                qa_reminder_sent: false,
                recordings: [],
            } as any);
            logger.info(`Occurrence generator: created occurrence for template ${template._id} on ${date.toISOString().split('T')[0]} ${startTime}-${endTime}`);
        } catch (error: any) {
            // Duplicate key (partial unique index) → another run/tick already created it. Safe to ignore.
            if (error?.code === 11000) return;
            logger.error(`Occurrence generator: failed to create occurrence for template ${template._id}: ${error.message}`);
        }
    }
}

export default ExtraClassOccurrenceGeneratorService;
